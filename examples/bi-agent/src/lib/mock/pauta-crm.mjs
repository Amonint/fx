// Datos de DEMOSTRACIÓN: pauta diaria unificada (todas las redes) y CRM de leads y matrículas.
// Los valores salen de generadores deterministas; solo las fechas se desplazan para terminar "hoy".
import { buildTikTokMock, DEFAULT_END_DATE } from './tiktok-ads.mjs'
import { buildLinkedInDataset } from './linkedin-ads.mjs'
import { buildXWorld, hourMetrics } from './x-ads.mjs'
import { mulberry32 } from './prng.mjs'

const DAY = 86400000
const dayNumber = (iso) => Math.floor(Date.parse(`${iso}T00:00:00Z`) / DAY)
const isoDay = (n) => new Date(n * DAY).toISOString().slice(0, 10)
const r2 = (v) => Math.round(v * 100) / 100
const byId = (list, key) => new Map(list.map((e) => [e[key], e]))

// Filas [date, network, account, campaign, adset, ad, spend, impressions, clicks, leads, objective] de las redes distintas de Meta.
// ponytail: solo cuentas en USD, para no sumar monedas distintas; añadir tipo de cambio si el cliente las tiene.
function otherNetworks(todayNumber) {
  const rows = []

  const tt = buildTikTokMock({ days: 243 })
  const ads = byId(tt.ads, 'ad_id')
  const ttObjective = new Map(tt.campaigns.map((c) => [c.campaign_name, c.objective_type]))
  const ttShift = todayNumber - dayNumber(DEFAULT_END_DATE)
  for (const f of tt.facts) {
    const ad = ads.get(f.ad_id)
    rows.push([isoDay(dayNumber(f.date) + ttShift), 'tiktok', tt.advertiser.name, ad.campaign_name, ad.adgroup_name, ad.ad_name, r2(f.spend_cents / 100), f.impressions, f.clicks, f.conversion, ttObjective.get(ad.campaign_name)])
  }

  const li = buildLinkedInDataset()
  const accounts = byId(li.accounts, 'id')
  const groups = byId(li.campaignGroups, 'id')
  const campaigns = byId(li.campaigns, 'id')
  const creatives = byId(li.creatives, 'id')
  const liShift = todayNumber - Math.max(...li.facts.map((f) => f.day))
  for (const f of li.facts) {
    const account = accounts.get(f.accountId)
    if (account.currency !== 'USD') continue
    rows.push([isoDay(f.day + liShift), 'linkedin', account.name, campaigns.get(f.campaignId).name, groups.get(f.groupId).name, creatives.get(f.creativeId).name, r2(f.m.costInLocalCurrency / 100000), f.m.impressions, f.m.clicks, f.m.oneClickLeads, campaigns.get(f.campaignId).objectiveType])
  }

  const x = buildXWorld()
  const xEnd = dayNumber('2026-11-22')
  for (const { account, currency, campaigns: cs, line_items: lis, promoted_tweets: tweets } of Object.values(x.by)) {
    if (currency !== 'USD' || account.deleted) continue
    const lineItems = byId(lis, 'id')
    const xCampaigns = byId(cs, 'id')
    for (const tweet of tweets) {
      if (tweet.deleted) continue
      const lineItem = lineItems.get(tweet.line_item_id)
      const campaign = xCampaigns.get(lineItem.campaign_id)
      for (let day = xEnd - 89; day <= xEnd; day++) {
        let spend = 0, impressions = 0, clicks = 0
        for (let h = day * 24; h < (day + 1) * 24; h++) {
          const m = hourMetrics(tweet.id, 'ALL_ON_TWITTER', h)
          spend += m.billed_charge_local_micro
          impressions += m.impressions
          clicks += m.clicks
        }
        // X Ads no reporta leads: NULL, no cero.
        rows.push([isoDay(day + todayNumber - xEnd), 'x', account.name, campaign.name, lineItem.name, `tweet ${tweet.tweet_id}`, r2(spend / 1e6), impressions, clicks, null, null])
      }
    }
  }
  return rows
}

// Casos sin cruce a propósito: campañas de pauta sin registros en el CRM y registros del CRM sin pauta.
const NOT_IN_CRM = new Set(['MKT MAD 2026-1 MARCA'])
export const CRM_ONLY_CAMPAIGNS = ['MKT MEL 2026-1 HOMOLOGACIÓN', 'MKT MAD 2025-2 REFERIDOS', 'MKT MEL 2026-1 FERIA LOJA']

