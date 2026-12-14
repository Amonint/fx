// Desglose de la pauta hasta la persona: cuenta, campaña, conjunto, anuncio y lead, con las columnas de la red y las del
// CRM en cada nivel. Una sola fuente para la tabla, el panel lateral y el agente. Solo lectura; openDatabase recorta por permisos.
//
// Reglas que hacen que los hijos sumen al padre:
//  - la pauta siempre trae todos sus IDs, así que cada fila de gasto cae en un solo hijo;
//  - un lead atribuido solo por campaña (sin anuncio) cae en «Sin conjunto identificado» / «Sin anuncio identificado»;
//  - los leads sin red (offline, directo, sin identificadores) no pertenecen a ninguna campaña: van aparte.
import { leadTouches } from './crmCampaigns.mjs'
import { openDatabase } from './database.mjs'
import { daysBetween, ecuadorToday, resolvePeriod } from './period.mjs'
import { NETWORK_NAMES } from './model.mjs'

export const LEVELS = ['cuenta', 'campana', 'conjunto', 'anuncio', 'lead']
const AD_NETWORKS = ['meta', 'google', 'tiktok', 'linkedin', 'x']
const KEYS = {
  cuenta: ['network', 'account_name'],
  campana: ['network', 'account_name', 'campaign_id'],
  conjunto: ['network', 'account_name', 'campaign_id', 'adset_id'],
  anuncio: ['network', 'account_name', 'campaign_id', 'adset_id', 'ad_id'],
}
export const SIN = '_sin'
const UNIDENTIFIED = { conjunto: 'Sin conjunto identificado', anuncio: 'Sin anuncio identificado' }
// Columna del lead que corresponde a cada filtro de la ruta.
const FILTER_COLUMN = { red: 'network', cuenta: 'account_name', campana: 'campaign_id', conjunto: 'adset_id', anuncio: 'ad_id' }
const METHODS = ['ad_id', 'campaign_id', 'utm_id', 'nombre']

const num = (v) => (v == null ? null : Number(v))
const div = (a, b) => (a == null || !b ? null : a / b)

// Lee los filtros de la ruta; lanza con un mensaje en español si algo no es válido.
export function filtersOf(q = {}) {
  const f = {}
  for (const key of ['red', 'cuenta', 'campana', 'conjunto', 'anuncio', 'nivel', 'programa']) if (q[key]) f[key] = String(q[key])
  if (f.red && !AD_NETWORKS.includes(f.red)) throw new Error(`Red desconocida: ${f.red}`)
  if (f.nivel && !['grado', 'posgrado'].includes(f.nivel)) throw new Error(`Nivel desconocido: ${f.nivel}`)
  return f
}

// Pauta: condiciones sobre pauta_diaria.
function pautaWhere(f) {
  const where = [], params = {}
  for (const [key, column] of Object.entries(FILTER_COLUMN)) {
    if (!f[key]) continue
    // Lo «sin identificar» no tiene gasto: nada de pauta cae allí.
    if (f[key] === SIN) where.push('0')
    else { where.push(`${column} = :${key}`); params[key] = f[key] }
  }
  if (f.nivel) { where.push('(network, campaign_id) IN (SELECT network, campaign_id FROM dim_campaign WHERE nivel = :nivel)'); params.nivel = f.nivel }
  return { sql: where.length ? ` AND ${where.join(' AND ')}` : '', params }
}

// CRM: cada lead se coloca en la jerarquía de la pauta por su anuncio (o, si solo se sabe la campaña, por su campaña).
const LEADS = `
  WITH ref_ad AS (SELECT network, ad_id, MIN(account_name) AS account_name, MIN(campaign_id) AS campaign_id, MIN(adset_id) AS adset_id FROM pauta_diaria GROUP BY network, ad_id),
  ref_camp AS (SELECT network, campaign_id, MIN(account_name) AS account_name FROM pauta_diaria GROUP BY network, campaign_id),
  L AS (
    SELECT l.*, COALESCE(a.account_name, c.account_name) AS account_name, COALESCE(a.campaign_id, l.campaign_id) AS cid, a.adset_id AS adset_id
    FROM crm_leads l LEFT JOIN ref_ad a ON a.network = l.network AND a.ad_id = l.ad_id
      LEFT JOIN ref_camp c ON c.network = l.network AND c.campaign_id = l.campaign_id
    WHERE l.network IS NOT NULL
  )`

