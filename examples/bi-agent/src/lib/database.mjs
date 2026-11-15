import { existsSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'

const maxRows = 500
const previewRows = 100
const mutation = /\b(insert|update|delete|drop|alter|create|attach|detach|pragma|vacuum|reindex|replace|truncate)\b/i

const zones = { Quito: 'Sierra', Riobamba: 'Sierra', Cayambe: 'Sierra', Guayaquil: 'Costa' }
const cities = Object.keys(zones)
const programs = ['Derecho', 'Marketing Digital', 'Administración', 'Enfermería', 'Ingeniería de Software', 'Psicología']
const channels = [
  { name: 'Meta Ads', code: 'META' },
  { name: 'TikTok Ads', code: omitTikTok() },
  { name: 'LinkedIn Ads', code: 'LKDN' },
  { name: 'Google Ads', code: 'GADS' },
]
function omitTikTok() { return 'TKTK' }

const cityCode = { Quito: 'UIO', Guayaquil: 'GYE', Riobamba: 'RBA', Cayambe: 'CAY' }
const programCode = { Derecho: 'DER', 'Marketing Digital': 'MKD', Administración: 'ADM', Enfermería: 'ENF', 'Ingeniería de Software': 'ISW', Psicología: 'PSI' }

// ponytail: deterministic PRNG so the simulated dataset is stable across restarts/tests.
function mulberry32(seed) {
  let a = seed
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const genders = ['male', 'female']
const ageRanges = ['18-24', '25-34', '35-44', '45-54']
const daySpanJanToAug2026 = Math.round((new Date(2026, 7, 31) - new Date(2026, 0, 1)) / 86400000) + 1

function buildSeed() {
  const rand = mulberry32(42)
  const rows = []
  const combos = []
  for (const city of cities) {
    for (const program of programs.slice(0, 2 + Math.floor(rand() * 2))) {
      for (const channel of channels.slice(0, 2 + Math.floor(rand() * 2))) combos.push({ city, program, channel })
    }
  }
  const activeCombos = combos.slice(0, 16)
  const period = '2026H1'
  let id = 0
  for (const { city, program, channel } of activeCombos) {
    const zone = zones[city]
    const campaignId = `CMP${1000 + id}`
    const campaignName = `MKT_${channel.code}_${period}_${programCode[program]}_${zone.slice(0, 3).toUpperCase()}_${cityCode[city]}`
    const adsetCount = 3 + Math.floor(rand() * 2)
    const adsets = Array.from({ length: adsetCount }, (_, index) => `AdSet_${index + 1}_${program.split(' ')[0]}`)
    const targetCpl = 8 + rand() * 6
    const ads = adsets.flatMap((adset, adsetIndex) => {
      const adCount = 2
      return Array.from({ length: adCount }, (_, adIndex) => ({
        adset,
        name: `Creative_${adsetIndex + 1}_${adIndex + 1}_${program.split(' ')[0]}`,
        // ponytail: a couple of ads per combo are deliberately inefficient to seed the "pause" alerts.
        inefficient: adIndex === adCount - 1 && adsetIndex === 0,
      }))
    })
    for (let day = 0; day < daySpanJanToAug2026; day++) {
      const date = new Date(2026, 0, 1 + day).toISOString().slice(0, 10)
      for (const ad of ads) {
        const impressions = Math.round(800 + rand() * 4000)
        const reach = Math.round(impressions * (0.55 + rand() * 0.2))
        const ctr = 0.01 + rand() * 0.02
        const clicks = Math.round(impressions * ctr)
        const leadRate = ad.inefficient ? 0.015 + rand() * 0.01 : 0.05 + rand() * 0.05
        const leads = Math.max(0, Math.round(clicks * leadRate))
        const conversions = Math.round(leads * (0.15 + rand() * 0.15))
        const spendPerClick = 0.4 + rand() * 0.5
        const spend = Number((clicks * spendPerClick * (ad.inefficient ? 1.6 : 1)).toFixed(2))
        rows.push([date, zone, city, program, channel.name, campaignName, campaignId, ad.adset, ad.name, spend, impressions, reach, clicks, leads, conversions, Number(targetCpl.toFixed(2))])
      }
    }
    id++
  }
  return rows
}

function buildAudienceBreakdown(campaignRows) {
  const rand = mulberry32(99)
  const byCampaignDate = new Map()
  for (const row of campaignRows) {
    const [date, , , , , , campaignId, , , , impressions, , clicks, leads] = row
    const key = `${date}|${campaignId}`
    const entry = byCampaignDate.get(key) || { date, campaignId, impressions: 0, clicks: 0, leads: 0 }
    entry.impressions += impressions
    entry.clicks += clicks
    entry.leads += leads
    byCampaignDate.set(key, entry)
  }
  const rows = []
  for (const { date, campaignId, impressions, clicks, leads } of byCampaignDate.values()) {
    const genderShare = { male: 0.4 + rand() * 0.2 }
    genderShare.female = 1 - genderShare.male
    for (const gender of genders) {
      const ageWeights = ageRanges.map(() => rand())
      const ageTotal = ageWeights.reduce((sum, weight) => sum + weight, 0)
      ageRanges.forEach((ageRange, index) => {
        const share = genderShare[gender] * (ageWeights[index] / ageTotal)
        rows.push([
          date, campaignId, gender, ageRange,
          Math.round(impressions * share), Math.round(clicks * share), Math.max(0, Math.round(leads * share)),
        ])
      })
    }
  }
  return rows
}

const interests = ['Educación online', 'Becas y financiamiento', 'Desarrollo profesional', 'Tecnología', 'Emprendimiento', 'Idiomas']

// ponytail: deterministic mock targeting data, same seeded-PRNG pattern as buildAudienceBreakdown — no real Meta targeting API in this demo.
function buildInterestTargeting() {
  const rand = mulberry32(7)
  const rows = []
  for (const program of programs) {
    const picks = [...interests].sort(() => rand() - 0.5).slice(0, 3 + Math.floor(rand() * 2))
    const weights = picks.map(() => rand())
    const total = weights.reduce((sum, weight) => sum + weight, 0)
    picks.forEach((interest, index) => rows.push([program, interest, Number((weights[index] / total).toFixed(3))]))
  }
  return rows
}

function createDemoDatabase() {
  const db = new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE campaigns (
      id INTEGER PRIMARY KEY,
      date TEXT NOT NULL,
      zone_name TEXT NOT NULL,
      city_name TEXT NOT NULL,
      program_name TEXT NOT NULL,
      channel TEXT NOT NULL,
      campaign_name TEXT NOT NULL,
      campaign_id TEXT NOT NULL,
      adset_name TEXT NOT NULL,
      ad_name TEXT NOT NULL,
      spend REAL NOT NULL,
      impressions INTEGER NOT NULL,
      reach INTEGER NOT NULL,
      clicks INTEGER NOT NULL,
      leads INTEGER NOT NULL,
      conversions INTEGER NOT NULL,
      target_cpl REAL NOT NULL
    );
    CREATE TABLE audience_breakdown (
      id INTEGER PRIMARY KEY,
      date TEXT NOT NULL,
      campaign_id TEXT NOT NULL,
      gender TEXT NOT NULL,
      age_range TEXT NOT NULL,
      impressions INTEGER NOT NULL,
      clicks INTEGER NOT NULL,
      leads INTEGER NOT NULL
    );
    CREATE TABLE __bi_tables (name TEXT PRIMARY KEY, description TEXT NOT NULL, domain TEXT NOT NULL);
    CREATE TABLE __bi_columns (table_name TEXT NOT NULL, column_name TEXT NOT NULL, description TEXT NOT NULL, business_type TEXT NOT NULL, role TEXT NOT NULL, synonyms TEXT NOT NULL DEFAULT '', PRIMARY KEY (table_name, column_name));
    CREATE TABLE __bi_relationships (from_table TEXT NOT NULL, from_column TEXT NOT NULL, to_table TEXT NOT NULL, to_column TEXT NOT NULL, description TEXT NOT NULL);
    CREATE TABLE __bi_metrics (name TEXT PRIMARY KEY, description TEXT NOT NULL, expression_sql TEXT NOT NULL, format TEXT NOT NULL);
    CREATE TABLE __bi_verified_queries (question TEXT NOT NULL, sql TEXT NOT NULL, title TEXT NOT NULL, chart TEXT NOT NULL);
    CREATE TABLE interest_targeting (id INTEGER PRIMARY KEY, program_name TEXT NOT NULL, interest TEXT NOT NULL, share REAL NOT NULL);
  `)
  const insert = db.prepare('INSERT INTO campaigns (date, zone_name, city_name, program_name, channel, campaign_name, campaign_id, adset_name, ad_name, spend, impressions, reach, clicks, leads, conversions, target_cpl) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
  const campaignRows = buildSeed()
  for (const row of campaignRows) insert.run(...row)

  const insertAudience = db.prepare('INSERT INTO audience_breakdown (date, campaign_id, gender, age_range, impressions, clicks, leads) VALUES (?, ?, ?, ?, ?, ?, ?)')
  for (const row of buildAudienceBreakdown(campaignRows)) insertAudience.run(...row)

  const insertInterest = db.prepare('INSERT INTO interest_targeting (program_name, interest, share) VALUES (?, ?, ?)')
  for (const row of buildInterestTargeting()) insertInterest.run(...row)

  db.prepare('INSERT INTO __bi_tables (name, description, domain) VALUES (?, ?, ?)').run('campaigns', 'Daily paid-marketing performance by campaign, ad set, and creative, joined with CRM enrollment outcomes.', 'marketing')
  db.prepare('INSERT INTO __bi_tables (name, description, domain) VALUES (?, ?, ?)').run('audience_breakdown', 'Daily gender and age segmentation of a campaign audience.', 'marketing')

  const column = db.prepare('INSERT INTO __bi_columns (table_name, column_name, description, business_type, role, synonyms) VALUES (?, ?, ?, ?, ?, ?)')
  column.run('campaigns', 'date', 'Calendar day of the spend/performance record.', 'date', 'dimension', 'fecha,day,periodo')
  column.run('campaigns', 'zone_name', 'Geographic zone (Sierra, Costa).', 'text', 'dimension', 'zona,region,zone')
  column.run('campaigns', 'city_name', 'City or campus (Quito, Guayaquil, Riobamba, Cayambe).', 'text', 'dimension', 'ciudad,sede,campus,centro,city')
  column.run('campaigns', 'program_name', 'Academic program or career being promoted.', 'text', 'dimension', 'programa,carrera,program,línea de negocio')
  column.run('campaigns', 'channel', 'Advertising platform (Meta Ads, TikTok Ads, LinkedIn Ads, Google Ads).', 'text', 'dimension', 'canal,plataforma,channel,platform')
  column.run('campaigns', 'campaign_name', 'Corporate-naming-convention campaign identifier (MKT_CANAL_PERIODO_PROGRAMA_ZONA_CIUDAD).', 'text', 'dimension', 'campaña,campaign')
  column.run('campaigns', 'campaign_id', 'Campaign unique id.', 'text', 'dimension', 'id de campaña')
  column.run('campaigns', 'adset_name', 'Ad set / conjunto de anuncios within the campaign.', 'text', 'dimension', 'conjunto de anuncios,adset')
  column.run('campaigns', 'ad_name', 'Ad creative / arte publicitario name.', 'text', 'dimension', 'arte,creativo,anuncio,ad,creative')
  column.run('campaigns', 'spend', 'Advertising spend in USD.', 'currency', 'measure', 'gasto,inversión,spend,costo')
  column.run('campaigns', 'impressions', 'Number of ad impressions.', 'number', 'measure', 'impresiones')
  column.run('campaigns', 'reach', 'Number of unique accounts reached.', 'number', 'measure', 'alcance,reach,cuentas únicas')
  column.run('campaigns', 'clicks', 'Number of ad clicks.', 'number', 'measure', 'clics')
  column.run('campaigns', 'leads', 'Number of leads generated.', 'number', 'measure', 'leads,prospectos')
  column.run('campaigns', 'conversions', 'Enrollments/sales attributed in the CRM/DW.', 'number', 'measure', 'matrículas,conversiones,ventas,enrollments')
  column.run('campaigns', 'target_cpl', 'Target cost-per-lead goal for this campaign.', 'currency', 'measure', 'meta de cpl,cpl objetivo,target cpl')

  column.run('audience_breakdown', 'date', 'Calendar day of the breakdown record.', 'date', 'dimension', 'fecha,day')
  column.run('audience_breakdown', 'campaign_id', 'Campaign unique id, joins to campaigns.campaign_id.', 'text', 'dimension', 'id de campaña')
  column.run('audience_breakdown', 'gender', 'Audience gender, Meta Ads Insights breakdown values (male, female).', 'text', 'dimension', 'género,sexo,gender,hombre,mujer')
  column.run('audience_breakdown', 'age_range', 'Audience age bracket (18-24, 25-34, 35-44, 45-54).', 'text', 'dimension', 'edad,rango de edad,age')
  column.run('audience_breakdown', 'impressions', 'Impressions for this gender/age segment.', 'number', 'measure', 'impresiones')
  column.run('audience_breakdown', 'clicks', 'Clicks for this gender/age segment.', 'number', 'measure', 'clics')
  column.run('audience_breakdown', 'leads', 'Leads for this gender/age segment.', 'number', 'measure', 'leads,prospectos')

  db.prepare('INSERT INTO __bi_relationships (from_table, from_column, to_table, to_column, description) VALUES (?, ?, ?, ?, ?)').run('audience_breakdown', 'campaign_id', 'campaigns', 'campaign_id', "Each audience_breakdown row enriches a campaign/date with a gender and age slice. campaigns has many rows per campaign_id (one per ad set/creative/day), so joining audience_breakdown to campaigns to resolve a dimension like channel MUST first collapse campaigns with 'SELECT DISTINCT campaign_id, channel FROM campaigns' (or similar), otherwise the join fans out and inflates every sum.")

  db.prepare('INSERT INTO __bi_metrics (name, description, expression_sql, format) VALUES (?, ?, ?, ?)').run('total_spend', 'Total advertising spend.', 'SUM(spend)', 'currency')
  db.prepare('INSERT INTO __bi_metrics (name, description, expression_sql, format) VALUES (?, ?, ?, ?)').run('total_leads', 'Total leads generated.', 'SUM(leads)', 'number')
  db.prepare('INSERT INTO __bi_metrics (name, description, expression_sql, format) VALUES (?, ?, ?, ?)').run('cpl', 'Cost per lead: spend divided by leads. Always use this exact expression.', 'SUM(spend)/NULLIF(SUM(leads),0)', 'currency')
  db.prepare('INSERT INTO __bi_metrics (name, description, expression_sql, format) VALUES (?, ?, ?, ?)').run('total_conversions', 'Total enrollments/conversions attributed in the CRM.', 'SUM(conversions)', 'number')

  db.prepare('INSERT INTO __bi_verified_queries (question, sql, title, chart) VALUES (?, ?, ?, ?)').run(
    'cpl by channel',
    'SELECT channel, SUM(spend)/NULLIF(SUM(leads),0) AS cpl FROM campaigns GROUP BY channel ORDER BY cpl DESC',
    'CPL by Channel',
    'bar',
  )
  db.prepare('INSERT INTO __bi_verified_queries (question, sql, title, chart) VALUES (?, ?, ?, ?)').run(
    'impressions by gender and month on meta',
    "SELECT strftime('%Y-%m', ab.date) AS month, ab.gender, SUM(ab.impressions) AS impressions FROM audience_breakdown ab JOIN (SELECT DISTINCT campaign_id, channel FROM campaigns) c ON c.campaign_id = ab.campaign_id WHERE c.channel = 'Meta Ads' GROUP BY month, ab.gender ORDER BY month",
    'Impresiones mensuales por género (Meta Ads)',
    'line',
  )
  return db
}

export function openDatabase() {
  const path = process.env.BI_SQLITE_PATH
  if (path && existsSync(path)) return new DatabaseSync(path, { readOnly: true })
  return createDemoDatabase()
}

export function validateSql(sql) {
  if (typeof sql !== 'string' || !sql.trim()) throw new Error('SQL is required.')
  if (sql.includes('/*') || sql.includes('--')) throw new Error('SQL comments are not allowed.')
  const normalized = sql.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ').trim()
  if (!/^(select|with)\b/i.test(normalized)) throw new Error('Only SELECT queries are allowed.')
  if (normalized.includes(';')) throw new Error('Multiple SQL statements are not allowed.')
  if (mutation.test(normalized)) throw new Error('The query contains a write or administrative SQL operation.')
  return normalized
}

export function getSchema() {
  const db = openDatabase()
  try {
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '__bi_%' AND name != 'interest_targeting' ORDER BY name").all()
    return tables.map(({ name }) => ({
      name,
      columns: db.prepare(`PRAGMA table_info("${name.replaceAll('"', '""')}")`).all().map((column) => ({ name: column.name, type: column.type, nullable: !column.notnull })),
    }))
  } finally {
    db.close()
  }
}

