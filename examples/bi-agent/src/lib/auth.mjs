// Usuarios, sesiones y permisos. Contraseñas con scrypt; de la sesión se guarda solo el hash del token.
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { appStore, getSetting, setSetting } from './appStore.mjs'
import { openDatabase } from './database.mjs'

export const COOKIE = 'bi_session'
export const SESSION_SECONDS = 7 * 24 * 3600
export const NETWORKS = ['meta', 'google', 'instagram', 'tiktok', 'linkedin', 'x']
const derive = promisify(scrypt)
const sha = (value) => createHash('sha256').update(value).digest('hex')
const bad = (message, status = 400) => Object.assign(new Error(message), { status })

// Redes y cuentas que se pueden asignar a un usuario.
export function listAccounts() {
  const db = openDatabase(null)
  try {
    const rows = db.prepare('SELECT DISTINCT network, account_name AS account FROM pauta_diaria ORDER BY network, account_name').all().map((r) => ({ ...r }))
    return [...rows, { network: 'instagram', account: '*' }]
  } finally {
    db.close()
  }
}

function cleanUser({ email, name, role }) {
  const mail = String(email ?? '').trim().toLowerCase()
  const label = String(name ?? '').trim().slice(0, 80)
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail) || mail.length > 200) throw bad('Escribe un correo válido.')
  if (!label) throw bad('Escribe el nombre.')
  if (!['admin', 'viewer'].includes(role)) throw bad('Rol desconocido.')
  return { email: mail, name: label, role }
}

async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 200) throw bad('La contraseña debe tener entre 8 y 200 caracteres.')
  const salt = randomBytes(16).toString('hex')
  return { hash: (await derive(password, salt, 64)).toString('hex'), salt }
}

function cleanScopes(scopes) {
  if (!Array.isArray(scopes)) return []
  return scopes.map(({ network, account = '*' }) => {
    if (!NETWORKS.includes(network) || typeof account !== 'string' || !account || account.length > 200) throw bad('Permiso inválido.')
    return { network, account }
  })
}

const scopesOf = (id) => appStore().prepare('SELECT network, account_name AS account FROM user_scopes WHERE user_id = ? ORDER BY network, account_name').all(id).map((r) => ({ ...r }))
// Un usuario de ejemplo no tiene hash de contraseña: no puede entrar y no cuenta como usuario real.
const toUser = (row) => ({ id: row.id, email: row.email, name: row.name, role: row.role, demo: row.password_hash === '', scopes: row.role === 'admin' ? [] : scopesOf(row.id) })

function saveScopes(id, scopes) {
  appStore().prepare('DELETE FROM user_scopes WHERE user_id = ?').run(id)
  const insert = appStore().prepare('INSERT OR IGNORE INTO user_scopes (user_id, network, account_name) VALUES (?, ?, ?)')
  for (const s of scopes) insert.run(id, s.network, s.account)
}

const REAL = "password_hash <> ''"
export const hasUsers = () => Boolean(appStore().prepare(`SELECT 1 FROM users WHERE ${REAL} LIMIT 1`).get())
const adminCount = () => appStore().prepare(`SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND ${REAL}`).get().n
const lastAdmin = (row) => row.role === 'admin' && row.password_hash !== '' && adminCount() < 2

// Usuarios de ejemplo para que la pantalla no abra vacía. Se siembran una sola vez: si se borran, no vuelven.
function seedDemoUsers() {
  if (getSetting('demo_users_seeded')) return
  const accounts = listAccounts()
  const of = (...networks) => accounts.filter((a) => networks.includes(a.network))
  const examples = [
    ['direccion@example.com', 'Dirección de Marketing (ejemplo)', 'admin', []],
    ['pauta.meta@example.com', 'Analista de Meta (ejemplo)', 'viewer', of('meta', 'instagram')],
    ['pauta.video@example.com', 'Analista de video (ejemplo)', 'viewer', of('tiktok').map((a) => ({ network: a.network, account: '*' }))],
    ['posgrados@example.com', 'Coordinación de Posgrados (ejemplo)', 'viewer', of('linkedin')],
  ]
  const insert = appStore().prepare("INSERT OR IGNORE INTO users (id, email, name, role, password_hash, salt, created_at) VALUES (?, ?, ?, ?, '', '', ?)")
  for (const [email, name, role, scopes] of examples) {
    const id = randomBytes(8).toString('hex')
    if (insert.run(id, email, name, role, new Date().toISOString()).changes) saveScopes(id, scopes)
  }
  setSetting('demo_users_seeded', true)
}

