// Datos de demostración de Power BI y memoria. Se siembran una sola vez (hay una marca en settings),
// con cifras sacadas de pauta_diaria y crm_leads. Lo que el usuario edite o borre no se vuelve a crear.
import { createHash, randomBytes } from 'node:crypto'
import { appStore, getSetting, setSetting } from './appStore.mjs'
import { openDatabase } from './database.mjs'
import { money } from './format.mjs'
import { resolveDatePreset } from './export-catalog.mjs'
import { networkTables } from './exportRunner.mjs'
import { createFeed, listFeeds } from './feeds.mjs'
import { saveTurn } from './memory.mjs'
import { PAUTA_CPL } from './metrics.mjs'
import { getUnifiedSpec, runUnified } from './powerbiUnified.mjs'

// Las últimas actualizaciones programadas (06:00, 12:00 y 18:00 de Ecuador) antes de «ahora».
function refreshSlots(count, now) {
  const slots = []
  for (let day = 0; slots.length < count; day++) {
    for (const hour of [23, 17, 11]) {
      const at = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - day, hour))
      if (at < now && slots.length < count) slots.push(at.toISOString())
    }
  }
  return slots
}

export function seedPowerbiDemo(now = new Date()) {
  if (getSetting('demo_powerbi')) return
  setSetting('demo_powerbi', now.toISOString())
  // Activa, pero el token es aleatorio y se descarta: para conectar hay que regenerarlo.
  if (getSetting('powerbi') === null) {
    const token = randomBytes(24).toString('hex')
    setSetting('powerbi', { enabled: true, hash: createHash('sha256').update(token).digest('hex'), hint: `…${token.slice(-4)}`, createdAt: now.toISOString() })
  }
  const slots = refreshSlots(6, now)
  if (!listFeeds().length) {
    const daily = networkTables('tiktok').find((t) => t.table === 'tiktok_ads_daily')
    const specs = [
      ['Meta: campañas del último mes', { network: 'meta', level: 'campaign', fields: ['spend', 'impressions', 'clicks', 'leads'], datePreset: 'last_30d', structure: 'flat' }],
      ['TikTok: datos de la red', { network: 'tiktok', dataset: daily.table, columns: daily.columns.map((c) => c.key), structure: 'flat' }],
    ]
    specs.forEach(([name, spec], i) => {
      const feed = createFeed({ name, spec })
      const id = `demo-${i + 1}`
      appStore().prepare('UPDATE feeds SET id = ?, pulls = ?, last_pulled_at = ? WHERE id = ?').run(id, slots.length * (i + 1), slots[i], feed.id)
    })
  }
  if (getSetting('powerbi_unified_pulls') === null) {
    const spec = getUnifiedSpec()
    const rows = runUnified(spec, now).rows.length
    setSetting('powerbi_unified_pulls', slots.map((at) => ({ at, rows, format: spec.format, demo: true })))
  }
}

const usd = (n) => money(Number(n))
const names = { meta: 'Meta Ads', tiktok: 'TikTok Ads', linkedin: 'LinkedIn Ads', x: 'X Ads' }

export function seedMemoryDemo(userId = null, now = new Date()) {
  const flag = `demo_memory:${userId ?? 'local'}`
  if (getSetting(flag)) return
  const period = resolveDatePreset('last_30d', {}, now)
  const networksSql = `SELECT network, SUM(spend) AS spend, SUM(leads) AS leads, ${PAUTA_CPL} AS cpl FROM pauta_diaria WHERE date BETWEEN :since AND :until GROUP BY network ORDER BY spend DESC`
  const zonesSql = "SELECT zona, SUM(estado = 'matriculado') AS matriculas, COUNT(*) AS leads FROM crm_leads WHERE date BETWEEN :since AND :until GROUP BY zona ORDER BY matriculas DESC, zona"
  // Cada consulta pasa por los permisos de quien la pide: un usuario sin Meta no recibe cifras de Meta.
  const db = openDatabase()
  let networks, zones, targets
  try {
    const all = (sql, params) => db.prepare(sql).all(...(params ? [params] : [])).map((row) => ({ ...row }))
    networks = all(networksSql, { since: period.since, until: period.until })
    zones = all(zonesSql, { since: period.since, until: period.until })
    targets = all('SELECT campaign_name, MAX(target_cpl) AS target FROM meta_ad_insights GROUP BY campaign_name ORDER BY campaign_name')
  } finally {
    db.close()
  }

  const facts = [
    ...targets.slice(0, 2).map((t) => `La meta de CPL de ${t.campaign_name} es ${usd(t.target)}.`),
    'En los reportes de matrícula, mostrar primero el desglose por zona.',
    ...(networks.length ? [`La red con más inversión es ${names[networks[0].network]}: revisarla primero cada semana.`] : []),
  ]
  const insert = appStore().prepare('INSERT OR IGNORE INTO memories (id, user_id, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?)')
  facts.forEach((fact, i) => insert.run(`demo-${userId ?? 'local'}-${i}`, userId, fact, now.toISOString(), now.toISOString()))

  const conversation = `demo-${userId ?? 'local'}`
  if (networks.length) {
    saveTurn(userId, conversation, {
      question: '¿Cómo va la inversión por red en los últimos 30 días?',
      answer: `Del ${period.since} al ${period.until}: ${networks.map((n) => `${names[n.network]} invirtió ${usd(n.spend)}${n.cpl == null ? ' (no reporta leads)' : ` con CPL de ${usd(n.cpl)}`}`).join('; ')}.`,
      queries: [{ title: 'Inversión por red', sql: networksSql, period }],
    })
  }
  if (zones.length) {
    saveTurn(userId, conversation, {
      question: '¿Y las matrículas por zona en ese periodo?',
      answer: `La zona ${zones[0].zona} lidera con ${zones[0].matriculas} matrículas de ${zones[0].leads} leads. En total: ${zones.reduce((t, z) => t + z.matriculas, 0)} matrículas.`,
      queries: [{ title: 'Matrículas por zona', sql: zonesSql, period }],
    })
  }
  setSetting(flag, now.toISOString())
}