function likeTerms(query) {
  return String(query || '').toLowerCase().split(/\s+/).map((term) => term.replace(/[^a-z0-9_áéíóúñ-]/gi, '')).filter(Boolean)
}

export function searchBiCatalog(query, limit = 10) {
  const terms = likeTerms(query)
  if (!terms.length) return { tables: [], relationships: [], metrics: [], verifiedQueries: [] }
  const db = openDatabase()
  try {
    const tableMatches = terms.map(() => `(lower(t.name || ' ' || t.description || ' ' || t.domain) LIKE ? OR lower(c.column_name || ' ' || c.description || ' ' || c.synonyms) LIKE ?)`).join(' OR ')
    const tableParams = terms.flatMap((term) => [`%${term}%`, `%${term}%`])
    const matches = db.prepare(`SELECT DISTINCT t.name FROM __bi_tables t LEFT JOIN __bi_columns c ON c.table_name = t.name WHERE ${tableMatches} LIMIT ?`).all(...tableParams, limit).map(({ name }) => name)
    if (!matches.length) return { tables: [], relationships: [], metrics: [], verifiedQueries: [] }
    const placeholders = matches.map(() => '?').join(', ')
    const tables = db.prepare(`SELECT t.name, t.description, t.domain, json_group_array(json_object('name', c.column_name, 'description', c.description, 'type', c.business_type, 'role', c.role, 'synonyms', c.synonyms)) AS columns FROM __bi_tables t LEFT JOIN __bi_columns c ON c.table_name = t.name WHERE t.name IN (${placeholders}) GROUP BY t.name ORDER BY t.name`).all(...matches).map((table) => ({ ...table, columns: JSON.parse(table.columns).filter((column) => column.name !== null) }))
    const relationships = db.prepare(`SELECT from_table, from_column, to_table, to_column, description FROM __bi_relationships WHERE from_table IN (${placeholders}) OR to_table IN (${placeholders})`).all(...matches, ...matches)
    const metricMatches = terms.map(() => `(lower(name || ' ' || description || ' ' || expression_sql) LIKE ?)`).join(' OR ')
    const metrics = db.prepare(`SELECT name, description, expression_sql, format FROM __bi_metrics WHERE ${metricMatches} LIMIT ?`).all(...terms.map((term) => `%${term}%`), limit)
    const verifiedQueries = db.prepare(`SELECT question, sql, title, chart FROM __bi_verified_queries WHERE ${terms.map(() => 'lower(question || \' \' || sql) LIKE ?').join(' OR ')} LIMIT ?`).all(...terms.map((term) => `%${term}%`), limit)
    return { tables, relationships, metrics, verifiedQueries }
  } finally {
    db.close()
  }
}