export function listUsers() {
  seedDemoUsers()
  return appStore().prepare('SELECT * FROM users ORDER BY created_at').all().map(toUser)
}

async function insertUser(input, { onlyFirst = false } = {}) {
  const user = cleanUser(input)
  const scopes = cleanScopes(input.scopes)
  const { hash, salt } = await hashPassword(input.password)
  const id = randomBytes(8).toString('hex')
  try {
    // El alta inicial es una sola sentencia: dos peticiones a la vez no crean dos "primeros" administradores.
    const { changes } = appStore().prepare(`INSERT INTO users (id, email, name, role, password_hash, salt, created_at)
      SELECT ?, ?, ?, ?, ?, ?, ? ${onlyFirst ? `WHERE NOT EXISTS (SELECT 1 FROM users WHERE ${REAL})` : ''}`)
      .run(id, user.email, user.name, user.role, hash, salt, new Date().toISOString())
    if (!changes) throw bad('El primer administrador ya existe. Inicia sesión.', 409)
  } catch (error) {
    if (/UNIQUE/.test(error.message)) throw bad('Ya hay un usuario con ese correo.', 409)
    throw error
  }
  saveScopes(id, user.role === 'admin' ? [] : scopes)
  return toUser({ id, ...user, password_hash: hash })
}

export const createUser = (input) => insertUser(input)
export const createFirstAdmin = (input) => insertUser({ ...input, role: 'admin' }, { onlyFirst: true })

export async function updateUser(id, input) {
  const row = appStore().prepare('SELECT * FROM users WHERE id = ?').get(id)
  if (!row) throw bad('Usuario no encontrado.', 404)
  const user = cleanUser({ ...row, ...input })
  const scopes = input.scopes === undefined ? scopesOf(id) : cleanScopes(input.scopes)
  const password = input.password ? await hashPassword(input.password) : null
  if (user.role !== 'admin' && lastAdmin(row)) throw bad('Debe quedar al menos un administrador.')
  try {
    appStore().prepare('UPDATE users SET email = ?, name = ?, role = ?, password_hash = ?, salt = ? WHERE id = ?')
      .run(user.email, user.name, user.role, password?.hash ?? row.password_hash, password?.salt ?? row.salt, id)
  } catch (error) {
    if (/UNIQUE/.test(error.message)) throw bad('Ya hay un usuario con ese correo.', 409)
    throw error
  }
  saveScopes(id, user.role === 'admin' ? [] : scopes)
  if (password) appStore().prepare('DELETE FROM sessions WHERE user_id = ?').run(id)
  return toUser({ id, ...user, password_hash: password?.hash ?? row.password_hash })
}

export function deleteUser(id) {
  const row = appStore().prepare('SELECT role, password_hash FROM users WHERE id = ?').get(id)
  if (!row) throw bad('Usuario no encontrado.', 404)
  if (lastAdmin(row)) throw bad('Debe quedar al menos un administrador.')
  for (const table of ['sessions', 'user_scopes']) appStore().prepare(`DELETE FROM ${table} WHERE user_id = ?`).run(id)
  appStore().prepare('DELETE FROM users WHERE id = ?').run(id)
}

export function createSession(userId) {
  const token = randomBytes(32).toString('hex')
  appStore().prepare('DELETE FROM sessions WHERE expires_at < ?').run(new Date().toISOString())
  appStore().prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(sha(token), userId, new Date(Date.now() + SESSION_SECONDS * 1000).toISOString())
  return token
}

export const deleteSession = (token) => { if (token) appStore().prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(token)) }

export function sessionUser(token) {
  if (!token) return null
  const row = appStore().prepare('SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?').get(sha(token), new Date().toISOString())
  return row ? toUser(row) : null
}

// ponytail: bloqueo en memoria por correo (se pierde al reiniciar y no mira la IP); pasar a la base si hace falta.
const failures = new Map()
export async function login(email, password) {
  const mail = String(email ?? '').trim().toLowerCase()
  const entry = failures.get(mail)
  if (entry && entry.count >= 5 && Date.now() - entry.at < 15 * 60_000) throw bad('Demasiados intentos. Espera 15 minutos.', 429)
  const row = appStore().prepare('SELECT * FROM users WHERE email = ?').get(mail)
  // Se calcula scrypt aunque el correo no exista, para no revelar por tiempo qué cuentas hay.
  const given = await derive(String(password ?? '').slice(0, 200), row?.salt ?? 'sin-usuario', 64)
  if (!row?.password_hash || !timingSafeEqual(given, Buffer.from(row.password_hash, 'hex'))) {
    if (failures.size > 1000) failures.clear()
    failures.set(mail, { count: (entry && Date.now() - entry.at < 15 * 60_000 ? entry.count : 0) + 1, at: Date.now() })
    throw bad('Correo o contraseña incorrectos.', 401)
  }
  failures.delete(mail)
  return toUser(row)
}

