// Datos de la vista CRM y contrato /api/overview. El recorte por permisos lo aplica openDatabase.
import { crossPautaCrm } from './crm.mjs'
import { openDatabase } from './database.mjs'
import { NETWORK_NAMES } from './model.mjs'
import { previousPeriod, resolveDatePreset, resolvePeriod } from './period.mjs'
import { getFreshness } from './syncState.mjs'

const DIMENSIONS = ['zona', 'ciudad', 'centro', 'carrera']
const sum = (rows, key) => rows.reduce((total, row) => total + (row[key] ?? 0), 0)

export function crmSummary({ preset = 'last_90d', since, until } = {}) {
  const period = resolveDatePreset(preset, { since, until })
  const cross = crossPautaCrm(period)
  const db = openDatabase()
  let stages, rankings
  try {
    const where = 'FROM crm_leads WHERE date BETWEEN :since AND :until'
    // Etapas acumuladas: un matriculado también pasó por contactado e inscrito.
    stages = { ...db.prepare(`SELECT COUNT(*) AS leads, COALESCE(SUM(estado IN ('contactado','inscrito','matriculado')), 0) AS contacted,
      COALESCE(SUM(estado IN ('inscrito','matriculado')), 0) AS registered, COALESCE(SUM(estado = 'matriculado'), 0) AS enrolled,
      COALESCE(SUM(estado = 'descartado'), 0) AS discarded ${where}`).get(period) }
    rankings = Object.fromEntries(DIMENSIONS.map((d) => [d, db.prepare(`SELECT ${d} AS name, COUNT(*) AS leads, SUM(estado IN ('contactado','inscrito','matriculado')) AS contacted,
      SUM(estado IN ('inscrito','matriculado')) AS registered, SUM(estado = 'matriculado') AS enrollments ${where} GROUP BY ${d} ORDER BY enrollments DESC, leads DESC, name`).all(period).map((r) => ({ ...r }))]))
  } finally {
    db.close()
  }
  // El costo se calcula solo con campañas que cruzan: mezclar las demás lo falsearía.
  const matched = cross.filter((r) => r.match === 'ambos')
  const spend = sum(matched, 'spend'), enrollments = sum(matched, 'enrollments'), crmLeads = sum(matched, 'crm_leads')
  const side = (match, key) => ({ campaigns: cross.filter((r) => r.match === match).length, [key]: sum(cross.filter((r) => r.match === match), key) })
  return {
    period, stages, rankings, cross,
    totals: { spend, enrollments, crmLeads, costPerEnrollment: enrollments ? spend / enrollments : null, costPerCrmLead: crmLeads ? spend / crmLeads : null },
    unmatched: { soloPauta: side('solo_pauta', 'spend'), soloCrm: side('solo_crm', 'crm_leads') },
  }
}

// ---- Contrato /api/overview (tipos en model.d.ts). Todo sale de las filas de crossPautaCrm. ----
const AD_NETWORKS = ['meta', 'tiktok', 'linkedin', 'x']
const divide = (a, b) => (b ? a / b : null)
// Suma que distingue «no se reporta» (null) de cero.
const sumKnown = (rows, key) => (rows.some((r) => r[key] != null) ? sum(rows, key) : null)

function totalsOf(rows) {
  const matched = rows.filter((r) => r.match === 'ambos')
  return {
    spend: sum(rows, 'spend'), platformLeads: sumKnown(rows, 'platformLeads'), crmLeads: sum(rows, 'crmLeads'), enrolled: sum(rows, 'enrolled'),
    // Los costos usan solo campañas que cruzan: mezclar las demás los falsearía.
    costPerCrmLead: divide(sum(matched, 'spend'), sum(matched, 'crmLeads')), costPerEnrollment: divide(sum(matched, 'spend'), sum(matched, 'enrolled')),
  }
}

// Campañas del periodo. La red de cada una se decide con todas sus redes visibles, antes de filtrar:
// el CRM no sabe de redes, así que una campaña compartida entra entera o no entra.
function campaignsOf(range, networks) {
  return crossPautaCrm(range)
    .map((r) => ({ ...r, list: r.networks?.split(',').sort() ?? [] }))
    .filter((r) => !networks || r.list.some((n) => networks.includes(n)))
    .map((r) => ({
      network: r.list.length > 1 ? 'varias' : r.list[0] ?? null, networks: r.list, name: r.campaign_name,
      spend: r.spend, impressions: r.impressions, clicks: r.clicks, platformLeads: r.platform_leads, cpl: r.cpl,
      crmLeads: r.crm_leads, enrolled: r.enrollments, costPerCrmLead: r.cost_per_crm_lead, costPerEnrollment: r.cost_per_enrollment,
      match: r.match, stages: { contacted: r.contacted, registered: r.registered, discarded: r.discarded },
    }))
}