function crmWhere(f, base) {
  const where = [base === 'evento' ? 'date <= :until' : 'date BETWEEN :since AND :until'], params = {}
  for (const [key, column] of Object.entries(FILTER_COLUMN)) {
    if (!f[key]) continue
    const col = key === 'campana' ? 'cid' : key === 'red' ? 'network' : column
    if (f[key] === SIN) where.push(`${col} IS NULL`)
    else { where.push(`${col} = :${key}`); params[key] = f[key] }
  }
  if (f.nivel) { where.push('nivel = :nivel'); params.nivel = f.nivel }
  if (f.programa) { where.push('carrera = :programa'); params.programa = f.programa }
  return { sql: ` WHERE ${where.join(' AND ')}`, params }
}

function crmSelect(base) {
  const inPeriod = (col) => `SUM(${col} BETWEEN :since AND :until)`
  const stages = base === 'evento'
    ? `${inPeriod('date')} AS leads, ${inPeriod('contacted_date')} AS contacted, ${inPeriod('qualified_date')} AS qualified, ${inPeriod('applied_date')} AS applied, ${inPeriod('admitted_date')} AS admitted, ${inPeriod('enrolled_date')} AS enrolled, ${inPeriod('date')} AS mature`
    : 'COUNT(*) AS leads, SUM(contacted) AS contacted, SUM(qualified) AS qualified, SUM(applied) AS applied, SUM(admitted) AS admitted, SUM(enrolled) AS enrolled, SUM(mature) AS mature'
  return `${stages}, ${METHODS.map((m) => `SUM(match_method = '${m}') AS m_${m}`).join(', ')}`
}

function names(db) {
  const map = new Map()
  for (const r of db.prepare('SELECT DISTINCT network, account_name, campaign_id, campaign_name, adset_id, adset_name, ad_id, ad_name FROM pauta_diaria').all()) {
    map.set(`c|${r.network}|${r.campaign_id}`, r.campaign_name)
    map.set(`s|${r.network}|${r.adset_id}`, r.adset_name)
    map.set(`a|${r.network}|${r.ad_id}`, r.ad_name)
  }
  return map
}

export const accountLabel = (network, account) => account ?? NETWORK_NAMES[network]

const pautaMetrics = (r) => {
  const spend = num(r.spend) ?? 0, impressions = num(r.impressions) ?? 0, clicks = num(r.clicks) ?? 0
  const platformLeads = num(r.leads), reach = num(r.reach)
  return {
    spend, impressions, clicks, platformLeads, reach, frequency: div(reach == null ? null : impressions, reach),
    ctr: div(clicks * 100, impressions), cpc: div(spend, clicks), cpm: div(spend * 1000, impressions),
    // Si la red no reporta leads, su gasto no entra en el CPL de la red.
    cpl: platformLeads == null ? null : div(spend, platformLeads),
  }
}

const crmMetrics = (c, spend) => {
  const leads = num(c?.leads) ?? 0, contacted = num(c?.contacted) ?? 0, qualified = num(c?.qualified) ?? 0, applied = num(c?.applied) ?? 0
  const admitted = num(c?.admitted) ?? 0, enrolled = num(c?.enrolled) ?? 0, mature = num(c?.mature) ?? 0
  const methods = Object.fromEntries(METHODS.map((m) => [m, num(c?.[`m_${m}`]) ?? 0]))
  const [method, top] = Object.entries(methods).sort((a, b) => b[1] - a[1])[0]
  return {
    leads, contacted, qualified, applied, admitted, enrolled, contactRate: div(contacted, leads),
    costPerLead: div(spend, leads), costPerQualified: div(spend, qualified), costPerEnrolled: div(spend, enrolled),
    // Provisional: parte de la cohorte aún no cumple la madurez y puede seguir matriculando.
    provisional: leads > 0 && mature < leads, tracking: leads ? { method, share: top / leads, methods } : null,
  }
}