// Login apagado por defecto: sin BI_AUTH=1 la app abre directa y toda API tiene acceso completo.
export const authEnabled = () => process.env.BI_AUTH === '1'

// --- Qué puede llamar cada quién. Todo lo que no esté aquí es solo de administrador.
const PUBLIC = /^\/api\/auth\/(status|login|logout|setup)$/
const TOKEN_FEED = /^\/api\/feeds\/[^/]+$/ // la ruta exige su propio token
const VIEWER = [
  ['GET', /^\/api\/sync\/status$/],
  ['GET', /^\/api\/(alerts|daily-report)$/], // filtran por el recorte de la petición
  ['GET', /^\/api\/templates(\/[^/]+)?$/], // galería de plantillas bajo Informes
  ['GET', /^\/api\/crm$/],
  ['GET', /^\/api\/(overview|sources)$/], // recortan por el acceso de la petición
  ['GET', /^\/api\/(desglose|desglose-dimension|leads|lead|anuncio)$/], // recortan por el acceso de la petición
  ['GET', /^\/api\/networks-compare$/],
  ['GET', /^\/api\/network-dashboard$/],
  ['GET', /^\/api\/instagram-dashboard$/],
  ['GET', /^\/api\/export$/],
  ['GET', /^\/api\/graph\//],
  ['GET', /^\/api\/memories$/], // memorias propias: filtran por locals.user.id
  ['POST', /^\/api\/memories$/],
  ['PUT', /^\/api\/memories\/[^/]+$/],
  ['DELETE', /^\/api\/memories\/[^/]+$/],
  ['GET', /^\/api\/meta-dashboard$/],
  ['POST', /^\/api\/(meta-dashboard|export|report)$/],
]

const LOOPBACK = /^(::1|(::ffff:)?127\.\d+\.\d+\.\d+)$/
const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i
const PROXY_HEADERS = ['forwarded', 'x-forwarded-for', 'x-forwarded-host', 'x-real-ip', 'cf-connecting-ip']

// Sin login, solo se atiende a este equipo; de fuera, únicamente los feeds, que exigen su token.
// El Host y las cabeceras de proxy delatan un túnel local (llega desde 127.0.0.1) y el "DNS rebinding".
export function refuseRemote({ method, pathname, address, headers }) {
  // BI_AUTH=1 (login) o BI_PUBLIC=1 (demo público sin login) permiten tráfico remoto.
  if (authEnabled() || process.env.BI_PUBLIC === '1') return false
  if (['GET', 'HEAD'].includes(method) && TOKEN_FEED.test(pathname)) return false
  return !LOOPBACK.test(address ?? '') || !LOCAL_HOST.test(headers.get('host') ?? '') || PROXY_HEADERS.some((name) => headers.has(name))
}

// Devuelve { status, error } si la petición no pasa, o { user, access } si pasa.
export function authorize({ method, pathname, token }) {
  if (!authEnabled()) return { user: null, access: null }
  const verb = method === 'HEAD' ? 'GET' : method
  if (PUBLIC.test(pathname) || (verb === 'GET' && TOKEN_FEED.test(pathname))) return { user: null, access: null }
  const user = sessionUser(token)
  if (!user) return { status: 401, error: 'Inicia sesión para continuar.' }
  if (user.role === 'admin') return { user, access: null }
  const access = { scopes: user.scopes }
  if (!VIEWER.some(([m, path]) => m === verb && path.test(pathname))) return { status: 403, error: 'Solo un administrador puede hacer esto.' }
  if (pathname === '/api/instagram-dashboard' && !access.scopes.some((s) => s.network === 'instagram')) return { status: 403, error: 'No tienes permiso para ver Instagram.' }
  if (pathname === '/api/meta-dashboard' && !access.scopes.some((s) => s.network === 'meta')) return { status: 403, error: 'No tienes permiso para ver Meta Ads.' }
  return { user, access }
}