function addDetail(campaigns, range) {
  const db = openDatabase()
  let ads, pauta, crm
  try {
    ads = db.prepare(`SELECT campaign_name, network, adset_name, ad_name, SUM(spend) AS spend, SUM(impressions) AS impressions, SUM(clicks) AS clicks, SUM(leads) AS platformLeads
      FROM pauta_diaria WHERE date BETWEEN :since AND :until GROUP BY campaign_name, network, adset_name, ad_name ORDER BY spend DESC`).all(range)
    pauta = db.prepare('SELECT date, campaign_name, SUM(spend) AS spend, SUM(leads) AS platformLeads FROM pauta_diaria WHERE date BETWEEN :since AND :until GROUP BY date, campaign_name').all(range)
    crm = db.prepare("SELECT date, campaign_name, COUNT(*) AS crmLeads, SUM(estado = 'matriculado') AS enrolled FROM crm_leads WHERE date BETWEEN :since AND :until GROUP BY date, campaign_name").all(range)
  } finally {
    db.close()
  }
  const metrics = (rows) => {
    const spend = sum(rows, 'spend'), platformLeads = sumKnown(rows, 'platformLeads')
    return { spend, impressions: sum(rows, 'impressions'), clicks: sum(rows, 'clicks'), platformLeads, cpl: divide(spend, platformLeads) }
  }
  const byName = Map.groupBy(ads, (r) => r.campaign_name)
  const withAds = campaigns.map(({ stages, ...c }) => ({
    ...c,
    // ponytail: anuncios por nombre dentro de su conjunto (pauta_diaria no trae ids); con ids en la Fase 2.
    adsets: [...Map.groupBy(byName.get(c.name) ?? [], (r) => JSON.stringify([r.network, r.adset_name])).values()].map((rows) => ({
      network: rows[0].network, name: rows[0].adset_name, ...metrics(rows), ads: rows.map((r) => ({ name: r.ad_name, ...metrics([r]) })),
    })),
  }))
  const names = new Set(campaigns.map((c) => c.name))
  const days = new Map()
  for (const row of [...pauta, ...crm]) {
    if (!names.has(row.campaign_name)) continue
    const day = days.get(row.date) ?? { date: row.date, spend: 0, platformLeads: null, crmLeads: 0, enrolled: 0 }
    if (row.spend != null) day.spend += row.spend
    if (row.platformLeads != null) day.platformLeads = (day.platformLeads ?? 0) + row.platformLeads
    day.crmLeads += row.crmLeads ?? 0
    day.enrolled += row.enrolled ?? 0
    days.set(row.date, day)
  }
  return { campaigns: withAds, trend: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)) }
}

function byNetworkOf(campaigns) {
  const groups = Map.groupBy(campaigns.filter((c) => c.network), (c) => c.network)
  return [...groups].map(([network, rows]) => {
    const matched = rows.filter((r) => r.match === 'ambos')
    const { crmLeads, enrolled, ...totals } = totalsOf(rows)
    return {
      network, name: network === 'varias' ? 'Varias redes' : NETWORK_NAMES[network], ...totals, spendMatched: sum(matched, 'spend'),
      crmLeads: matched.length ? crmLeads : null, enrolled: matched.length ? enrolled : null, match: matched.length ? 'ambos' : 'solo_pauta',
    }
  }).sort((a, b) => b.spend - a.spend)
}

export function overview({ periodo, since, until, red } = {}, now = new Date()) {
  const period = resolvePeriod(periodo, { since, until }, now)
  const previous = previousPeriod(period)
  const networks = red ? red.split(',') : null
  const unknown = networks?.find((n) => !AD_NETWORKS.includes(n))
  if (unknown !== undefined) throw new Error(`Red desconocida: ${unknown}`)

  const campaigns = campaignsOf(period, networks)
  const matched = campaigns.filter((c) => c.match === 'ambos')
  const stage = (key) => campaigns.reduce((total, c) => total + (c.stages[key] ?? 0), 0)
  const totals = totalsOf(campaigns)
  return {
    period, previous, demo: getFreshness().sources.some((s) => s.demo),
    totals, previousTotals: totalsOf(campaignsOf(previous, networks)),
    funnel: { leads: totals.crmLeads, contacted: stage('contacted'), registered: stage('registered'), enrolled: totals.enrolled, discarded: stage('discarded') },
    coverage: { spendMatched: sum(matched, 'spend'), spendTotal: totals.spend, leadsMatched: sum(matched, 'crmLeads'), leadsTotal: totals.crmLeads },
    byNetwork: byNetworkOf(campaigns),
    ...addDetail(campaigns, { since: period.since, until: period.until }),
  }
}