// Una fila por hijo del nivel pedido, dentro de los filtros. `base`: 'cohorte' (por fecha del lead) o 'evento'
// (cada etapa por su propia fecha).
export function breakdown(level, query = {}) {
  if (!KEYS[level]) throw new Error(`Nivel desconocido: ${level}`)
  const period = resolvePeriod(query.periodo ?? 'last_90d', query)
  const f = filtersOf(query)
  const base = query.base === 'evento' ? 'evento' : 'cohorte'
  const cols = KEYS[level]
  const db = openDatabase()
  try {
    const p = pautaWhere(f)
    const pauta = db.prepare(`SELECT ${cols.join(', ')}, SUM(spend) AS spend, SUM(impressions) AS impressions, SUM(clicks) AS clicks, SUM(leads) AS leads, SUM(reach) AS reach
      FROM pauta_diaria WHERE date BETWEEN :since AND :until${p.sql} GROUP BY ${cols.join(', ')}`).all({ since: period.since, until: period.until, ...p.params })
    const c = crmWhere(f, base)
    const groupCols = cols.map((col) => (col === 'campaign_id' ? 'cid' : col))
    const crm = db.prepare(`${LEADS} SELECT ${groupCols.map((g, i) => `${g} AS ${cols[i]}`).join(', ')}, ${crmSelect(base)} FROM L${c.sql} GROUP BY ${groupCols.join(', ')}`)
      .all({ since: period.since, until: period.until, ...c.params })
    const label = names(db)
    const key = (r) => cols.map((col) => String(r[col])).join('|')
    const merged = new Map()
    for (const r of pauta) merged.set(key(r), { ...r, pauta: r })
    for (const r of crm) merged.set(key(r), { ...(merged.get(key(r)) ?? r), crm: r })

    const rows = [...merged.values()].map((r) => {
      const unidentified = (level === 'conjunto' && r.adset_id == null) || (level === 'anuncio' && r.ad_id == null)
      const text = level === 'cuenta' ? accountLabel(r.network, r.account_name)
        : level === 'campana' ? label.get(`c|${r.network}|${r.campaign_id}`) ?? r.campaign_id
        : unidentified ? UNIDENTIFIED[level]
        : level === 'conjunto' ? label.get(`s|${r.network}|${r.adset_id}`) ?? r.adset_id : label.get(`a|${r.network}|${r.ad_id}`) ?? r.ad_id
      const pm = pautaMetrics(r.pauta ?? {})
      return {
        key: key(r), label: text, unidentified, network: r.network, account: r.account_name, campaignId: r.campaign_id ?? null, adsetId: r.adset_id ?? null, adId: r.ad_id ?? null,
        pauta: pm, crm: crmMetrics(r.crm, pm.spend),
      }
    }).filter((r) => r.pauta.spend > 0 || r.crm.leads > 0).sort((a, b) => Number(a.unidentified) - Number(b.unidentified) || b.pauta.spend - a.pauta.spend || b.crm.leads - a.crm.leads)

    return { level, period, base, filters: f, maturityDays: 45, rows, total: totalOf(rows), crumbs: crumbsOf(db, f, label) }
  } finally {
    db.close()
  }
}

const sumKnown = (rows, pick) => (rows.some((r) => pick(r) != null) ? rows.reduce((t, r) => t + (pick(r) ?? 0), 0) : null)

// Suma de las filas: es lo que debe cuadrar con el padre.
export function totalOf(rows) {
  const pm = pautaMetrics({
    spend: sumKnown(rows, (r) => r.pauta.spend), impressions: sumKnown(rows, (r) => r.pauta.impressions), clicks: sumKnown(rows, (r) => r.pauta.clicks),
    leads: sumKnown(rows, (r) => r.pauta.platformLeads), reach: sumKnown(rows, (r) => r.pauta.reach),
  })
  const sum = (k) => rows.reduce((t, r) => t + r.crm[k], 0)
  const methods = Object.fromEntries(METHODS.map((m) => [m, rows.reduce((t, r) => t + (r.crm.tracking?.methods[m] ?? 0), 0)]))
  const crm = crmMetrics({ leads: sum('leads'), contacted: sum('contacted'), qualified: sum('qualified'), applied: sum('applied'), admitted: sum('admitted'), enrolled: sum('enrolled'), mature: rows.reduce((t, r) => t + (r.crm.provisional ? 0 : r.crm.leads), 0), ...Object.fromEntries(METHODS.map((m) => [`m_${m}`, methods[m]])) }, pm.spend)
  return { pauta: pm, crm }
}

