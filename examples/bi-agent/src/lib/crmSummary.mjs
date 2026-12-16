// Datos de la vista CRM y contrato /api/overview. El recorte por permisos lo aplica openDatabase.
import { crossPautaCrm } from './crm.mjs'
import { openDatabase, scopePauta } from './database.mjs'
import { cost } from './metrics.mjs'
import { NETWORK_NAMES } from './model.mjs'
import { addDays, ecuadorToday, previousPeriod, resolveDatePreset, resolvePeriod } from './period.mjs'
import { getLabels } from './tenant.mjs'
import { GOAL_DIMENSIONS, MATURITY_DAYS } from './universidad.mjs'
import { UNATTRIBUTED } from './ingest.mjs'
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
    // Etapas acumuladas: un matriculado también pasó por contactado, calificado e inscrito.
    stages = { ...db.prepare(`SELECT COUNT(*) AS leads, COALESCE(SUM(contacted), 0) AS contacted, COALESCE(SUM(qualified), 0) AS qualified,
      COALESCE(SUM(applied), 0) AS registered, COALESCE(SUM(enrolled), 0) AS enrolled,
      COALESCE(SUM(estado = 'descartado'), 0) AS discarded ${where}`).get(period) }
    rankings = Object.fromEntries(DIMENSIONS.map((d) => [d, db.prepare(`SELECT COALESCE(${d}, 'Sin dato') AS name, COUNT(*) AS leads, SUM(contacted) AS contacted, SUM(qualified) AS qualified,
      SUM(applied) AS registered, SUM(enrolled) AS enrollments ${where} GROUP BY ${d} ORDER BY enrollments DESC, leads DESC, name`).all(period).map((r) => ({ ...r }))]))
  } finally {
    db.close()
  }
  // Los costos usan solo campañas atribuibles (metrics.mjs): mezclar las demás los falsearía.
  const matched = cross.filter((r) => r.atribuible)
  const side = (match, key) => ({ campaigns: cross.filter((r) => r.match === match).length, [key]: sum(cross.filter((r) => r.match === match), key) })
  return {
    period, stages, rankings, cross,
    totals: {
      spend: sum(matched, 'spend'), enrollments: sum(matched, 'enrollments'), crmLeads: sum(matched, 'crm_leads'),
      costPerEnrollment: cost(cross, 'enrollments'), costPerCrmLead: cost(cross, 'crm_leads'), costPerQualified: cost(cross, 'qualified'), costPerApplicant: cost(cross, 'applicants'),
    },
    unmatched: { soloPauta: side('solo_pauta', 'spend'), soloCrm: side('solo_crm', 'crm_leads') },
  }
}

// ---- Contrato /api/overview (tipos en model.d.ts). Todo sale de las filas de crossPautaCrm. ----
const AD_NETWORKS = ['meta', 'google', 'tiktok', 'linkedin', 'x']
const divide = (a, b) => (b ? a / b : null)
// Suma que distingue «no se reporta» (null) de cero.
const sumKnown = (rows, key) => (rows.some((r) => r[key] != null) ? sum(rows, key) : null)

function totalsOf(rows) {
  return {
    spend: sum(rows, 'spend'), platformLeads: sumKnown(rows, 'platformLeads'), crmLeads: sum(rows, 'crmLeads'), qualified: sum(rows, 'qualified'),
    applicants: sum(rows, 'applicants'), enrolled: sum(rows, 'enrolled'),
    costPerCrmLead: cost(rows, 'crmLeads'), costPerQualified: cost(rows, 'qualified'), costPerApplicant: cost(rows, 'applicants'), costPerEnrollment: cost(rows, 'enrolled'),
  }
}

// Campañas del periodo. La red de cada una se decide con todas sus redes visibles, antes de filtrar:
// el CRM no sabe de redes, así que una campaña compartida entra entera o no entra.
function reasonFor(c, dim) {
  if (c.match === 'solo_crm') return 'Campaña propia del CRM, sin inversión en redes: no hay un anuncio al que atribuirla.'
  if (c.match !== 'solo_pauta') return null
  if (dim?.objetivo && dim.objetivo !== 'leads') return `Objetivo de ${dim.objetivo}: no tiene formulario, por eso no genera leads en el CRM.`
  if (c.platform_leads == null) return 'La red no reporta leads y el CRM no trae el ID de esta campaña.'
  return 'Ningún lead del CRM trae el ID de esta campaña.'
}

function campaignsOf(range, networks) {
  const db = openDatabase()
  let dims
  try { dims = new Map(db.prepare('SELECT campaign_name_raw AS name, MIN(objetivo) AS objetivo FROM dim_campaign GROUP BY campaign_name_raw').all().map((r) => [r.name, r])) } finally { db.close() }
  return crossPautaCrm(range)
    .map((r) => ({ ...r, list: r.networks?.split(',').sort() ?? [] }))
    .filter((r) => !networks || r.list.some((n) => networks.includes(n)))
    .map((r) => ({
      network: r.list.length > 1 ? 'varias' : r.list[0] ?? null, networks: r.list, name: r.campaign_name,
      spend: r.spend, impressions: r.impressions, clicks: r.clicks, platformLeads: r.platform_leads, cpl: r.cpl,
      crmLeads: r.crm_leads, qualified: r.qualified, applicants: r.applicants, enrolled: r.enrollments,
      costPerCrmLead: r.cost_per_crm_lead, costPerQualified: r.cost_per_qualified, costPerApplicant: r.cost_per_applicant, costPerEnrollment: r.cost_per_enrollment,
      match: r.match, reason: reasonFor(r, dims.get(r.campaign_name)), atribuible: Boolean(r.atribuible), stages: { contacted: r.contacted, discarded: r.discarded, weak: r.weak_matches, unattributed: r.unattributed },
    }))
}

