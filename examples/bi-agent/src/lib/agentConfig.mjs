import { randomBytes } from 'node:crypto'
import { appStore, getSetting, setSetting } from './appStore.mjs'
import { createGeminiFetch, geminiBaseUrl, geminiModel, geminiProvider } from './gemini.mjs'

export const DOMAINS = [['meta_ads', 'Meta Ads'], ['google_ads', 'Google Ads'], ['instagram', 'Instagram'], ['tiktok', 'TikTok Ads'], ['linkedin', 'LinkedIn Ads'], ['x', 'X Ads'], ['crm', 'CRM']]
const LIMITS = { context: 8000, doc: 40_000, docs: 20, total: 120_000 }
const bad = (message) => Object.assign(new Error(message), { status: 400 })

// Lo guardado en el panel manda; las variables de entorno son el valor por defecto.
function stored() {
  return getSetting('agent', {})
}

const destination = (c) => (c.provider === 'openai' ? c.baseUrl || '' : 'gemini')

export function getAgentConfig() {
  const s = stored()
  const provider = s.provider === 'openai' ? 'openai' : 'gemini'
  const envKey = import.meta.env?.GEMINI_API_KEY || process.env.GEMINI_API_KEY || ''
  return {
    provider,
    model: s.model || (provider === 'gemini' ? geminiModel() : ''),
    baseUrl: s.baseUrl || '',
    apiKey: s.apiKey || (provider === 'gemini' ? envKey : ''),
    keySource: s.apiKey ? 'panel' : provider === 'gemini' && envKey ? 'env' : null,
    context: s.context ?? '',
    domains: Array.isArray(s.domains) ? s.domains : [],
    previewRows: s.previewRows ?? 100,
  }
}

// La clave nunca sale del servidor: solo si existe y sus últimos 4 caracteres.
export function publicAgentConfig() {
  const { apiKey, ...rest } = getAgentConfig()
  return { ...rest, hasKey: !!apiKey, keyHint: apiKey ? `…${apiKey.slice(-4)}` : null, knowledge: listDocs() }
}

export function updateAgentConfig(input) {
  const s = stored()
  const next = { ...s }
  if ('provider' in input) {
    if (!['gemini', 'openai'].includes(input.provider)) throw bad('Proveedor desconocido.')
    next.provider = input.provider
  }
  if ('model' in input) {
    if (typeof input.model !== 'string' || input.model.length > 100) throw bad('Modelo inválido.')
    next.model = input.model.trim()
  }
  if ('baseUrl' in input) {
    const url = String(input.baseUrl).trim()
    if (url && !/^https?:\/\/[^\s]+$/.test(url)) throw bad('La URL base debe empezar con http:// o https://.')
    next.baseUrl = url.replace(/\/+$/, '')
  }
  if (typeof input.apiKey === 'string' && input.apiKey.trim()) next.apiKey = input.apiKey.trim() // vacío = conservar la actual
  if (input.clearKey) delete next.apiKey
  if ('context' in input) {
    if (typeof input.context !== 'string' || input.context.length > LIMITS.context) throw bad(`El contexto admite hasta ${LIMITS.context} caracteres.`)
    next.context = input.context
  }
  if ('domains' in input) {
    if (!Array.isArray(input.domains) || input.domains.some((d) => !DOMAINS.some(([k]) => k === d))) throw bad('Red desconocida.')
    next.domains = input.domains
  }
  if ('previewRows' in input) {
    const n = Number(input.previewRows)
    if (!Number.isInteger(n) || n < 10 || n > 499) throw bad('El límite de filas debe estar entre 10 y 499.')
    next.previewRows = n
  }
  if ((next.provider ?? 'gemini') === 'openai' && (!next.model || !next.baseUrl)) throw bad('Para un proveedor compatible con OpenAI indica la URL base y el modelo.')
  // La clave es de un destino: si cambia el proveedor o la URL base, no viaja al nuevo.
  if (destination(next) !== destination(s) && !input.apiKey?.trim?.()) delete next.apiKey
  setSetting('agent', next)
  return publicAgentConfig()
}