export function getMetricDefinitions(names = []) {
  if (!Array.isArray(names) || !names.length) return []
  const db = openDatabase()
  try {
    const placeholders = names.map(() => '?').join(', ')
    return db.prepare(`SELECT name, description, expression_sql, format FROM __bi_metrics WHERE name IN (${placeholders})`).all(...names)
  } finally {
    db.close()
  }
}

function documentedTables() {
  const db = openDatabase()
  try {
    return new Set(db.prepare('SELECT name FROM __bi_tables').all().map(({ name }) => name))
  } finally {
    db.close()
  }
}

function validateCatalogTables(sql) {
  const references = [...sql.matchAll(/\b(?:from|join)\s+["`]?([a-zA-Z_][\w]*)["`]?/gi)].map((match) => match[1])
  const ctes = [...sql.matchAll(/(?:\bwith|,)\s*([a-zA-Z_][\w]*)\s+as\s*\(/gi)].map((match) => match[1])
  const known = documentedTables()
  for (const table of references) {
    if (!known.has(table) && !ctes.includes(table)) throw new Error(`The table "${table}" is not documented in the BI catalog.`)
  }
}

export function queryDatabase(sql) {
  const normalized = validateSql(sql)
  validateCatalogTables(normalized)
  const db = openDatabase()
  try {
    const rowCount = db.prepare(`SELECT COUNT(*) AS count FROM (${normalized})`).get().count
    const rows = db.prepare(`SELECT * FROM (${normalized}) LIMIT ?`).all(Math.min(maxRows, previewRows + 1))
    const safeRows = rows.slice(0, previewRows).map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, typeof value === 'bigint' ? Number(value) : value])))
    const columns = safeRows.length ? Object.keys(safeRows[0]).map((name) => ({ name, type: typeof safeRows[0][name] })) : []
    return { rows: safeRows, previewRows: safeRows, rowCount: Number(rowCount), truncated: Number(rowCount) > previewRows, columns }
  } finally {
    db.close()
  }
}

const filterColumns = { zone: 'zone_name', city: 'city_name', program: 'program_name', channel: 'channel' }

function buildWhere(filters = {}) {
  const clauses = []
  const params = []
  for (const [key, column] of Object.entries(filterColumns)) {
    const value = filters?.[key]
    if (value) { clauses.push(`${column} = ?`); params.push(value) }
  }
  return { where: clauses.length ? `WHERE ${clauses.join(' AND ')}` : '', params }
}

export function getFilterOptions() {
  const db = openDatabase()
  try {
    const pick = (column) => db.prepare(`SELECT DISTINCT ${column} AS value FROM campaigns ORDER BY ${column}`).all().map((row) => row.value)
    return { zones: pick('zone_name'), cities: pick('city_name'), programs: pick('program_name'), channels: pick('channel') }
  } finally {
    db.close()
  }
}

export function getDashboardData(filters = {}) {
  const db = openDatabase()
  try {
    const { where, params } = buildWhere(filters)
    const kpis = db.prepare(`
      SELECT SUM(spend) AS totalSpend, SUM(leads) AS totalLeads, SUM(spend)/NULLIF(SUM(leads),0) AS cpl,
             AVG(target_cpl) AS targetCpl, SUM(conversions) AS conversions
      FROM campaigns ${where}
    `).get(...params)
    const timeseries = db.prepare(`
      SELECT date, channel, SUM(spend) AS spend, SUM(conversions) AS conversions
      FROM campaigns ${where} GROUP BY date, channel ORDER BY date
    `).all(...params)
    const adTable = db.prepare(`
      SELECT ad_name AS adName, adset_name AS adsetName, channel, SUM(spend) AS spend, SUM(leads) AS leads,
             SUM(spend)/NULLIF(SUM(leads),0) AS cpl, AVG(target_cpl) AS targetCpl
      FROM campaigns ${where} GROUP BY ad_name, adset_name, channel ORDER BY cpl DESC
    `).all(...params)
    return {
      kpis: {
        totalSpend: kpis.totalSpend || 0,
        totalLeads: kpis.totalLeads || 0,
        cpl: kpis.cpl || 0,
        targetCpl: kpis.targetCpl || 0,
        conversions: kpis.conversions || 0,
      },
      timeseries,
      adTable: adTable.map((row) => ({ ...row, alert: row.cpl > row.targetCpl * 1.3 })),
    }
  } finally {
    db.close()
  }
}

export function getCreativeRanking(filters = {}) {
  const db = openDatabase()
  try {
    const { where, params } = buildWhere(filters)
    const rows = db.prepare(`
      SELECT ad_name AS adName, adset_name AS adsetName, channel,
             SUM(spend) AS spend, SUM(impressions) AS impressions, SUM(clicks) AS clicks, SUM(leads) AS leads,
             SUM(spend)/NULLIF(SUM(leads),0) AS cpl, AVG(target_cpl) AS targetCpl
      FROM campaigns ${where} GROUP BY ad_name, adset_name, channel ORDER BY spend DESC
    `).all(...params)
    return rows.map((row) => ({ ...row, alert: row.cpl > row.targetCpl * 1.3 }))
  } finally {
    db.close()
  }
}

export function getAudienceBreakdown(filters = {}) {
  const db = openDatabase()
  try {
    const { where, params } = buildWhere(filters)
    return db.prepare(`
      SELECT ab.gender AS gender, ab.age_range AS ageRange,
             SUM(ab.impressions) AS impressions, SUM(ab.clicks) AS clicks, SUM(ab.leads) AS leads
      FROM audience_breakdown ab
      JOIN (SELECT DISTINCT campaign_id, channel, zone_name, city_name, program_name FROM campaigns) c
        ON c.campaign_id = ab.campaign_id
      ${where.replace(/\b(zone_name|city_name|program_name|channel)\b/g, 'c.$1')}
      GROUP BY ab.gender, ab.age_range ORDER BY ab.gender, ab.age_range
    `).all(...params)
  } finally {
    db.close()
  }
}

export function getFunnelData(filters = {}) {
  const db = openDatabase()
  try {
    const { where, params } = buildWhere(filters)
    return db.prepare(`
      SELECT program_name AS programName, channel,
             SUM(leads) AS leads, SUM(conversions) AS conversions,
             SUM(spend)/NULLIF(SUM(conversions),0) AS costPerConversion
      FROM campaigns ${where} GROUP BY program_name, channel ORDER BY leads DESC
    `).all(...params)
  } finally {
    db.close()
  }
}

export function getAdvancedData(filters = {}) {
  const db = openDatabase()
  try {
    const { where, params } = buildWhere(filters)
    const bounds = db.prepare(`SELECT MIN(date) AS minDate, MAX(date) AS maxDate FROM campaigns ${where}`).get(...params)
    const midpoint = bounds.minDate && bounds.maxDate
      ? new Date((new Date(bounds.minDate).getTime() + new Date(bounds.maxDate).getTime()) / 2).toISOString().slice(0, 10)
      : null
    const periodClause = where ? `${where} AND date < ?` : 'WHERE date < ?'
    const periodClause2 = where ? `${where} AND date >= ?` : 'WHERE date >= ?'
    const previous = midpoint ? db.prepare(`
      SELECT SUM(spend) AS spend, SUM(leads) AS leads, SUM(spend)/NULLIF(SUM(leads),0) AS cpl, SUM(conversions) AS conversions
      FROM campaigns ${periodClause}
    `).get(...params, midpoint) : null
    const current = midpoint ? db.prepare(`
      SELECT SUM(spend) AS spend, SUM(leads) AS leads, SUM(spend)/NULLIF(SUM(leads),0) AS cpl, SUM(conversions) AS conversions
      FROM campaigns ${periodClause2}
    `).get(...params, midpoint) : null
    const programFilter = filters.program ? 'WHERE program_name = ?' : ''
    const interestRows = db.prepare(`
      SELECT program_name AS programName, interest, share FROM interest_targeting ${programFilter} ORDER BY program_name, share DESC
    `).all(...(filters.program ? [filters.program] : []))
    return {
      periodComparison: { midpoint, previous: previous || null, current: current || null },
      targeting: interestRows,
    }
  } finally {
    db.close()
  }
}