function addDetail(campaigns, range) {
  const db = openDatabase()
  let ads, pauta, crm
  try {
    ads = db.prepare(`SELECT campaign_name, network, adset_name, ad_id, MAX(ad_name) AS ad_name, SUM(spend) AS spend, SUM(impressions) AS impressions, SUM(clicks) AS clicks, SUM(leads) AS platformLeads
      FROM pauta_diaria WHERE date BETWEEN :since AND :until GROUP BY campaign_name, network, adset_name, ad_id ORDER BY spend DESC`).all(range)
    pauta = db.prepare('SELECT date, campaign_name, SUM(spend) AS spend, SUM(leads) AS platformLeads FROM pauta_diaria WHERE date BETWEEN :since AND :until GROUP BY date, campaign_name').all(range)
    crm = db.prepare("SELECT date, campaign_name, COUNT(*) AS crmLeads, SUM(enrolled) AS enrolled FROM crm_leads WHERE date BETWEEN :since AND :until GROUP BY date, campaign_name").all(range)
  } finally {
    db.close()
  }
  const metrics = (rows) => {
    const spend = sum(rows, 'spend'), platformLeads = sumKnown(rows, 'platformLeads')
    return { spend, impressions: sum(rows, 'impressions'), clicks: sum(rows, 'clicks'), platformLeads, cpl: divide(spend, platformLeads) }
  }
  const byName = Map.groupBy(ads, (r) => r.campaign_name)
  const withAds = campaigns.map(({ stages, atribuible, ...c }) => ({
    ...c,
    adsets: [...Map.groupBy(byName.get(c.name) ?? [], (r) => JSON.stringify([r.network, r.adset_name])).values()].map((rows) => ({
      network: rows[0].network, name: rows[0].adset_name, ...metrics(rows), ads: rows.map((r) => ({ id: r.ad_id, name: r.ad_name, ...metrics([r]) })),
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
    const matched = rows.filter((r) => r.atribuible)
    const { crmLeads, qualified, applicants, enrolled, ...totals } = totalsOf(rows)
    const known = (value) => (matched.length ? value : null)
    return {
      network, name: network === 'varias' ? 'Varias redes' : NETWORK_NAMES[network], ...totals, spendMatched: sum(matched, 'spend'),
      crmLeads: known(crmLeads), qualified: known(qualified), applicants: known(applicants), enrolled: known(enrolled), match: matched.length ? 'ambos' : 'solo_pauta',
    }
  }).sort((a, b) => b.spend - a.spend)
}

// Gasto que no se puede seguir hasta una persona, por red y motivo.
function untraceable(range, networks) {
  const db = openDatabase()
  try {
    if (networks) scopePauta(db, networks)
    return db.prepare("SELECT networks AS network, rastreo AS reason, SUM(spend) AS spend FROM pauta_crm WHERE date BETWEEN :since AND :until AND spend > 0 AND NOT atribuible GROUP BY networks, rastreo ORDER BY spend DESC")
      .all(range).map((r) => ({ ...r }))
  } finally {
    db.close()
  }
}

// Madurez de cohorte: solo los leads de hace MATURITY_DAYS o más pueden darse por cerrados. Las matrículas y el
// costo por matrícula de una cohorte más joven son provisionales y nunca se comparan como caída.
export function maturityOf(period, totalsFor, now = new Date()) {
  const cutoff = addDays(ecuadorToday(now), -MATURITY_DAYS)
  const range = period.since <= cutoff ? { since: period.since, until: period.until < cutoff ? period.until : cutoff } : null
  return { days: MATURITY_DAYS, cutoff, provisional: period.until > cutoff, range, totals: range ? totalsFor(range) : null }
}

// Ritmo del periodo académico en curso: meta de matrículas y presupuesto contra lo real, semana a semana.
// Matrículas de personas que ya se matricularon (por fecha de matrícula); el gasto, por fecha de pauta.
function paceOf(now) {
  const db = openDatabase()
  try {
    const today = ecuadorToday(now)
    const p = db.prepare("SELECT * FROM dim_periodo WHERE apertura <= :t AND cierre >= :t").get({ t: today }) ?? db.prepare('SELECT * FROM dim_periodo ORDER BY cierre DESC LIMIT 1').get()
    if (!p) return null
    const through = p.cierre < today ? p.cierre : addDays(today, -1)
    const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1
    const total = days(p.apertura, p.cierre)
    const spend = db.prepare('SELECT date, SUM(spend) AS v FROM pauta_diaria WHERE date BETWEEN :a AND :c GROUP BY date').all({ a: p.apertura, c: through })
    const enr = db.prepare('SELECT enrolled_date AS date, COUNT(*) AS v FROM crm_leads WHERE enrolled_date BETWEEN :a AND :c GROUP BY enrolled_date').all({ a: p.apertura, c: through })
    const weeks = []
    let gasto = 0, mat = 0
    for (let w = 0; ; w++) {
      const start = addDays(p.apertura, w * 7), end = addDays(start, 6)
      if (start > through) break
      const upTo = end < through ? end : through
      gasto += spend.filter((r) => r.date >= start && r.date <= upTo).reduce((t, r) => t + r.v, 0)
      mat += enr.filter((r) => r.date >= start && r.date <= upTo).reduce((t, r) => t + r.v, 0)
      const share = days(p.apertura, upTo) / total
      weeks.push({ week: w + 1, until: upTo, spend: gasto, enrolled: mat, budgetToDate: p.presupuesto * share, goalToDate: p.meta_matriculas * share })
    }
    const last = weeks.at(-1) ?? { spend: 0, enrolled: 0, budgetToDate: 0, goalToDate: 0 }
    return { periodo: p.periodo, apertura: p.apertura, cierre: p.cierre, through, goal: p.meta_matriculas, budget: p.presupuesto, spend: last.spend, enrolled: last.enrolled, budgetToDate: last.budgetToDate, goalToDate: last.goalToDate, weeks }
  } finally {
    db.close()
  }
}

// Metas por dimensión (dim_meta) contra lo real a la fecha: la dimensión y su valor salen de los datos, no del código.
function goalsOf(pace) {
  if (!pace) return []
  const db = openDatabase()
  try {
    const columns = Object.fromEntries(Object.entries(GOAL_DIMENSIONS).map(([k, d]) => [k, d.column]))
    const total = Math.round((Date.parse(pace.cierre) - Date.parse(pace.apertura)) / 86400000) + 1
    const elapsed = Math.round((Date.parse(pace.through) - Date.parse(pace.apertura)) / 86400000) + 1
    return db.prepare('SELECT dimension, valor, objetivo FROM dim_meta WHERE periodo = :p ORDER BY dimension, objetivo DESC').all({ p: pace.periodo }).filter((g) => columns[g.dimension]).map((g) => {
      const actual = db.prepare(`SELECT COUNT(*) AS n FROM crm_leads WHERE ${columns[g.dimension]} = :v AND enrolled_date BETWEEN :a AND :c`).get({ v: g.valor, a: pace.apertura, c: pace.through }).n
      return { dimension: g.dimension, label: GOAL_DIMENSIONS[g.dimension].label, valor: g.valor, objetivo: g.objetivo, actual, esperado: g.objetivo * Math.min(1, elapsed / total) }
    })
  } finally {
    db.close()
  }
}

export function overview({ periodo, since, until, red } = {}, now = new Date()) {
  const period = resolvePeriod(periodo, { since, until }, now)
  const previous = previousPeriod(period)
  const networks = red ? red.split(',') : null
  const unknown = networks?.find((n) => !AD_NETWORKS.includes(n))
  if (unknown !== undefined) throw new Error(`Red desconocida: ${unknown}`)

  const campaigns = campaignsOf(period, networks)
  const pace = paceOf(now)
  const matched = campaigns.filter((c) => c.atribuible)
  const stage = (key) => campaigns.reduce((total, c) => total + (c.stages[key] ?? 0), 0)
  const totals = totalsOf(campaigns)
  const detail = addDetail(campaigns, { since: period.since, until: period.until })
  const unattributed = campaigns.find((c) => c.name === UNATTRIBUTED) ?? {}
  return {
    period, previous, demo: getFreshness().sources.some((s) => s.demo),
    totals, previousTotals: totalsOf(campaignsOf(previous, networks)),
    maturity: maturityOf(period, (range) => totalsOf(campaignsOf(range, networks)), now),
    funnel: { leads: totals.crmLeads, contacted: stage('contacted'), qualified: totals.qualified, registered: totals.applicants, enrolled: totals.enrolled, discarded: stage('discarded') },
    coverage: {
      spendMatched: sum(matched, 'spend'), spendTotal: totals.spend, leadsMatched: sum(matched, 'crmLeads'), leadsTotal: totals.crmLeads,
      leadsWeak: stage('weak'), leadsUnattributed: stage('unattributed'),
      untraceable: untraceable({ since: period.since, until: period.until }, networks),
    },
    byNetwork: byNetworkOf(campaigns), pace, goals: goalsOf(pace), labels: getLabels(),
    ...detail,
    // «Sin atribución» no es una campaña: son personas sin anuncio al que atribuirlas (offline, directo o sin identificadores).
    campaigns: detail.campaigns.filter((c) => c.name !== UNATTRIBUTED),
    unattributed: detail.campaigns.find((c) => c.name === UNATTRIBUTED) ? { crmLeads: unattributed.crmLeads, qualified: unattributed.qualified, applicants: unattributed.applicants, enrolled: unattributed.enrolled } : null,
  }
}