function crumbsOf(db, f, label) {
  const crumbs = []
  if (f.red) crumbs.push({ level: 'red', value: f.red, label: NETWORK_NAMES[f.red] })
  if (f.cuenta) crumbs.push({ level: 'cuenta', value: f.cuenta, label: accountLabel(f.red, f.cuenta) })
  if (f.campana) crumbs.push({ level: 'campana', value: f.campana, label: label.get(`c|${f.red}|${f.campana}`) ?? f.campana })
  if (f.conjunto) crumbs.push({ level: 'conjunto', value: f.conjunto, label: f.conjunto === SIN ? UNIDENTIFIED.conjunto : label.get(`s|${f.red}|${f.conjunto}`) ?? f.conjunto })
  if (f.anuncio) crumbs.push({ level: 'anuncio', value: f.anuncio, label: f.anuncio === SIN ? UNIDENTIFIED.anuncio : label.get(`a|${f.red}|${f.anuncio}`) ?? f.anuncio })
  return crumbs
}

// ---- Leads: seudónimo, sin nombre, correo ni teléfono (LOPDP). ----
export const pseudonym = (id) => `L-${String(id).padStart(5, '0')}`
export const parseLeadId = (text) => {
  const m = /^(?:L-)?0*(\d{1,9})$/i.exec(String(text ?? '').trim())
  return m ? Number(m[1]) : null
}

export const STAGES = ['Nuevo', 'Contactado', 'Calificado', 'Postulante', 'Admitido', 'Matriculado', 'Perdido']
function stageOf(r) {
  if (r.estado === 'descartado') return 'Perdido'
  if (r.enrolled) return 'Matriculado'
  if (r.admitted) return 'Admitido'
  if (r.applied) return 'Postulante'
  if (r.qualified) return 'Calificado'
  if (r.contacted) return 'Contactado'
  return 'Nuevo'
}
const stageDate = (r) => r.enrolled_date ?? r.admitted_date ?? r.applied_date ?? r.qualified_date ?? r.contacted_date ?? r.date

function leadRow(r, today) {
  return {
    id: r.id, code: pseudonym(r.id), date: r.date, network: r.network, program: r.carrera, level: r.nivel, center: r.centro, city: r.ciudad,
    stage: stageOf(r), daysInStage: daysBetween(stageDate(r), today), firstContactDays: r.first_contact_days, method: r.match_method, mature: Boolean(r.mature),
    adId: r.ad_id, adsetId: r.adset_id, campaignId: r.cid,
  }
}

// Lista paginada de los leads de un nodo de la jerarquía.
export function leads(query = {}) {
  const period = resolvePeriod(query.periodo ?? 'last_90d', query)
  const f = filtersOf(query)
  const c = crmWhere(f, 'cohorte')
  const where = [c.sql.replace(' WHERE ', '')], params = { since: period.since, until: period.until, ...c.params }
  const etapa = STAGES.includes(query.etapa) ? query.etapa : null
  if (etapa) {
    const cond = { Nuevo: "estado = 'nuevo'", Contactado: "estado = 'contactado' AND qualified = 0", Calificado: "estado = 'contactado' AND qualified = 1", Postulante: 'applied = 1 AND admitted = 0 AND enrolled = 0', Admitido: 'admitted = 1 AND enrolled = 0', Matriculado: 'enrolled = 1', Perdido: "estado = 'descartado'" }[etapa]
    where.push(`(${cond})`)
  }
  if (query.centro) { where.push('centro = :centro'); params.centro = String(query.centro) }
  if (query.madurez === 'madura' || query.madurez === 'provisional') where.push(`mature = ${query.madurez === 'madura' ? 1 : 0}`)
  if (METHODS.includes(query.atribucion)) { where.push('match_method = :atribucion'); params.atribucion = query.atribucion }
  const id = parseLeadId(query.q)
  if (query.q && id != null) { where.push('id = :id'); params.id = id }
  else if (query.q) { where.push('(carrera LIKE :q OR centro LIKE :q OR ciudad LIKE :q)'); params.q = `%${String(query.q).slice(0, 60)}%` }
  const size = Math.min(Math.max(Number(query.limite) || 50, 1), 200)
  const page = Math.max(Number(query.pagina) || 1, 1)
  const db = openDatabase()
  try {
    const sql = `${LEADS} SELECT * FROM L WHERE ${where.join(' AND ')}`
    const total = db.prepare(`${LEADS} SELECT COUNT(*) AS n FROM L WHERE ${where.join(' AND ')}`).get(params).n
    const today = ecuadorToday()
    const rows = db.prepare(`${sql} ORDER BY date DESC, id DESC LIMIT ${size} OFFSET ${(page - 1) * size}`).all(params).map((r) => leadRow(r, today))
    return { period, filters: f, total, page, pageSize: size, rows, crumbs: crumbsOf(db, f, names(db)) }
  } finally {
    db.close()
  }
}