const PLACES = [
  [1, 'Ibarra'], [1, 'Esmeraldas'], [2, 'Quito'], [2, 'Tena'], [3, 'Ambato'], [3, 'Riobamba'], [4, 'Portoviejo'],
  [4, 'Santo Domingo'], [5, 'Guayaquil'], [5, 'Babahoyo'], [6, 'Cuenca'], [6, 'Macas'], [7, 'Loja'], [7, 'Machala'],
]
const CARRERAS = ['Administración de Empresas', 'Derecho', 'Psicología', 'Contabilidad y Auditoría', 'Tecnologías de la Información', 'Educación Básica']
const POSGRADOS = ['Maestría en Educación', 'Maestría en Gestión Empresarial', 'Maestría en Derecho']
const ESTADOS = [['nuevo', 0.25], ['contactado', 0.3], ['inscrito', 0.15], ['matriculado', 0.12], ['descartado', 0.18]]

function crmRows(adLeads, todayNumber) {
  const rand = mulberry32(2026)
  const pick = (list) => list[Math.floor(rand() * list.length)]
  const state = () => { let r = rand(); return ESTADOS.find(([, w]) => (r -= w) < 0)?.[0] ?? 'descartado' }
  const rows = []
  const add = (date, campaign) => {
    const [zona, ciudad] = pick(PLACES)
    const estado = state()
    const enrolled = estado === 'matriculado' ? isoDay(Math.min(todayNumber, dayNumber(date) + Math.floor(rand() * 21))) : null
    rows.push([date, campaign, zona, ciudad, `Centro ${ciudad}`, pick(/POSGRADOS|MAESTRIAS/.test(campaign) ? POSGRADOS : CARRERAS), estado, enrolled])
  }
  for (const { date, campaign_name: campaign, leads } of adLeads) {
    if (NOT_IN_CRM.has(campaign)) continue
    // No todo lead de la plataforma llega al CRM.
    const count = Math.floor(leads * 0.85 + rand())
    for (let i = 0; i < count; i++) add(date, campaign)
  }
  for (const campaign of CRM_ONLY_CAMPAIGNS) {
    for (let i = 0; i < 60; i++) add(isoDay(todayNumber - Math.floor(rand() * 90)), campaign)
  }
  return rows
}

const PAUTA_COLUMNS = [
  ['date', 'date', 'dimension', 'Calendar day.', 'fecha,día'],
  ['network', 'text', 'dimension', 'Ad network: meta, tiktok, linkedin or x.', 'red,plataforma'],
  ['account_name', 'text', 'dimension', 'Ad account.', 'cuenta'],
  ['campaign_name', 'text', 'dimension', 'Campaign name, same nomenclature as crm_leads.campaign_name.', 'campaña'],
  ['adset_name', 'text', 'dimension', 'Ad set, ad group or line item.', 'conjunto'],
  ['ad_name', 'text', 'dimension', 'Ad.', 'anuncio'],
  ['spend', 'currency', 'measure', 'Spend in USD.', 'inversión,gasto'],
  ['impressions', 'number', 'measure', 'Impressions.', 'impresiones'],
  ['clicks', 'number', 'measure', 'Clicks.', 'clics'],
  ['leads', 'number', 'measure', 'Leads reported by the platform (TikTok: conversion). NULL when the network does not report leads (X).', 'leads,prospectos'],
  ['objective', 'text', 'dimension', 'Campaign objective (TikTok, LinkedIn); NULL for Meta and X.', 'objetivo'],
]
const CRM_COLUMNS = [
  ['id', 'number', 'dimension', 'CRM lead id.', ''],
  ['date', 'date', 'dimension', 'Day the lead entered the CRM.', 'fecha,día'],
  ['campaign_name', 'text', 'dimension', 'Campaign name recorded in the CRM, joins to pauta_diaria.campaign_name. Some do not match any ad campaign.', 'campaña'],
  ['zona', 'number', 'dimension', 'Zone 1 to 7.', 'zona'],
  ['ciudad', 'text', 'dimension', 'City.', 'ciudad'],
  ['centro', 'text', 'dimension', 'Support center.', 'centro'],
  ['carrera', 'text', 'dimension', 'Degree program.', 'carrera,programa'],
  ['estado', 'text', 'dimension', 'nuevo, contactado, inscrito, matriculado or descartado.', 'estado,etapa,matrícula,matriculados'],
  ['enrolled_date', 'date', 'dimension', 'Enrollment day; NULL unless estado = matriculado.', 'fecha de matrícula'],
]