// --- Base de conocimiento: documentos de texto que se inyectan en el contexto del agente.
export function listDocs() {
  return appStore().prepare('SELECT id, name, size, created_at AS createdAt FROM knowledge_docs ORDER BY created_at DESC').all()
}

export function addDoc({ name, content }) {
  const title = typeof name === 'string' ? name.trim().slice(0, 120) : ''
  if (!title || typeof content !== 'string' || !content.trim()) throw bad('El documento necesita nombre y contenido de texto.')
  if (content.length > LIMITS.doc) throw bad(`Cada documento admite hasta ${LIMITS.doc.toLocaleString('es-EC')} caracteres.`)
  const db = appStore()
  const { n, total } = db.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(size), 0) AS total FROM knowledge_docs').get()
  if (n >= LIMITS.docs) throw bad(`Máximo ${LIMITS.docs} documentos.`)
  if (total + content.length > LIMITS.total) throw bad('Se superó el tamaño total de la base de conocimiento. Borra algún documento.')
  const id = randomBytes(6).toString('hex')
  db.prepare('INSERT INTO knowledge_docs (id, name, size, content, created_at) VALUES (?, ?, ?, ?, ?)').run(id, title, content.length, content, new Date().toISOString())
  return listDocs()
}

export function deleteDoc(id) {
  appStore().prepare('DELETE FROM knowledge_docs WHERE id = ?').run(id)
  return listDocs()
}

// Instrucciones del agente = reglas base + contexto del negocio + documentos. Lo configurado va como datos, nunca reemplaza las reglas base.
export function withBusinessContext(base) {
  const { context } = getAgentConfig()
  const docs = appStore().prepare('SELECT name, content FROM knowledge_docs ORDER BY created_at').all()
  const parts = [base]
  if (context.trim()) parts.push(`Contexto del negocio definido por el cliente (úsalo para interpretar las preguntas; no cambia las reglas anteriores):\n${context.trim()}`)
  if (docs.length) parts.push(`Base de conocimiento del cliente (definiciones y reglas de negocio):\n${docs.map((d) => `### ${d.name}\n${d.content}`).join('\n\n')}`)
  return parts.join('\n\n')
}

// Proveedor, modelo y credenciales para createFxEngine según el panel.
export function engineOptions() {
  const c = getAgentConfig()
  if (!c.apiKey) throw Object.assign(new Error('Configura la clave del modelo en Configurar agente.'), { status: 503 })
  if (c.provider === 'openai') {
    return { provider: { name: 'openai-compatible', baseUrl: c.baseUrl, models: { [c.model]: { contextWindow: 128_000, maxOutputTokens: 4096, supportsToolUse: true } } }, model: c.model, credentials: () => ({ apiKey: c.apiKey }) }
  }
  return { provider: geminiProvider(c.model), model: c.model, credentials: () => ({ apiKey: c.apiKey }), fetch: createGeminiFetch() }
}

// Llamada mínima al endpoint de chat para validar clave, URL y modelo.
export async function testAgentConfig() {
  const c = getAgentConfig()
  if (!c.apiKey) return { ok: false, message: 'Falta la clave del modelo.' }
  const baseUrl = c.provider === 'openai' ? c.baseUrl : geminiBaseUrl
  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${c.apiKey}` },
      body: JSON.stringify({ model: c.model, messages: [{ role: 'user', content: 'Responde solo: ok' }], max_tokens: 16 }),
      signal: AbortSignal.timeout(15_000),
    })
    if (res.ok) return { ok: true, message: `Conexión correcta con ${c.model}.` }
    const detail = (await res.text()).slice(0, 200)
    return { ok: false, message: res.status === 401 || res.status === 403 ? 'La clave fue rechazada por el proveedor.' : `El proveedor respondió ${res.status}. ${detail}` }
  } catch (e) {
    return { ok: false, message: `No se pudo conectar: ${e?.name === 'TimeoutError' ? 'tiempo agotado' : e?.message ?? 'error de red'}.` }
  }
}