// Ficha del lead. Sin datos personales: solo seudónimo y lo que el CRM sabe de su recorrido.
export function leadDetail(text) {
  const id = parseLeadId(text)
  if (id == null) throw new Error('Identificador de lead inválido.')
  const db = openDatabase()
  try {
    const r = db.prepare(`${LEADS} SELECT * FROM L WHERE id = :id`).get({ id })
      ?? db.prepare('SELECT *, campaign_id AS cid, NULL AS adset_id, NULL AS account_name FROM crm_leads WHERE id = :id').get({ id })
    if (!r) return null
    const label = names(db)
    const today = ecuadorToday()
    const timeline = [['Lead', r.date], ['Contactado', r.contacted_date], ['Calificado', r.qualified_date], ['Postulante', r.applied_date], ['Admitido', r.admitted_date], ['Matriculado', r.enrolled_date]]
      .filter(([, d]) => d).map(([stage, date]) => ({ stage, date }))
    return {
      ...leadRow(r, today),
      origin: {
        network: r.network, account: r.account_name ?? null,
        campaign: r.network ? label.get(`c|${r.network}|${r.cid}`) ?? r.campaign_name : r.campaign_name,
        adset: r.adset_id ? label.get(`s|${r.network}|${r.adset_id}`) ?? r.adset_id : null,
        ad: r.ad_id ? label.get(`a|${r.network}|${r.ad_id}`) ?? r.ad_id : null,
        firstPaidCampaign: r.first_campaign_name,
      },
      zone: r.zona, timeline, advisor: r.advisor ?? null, form: r.form ?? null, lossReason: r.loss_reason ?? null, originalSource: r.original_source ?? null, touches: leadTouches(id),
    }
  } finally {
    db.close()
  }
}

// ---- Desglose ortogonal: una dimensión aplicada al nodo que se está viendo. ----
// edad y plataforma solo existen en Meta; centro, ciudad y programa salen del CRM y sirven para todas las redes.
export const DIMENSIONS = {
  edad: { label: 'Edad y sexo', networks: ['meta'] }, plataforma: { label: 'Plataforma y dispositivo', networks: ['meta'] },
  centro: { label: 'Centro del CRM', networks: AD_NETWORKS }, programa: { label: 'Programa', networks: AD_NETWORKS },
}