// La vista la crea openDatabase (database.mjs); aquí solo se documenta.
const PAUTA_CRM_COLUMNS = [
  ['date', 'date', 'dimension', 'Day of the spend and of the CRM lead entry.', 'fecha,día'],
  ['campaign_name', 'text', 'dimension', 'Campaign name.', 'campaña'],
  ['networks', 'text', 'dimension', 'Ad networks of the campaign, comma separated (the CRM has no network); NULL for CRM-only campaigns.', 'red,redes'],
  ['spend', 'currency', 'measure', 'Spend in USD; NULL for CRM-only campaigns.', 'inversión,gasto,pauta'],
  ['impressions', 'number', 'measure', 'Impressions.', 'impresiones'],
  ['clicks', 'number', 'measure', 'Clicks.', 'clics'],
  ['platform_leads', 'number', 'measure', 'Leads reported by the ad network. NULL when it does not report leads (X).', 'leads de la red'],
  ['leads_crm', 'number', 'measure', 'Leads in the CRM; NULL if none that day.', 'leads,prospectos'],
  ['contacted', 'number', 'measure', 'CRM leads that were at least contacted.', 'contactados'],
  ['registered', 'number', 'measure', 'CRM leads that were at least registered.', 'inscritos'],
  ['enrollments', 'number', 'measure', 'Enrolled CRM leads, by lead entry date.', 'matrículas,matriculados,costo por matrícula'],
]

export function loadPautaCrm(db, todayIso) {
  const todayNumber = dayNumber(todayIso)
  db.exec(`
    CREATE TABLE pauta_redes (date TEXT NOT NULL, network TEXT NOT NULL, account_name TEXT NOT NULL, campaign_name TEXT NOT NULL, adset_name TEXT NOT NULL, ad_name TEXT NOT NULL, spend REAL NOT NULL, impressions INTEGER NOT NULL, clicks INTEGER NOT NULL, leads INTEGER, objective TEXT);
    CREATE VIEW pauta_diaria AS
      SELECT date, 'meta' AS network, account_id AS account_name, campaign_name, adset_name, ad_name, spend, impressions, clicks, leads, NULL AS objective FROM meta_ad_insights
      UNION ALL SELECT * FROM pauta_redes;
    CREATE TABLE crm_leads (id INTEGER PRIMARY KEY, date TEXT NOT NULL, campaign_name TEXT NOT NULL, zona INTEGER NOT NULL, ciudad TEXT NOT NULL, centro TEXT NOT NULL, carrera TEXT NOT NULL, estado TEXT NOT NULL, enrolled_date TEXT);
  `)
  db.exec('BEGIN')
  const insertAd = db.prepare('INSERT INTO pauta_redes VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
  for (const row of otherNetworks(todayNumber)) insertAd.run(...row)
  const adLeads = db.prepare('SELECT date, campaign_name, SUM(leads) AS leads FROM pauta_diaria GROUP BY date, campaign_name HAVING SUM(leads) > 0 ORDER BY date, campaign_name').all()
  const insertLead = db.prepare('INSERT INTO crm_leads (date, campaign_name, zona, ciudad, centro, carrera, estado, enrolled_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
  for (const row of crmRows(adLeads, todayNumber)) insertLead.run(...row)
  db.exec('CREATE INDEX ix_crm_leads ON crm_leads (date, campaign_name)')
  db.exec('COMMIT')

  const table = db.prepare('INSERT INTO __bi_tables (name, description, domain) VALUES (?, ?, ?)')
  table.run('pauta_diaria', 'Unified daily ad performance across all networks (pauta de todas las redes): one row per day and ad. Demo data. Use it for any question across networks.', 'pauta')
  table.run('crm_leads', 'CRM de demostración: one row per lead (leads y matrículas) with campaign, zone, city, center, degree program and status.', 'crm')
  table.run('pauta_crm', 'Pauta (inversión, gasto) cruzada con el CRM (leads y matrículas), ya agregada: una fila por día y campaña. Úsala para cualquier pregunta que combine gasto con leads del CRM o matrículas. Nunca la unas con otra tabla.', 'crm')
  const column = db.prepare('INSERT INTO __bi_columns (table_name, column_name, description, business_type, role, synonyms) VALUES (?, ?, ?, ?, ?, ?)')
  for (const [name, columns] of [['pauta_diaria', PAUTA_COLUMNS], ['crm_leads', CRM_COLUMNS], ['pauta_crm', PAUTA_CRM_COLUMNS]]) {
    for (const [key, type, role, description, synonyms] of columns) column.run(name, key, description, type, role, synonyms)
  }
}