export function dimension(name, query = {}) {
  const spec = DIMENSIONS[name]
  if (!spec) throw new Error(`Desglose desconocido: ${name}`)
  const period = resolvePeriod(query.periodo ?? 'last_90d', query)
  const f = filtersOf(query)
  if (f.red && !spec.networks.includes(f.red)) throw new Error(`«${spec.label}» no está disponible para ${NETWORK_NAMES[f.red]}.`)
  if (!f.red && spec.networks.length === 1) throw new Error(`«${spec.label}» solo existe para ${NETWORK_NAMES[spec.networks[0]]}: elige esa red.`)
  const db = openDatabase()
  try {
    const params = { since: period.since, until: period.until }
    if (spec.networks.length === 1) {
      const p = pautaWhere(f)
      const ads = `SELECT DISTINCT ad_id FROM pauta_diaria WHERE network = 'meta'${p.sql}`
      const table = name === 'edad' ? 'meta_audience_breakdown' : 'meta_platform_breakdown'
      const label = name === 'edad' ? "age || ' · ' || CASE gender WHEN 'female' THEN 'mujeres' WHEN 'male' THEN 'hombres' ELSE 'sin dato' END" : "publisher_platform || ' · ' || device_platform"
      const rows = db.prepare(`SELECT ${label} AS label, SUM(impressions) AS impressions, SUM(clicks) AS clicks, SUM(leads) AS leads FROM ${table}
        WHERE date BETWEEN :since AND :until AND ad_id IN (${ads}) GROUP BY label ORDER BY impressions DESC`).all({ ...params, ...p.params })
      return { name, label: spec.label, period, source: 'Meta', rows: rows.map((r) => ({ label: r.label, impressions: r.impressions, clicks: r.clicks, platformLeads: r.leads })) }
    }
    const c = crmWhere(f, 'cohorte')
    const column = name === 'centro' ? 'centro' : 'carrera'
    const rows = db.prepare(`${LEADS} SELECT COALESCE(${column}, 'Sin dato') AS label, COUNT(*) AS leads, SUM(qualified) AS qualified, SUM(applied) AS applied, SUM(enrolled) AS enrolled, SUM(mature) AS mature
      FROM L${c.sql} GROUP BY label ORDER BY leads DESC`).all({ ...params, ...c.params })
    return { name, label: spec.label, period, source: 'CRM', rows: rows.map((r) => ({ label: r.label, leads: r.leads, qualified: r.qualified, applied: r.applied, enrolled: r.enrolled, provisional: r.mature < r.leads })) }
  } finally {
    db.close()
  }
}

// ---- Panel del anuncio: serie diaria, fatiga y, en Meta, la creatividad y los rankings de calidad. ----
export function adDetail(query = {}) {
  const period = resolvePeriod(query.periodo ?? 'last_90d', query)
  const f = filtersOf(query)
  if (!f.red || !f.anuncio || f.anuncio === SIN) throw new Error('Falta la red o el anuncio.')
  const db = openDatabase()
  try {
    const where = { since: period.since, until: period.until, red: f.red, anuncio: f.anuncio }
    const pauta = db.prepare(`SELECT date, SUM(spend) AS spend, SUM(impressions) AS impressions, SUM(clicks) AS clicks, SUM(leads) AS leads, SUM(reach) AS reach
      FROM pauta_diaria WHERE network = :red AND ad_id = :anuncio AND date BETWEEN :since AND :until GROUP BY date ORDER BY date`).all(where)
    const crm = db.prepare(`SELECT date, COUNT(*) AS leads, SUM(qualified) AS qualified, SUM(enrolled) AS enrolled FROM crm_leads
      WHERE network = :red AND ad_id = :anuncio AND date BETWEEN :since AND :until GROUP BY date`).all(where)
    const byDate = new Map(crm.map((r) => [r.date, r]))
    const series = pauta.map((r) => ({
      date: r.date, spend: r.spend, impressions: r.impressions, clicks: r.clicks, platformLeads: num(r.leads), crmLeads: byDate.get(r.date)?.leads ?? 0,
      ctr: div(r.clicks * 100, r.impressions), frequency: r.reach ? r.impressions / r.reach : null,
    }))
    let creative = null, quality = null
    if (f.red === 'meta') {
      creative = db.prepare(`SELECT c.title, c.body, c.call_to_action_type AS cta, c.thumbnail_url AS thumbnail FROM ads a JOIN ad_creatives c ON c.id = json_extract(a.creative, '$.id') WHERE a.id = :anuncio`).get({ anuncio: f.anuncio }) ?? null
      quality = db.prepare(`SELECT quality_ranking, engagement_rate_ranking, conversion_rate_ranking FROM ads_insights WHERE ad_id = :anuncio AND breakdown_set = '' AND quality_ranking IS NOT NULL ORDER BY date_start DESC LIMIT 1`).get({ anuncio: f.anuncio }) ?? null
    }
    const label = names(db)
    return { period, network: f.red, adId: f.anuncio, name: label.get(`a|${f.red}|${f.anuncio}`) ?? f.anuncio, series, creative: creative && { ...creative }, quality: quality && { ...quality } }
  } finally {
    db.close()
  }
}
