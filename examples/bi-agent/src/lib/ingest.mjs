// Ingesta: filas en forma de la fuente -> tablas del modelo. Deduplica personas y atribuye cada una a un
// anuncio. Los datos personales (nombre, correo, teléfono) solo se usan para deduplicar: no se guardan.
import { appStore } from './appStore.mjs'
import { NORMALIZE } from './connectors.mjs'
import { addDays, daysBetween } from './today.mjs'
import {
  ATTRIBUTION_WINDOW_DAYS, CAMPAIGN_MAP, CENTERS, CONTACTED_STATUS, INVALID_EMAIL, MATURITY_DAYS, PIPELINE, PROGRAMS,
  CRM_CAMPAIGNS, GOAL_DIMENSIONS, QUALIFIED_LIFECYCLE, STAGE_OF, periodFor,
} from './universidad.mjs'

export const UNATTRIBUTED = 'Sin atribución'

export const normalizeName = (name) => String(name ?? '').trim().toLowerCase().replace(/[\s_]+/g, ' ')
export const normalizeEmail = (email) => String(email ?? '').trim().toLowerCase()
// E.164 de Ecuador: 09XXXXXXXX y +593 9… son el mismo número.
export function normalizePhone(phone) {
  const digits = String(phone ?? '').replace(/\D/g, '').replace(/^00/, '')
  if (!digits) return ''
  if (digits.startsWith('593')) return `+${digits}`
  return digits.startsWith('0') ? `+593${digits.slice(1)}` : `+${digits}`
}

// Une los contactos que comparten ID de lead, ID de clic, correo o teléfono: cada grupo es una persona.
export function dedupePeople(contacts) {
  const parent = contacts.map((_, i) => i)
  const find = (i) => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i }
  const seen = new Map()
  contacts.forEach(({ properties: p }, i) => {
    const keys = [['lead', p.bi_platform_lead_id], ['fb', p.hs_facebook_click_id], ['g', p.hs_google_click_id], ['mail', normalizeEmail(p.email)], ['tel', normalizePhone(p.phone)]]
    for (const [kind, value] of keys) {
      if (!value) continue
      const key = `${kind}:${value}`
      if (seen.has(key)) parent[find(i)] = find(seen.get(key))
      else seen.set(key, i)
    }
  })
  return [...Map.groupBy(contacts, (_, i) => find(i)).values()]
}

// Índice de anuncios para el cruce, en orden de confianza: ID de anuncio, de campaña, utm_id y nombre.
export function adIndex(facts) {
  const ads = new Map(), campaigns = new Map(), names = new Map()
  for (const f of facts) {
    const campaign = { network: f.network, campaign_id: String(f.campaign_id), campaign_name: f.campaign_name }
    ads.set(String(f.ad_id), { ...campaign, ad_id: String(f.ad_id), adset_id: f.adset_id == null ? null : String(f.adset_id) })
    campaigns.set(String(f.campaign_id), campaign)
    names.set(normalizeName(f.campaign_name), campaign)
  }
  return function match(p) {
    const tries = [['ad_id', ads.get(p.bi_ad_id)], ['campaign_id', campaigns.get(p.bi_campaign_id)], ['utm_id', campaigns.get(p.utm_id)], ['nombre', names.get(normalizeName(p.utm_campaign))]]
    const [method, hit] = tries.find(([, found]) => found) ?? []
    return hit ? { ad_id: null, adset_id: null, ...hit, method } : null
  }
}

const day = (value) => (value ? String(value).slice(0, 10) : null)
const earliest = (values) => values.filter(Boolean).sort()[0] ?? null

// Una fila por persona (crm_leads) y una por persona y programa (fact_embudo).
export function resolvePeople(rows, match, today) {
  const valid = rows.filter((r) => r.objectType === 'contacts' && !INVALID_EMAIL.test(r.properties.email ?? ''))
  const deals = rows.filter((r) => r.objectType === 'deals' && r.properties.pipeline === PIPELINE)
  const dealsOf = Map.groupBy(deals.flatMap((d) => (d.associations?.contacts ?? []).map((id) => ({ id, d }))), (e) => e.id)
  const touchRows = rows.filter((r) => r.objectType === 'touches')
  const personOf = new Map()
  const aliases = valid.flatMap((c) => String(c.properties.hs_merged_object_ids ?? '').split(';').filter(Boolean).map((old) => [old, c.id]))

  const people = [], funnel = []
  const groups = dedupePeople(valid).map((contacts) => contacts.sort((a, b) => a.properties.createdate.localeCompare(b.properties.createdate) || a.id.localeCompare(b.id)))
  groups.forEach((contacts, index) => {
    const person_id = index + 1
    for (const c of contacts) personOf.set(c.id, person_id)
    const date = day(contacts[0].properties.createdate)
    const own = contacts.flatMap((c) => dealsOf.get(c.id)?.map((e) => e.d) ?? [])
    const applied = earliest(own.map((d) => day(d.properties.bi_postulacion_date)))
    // Último contacto pagado antes de postular, dentro de la ventana; el primero queda como vista secundaria.
    const touches = contacts.map((c) => ({ date: day(c.properties.createdate), hit: match(c.properties) })).filter((t) => t.hit)
    const limit = applied ?? today
    const last = touches.filter((t) => t.date <= limit && daysBetween(t.date, limit) <= ATTRIBUTION_WINDOW_DAYS).at(-1) ?? (applied ? undefined : touches.at(-1))
    const raw = contacts.map((c) => c.properties.utm_campaign).find(Boolean)
    const attribution = {
      network: last?.hit.network ?? null,
      // Un nombre que no cruza se conserva tal cual para verlo en el cruce; sin nada, va a «Sin atribución».
      campaign_name: last?.hit.campaign_name ?? raw ?? UNATTRIBUTED,
      campaign_id: last?.hit.campaign_id ?? null,
      ad_id: last?.hit.ad_id ?? null,
      adset_id: last?.hit.adset_id ?? null,
      match_method: last?.hit.method ?? 'sin_atribucion',
      first_campaign_name: touches[0]?.hit.campaign_name ?? null,
    }
    const p = contacts[0].properties
    const place = { zona: p.bi_zona ? Number(p.bi_zona) : null, ciudad: p.bi_ciudad ?? null, centro: p.bi_centro ?? null }
    const contacted = earliest(contacts.map((c) => day(c.properties.bi_primer_contacto_date)))
      ?? (contacts.some((c) => CONTACTED_STATUS.includes(c.properties.hs_lead_status)) ? date : null)
    const qualified = earliest(contacts.map((c) => day(c.properties.hs_lifecyclestage_marketingqualifiedlead_date)))
      ?? (contacts.some((c) => QUALIFIED_LIFECYCLE.includes(c.properties.lifecyclestage)) ? contacted : null)
    const stage = (d) => ({
      applied: day(d.properties.bi_postulacion_date),
      admitted: day(d.properties.bi_admision_date),
      enrolled: d.properties.dealstage === STAGE_OF.enrolled ? day(d.properties.closedate) : null,
      lost: d.properties.dealstage === STAGE_OF.lost,
    })
    const programs = [...new Map(own.map((d) => [d.properties.bi_programa, d])).values()]
    const stages = programs.map(stage)
    const enrolled = earliest(stages.map((s) => s.enrolled))
    const flags = {
      contacted: Number(contacted !== null || qualified !== null || applied !== null || enrolled !== null),
      qualified: Number(qualified !== null || applied !== null || enrolled !== null),
      applied: Number(applied !== null || enrolled !== null),
      enrolled: Number(enrolled !== null),
    }
    // Cada etapa tiene su fecha: una etapa posterior implica las anteriores (la fecha cae a la de la siguiente conocida).
    const admitted = earliest(stages.map((s) => s.admitted))
    const dates = {
      contacted_date: contacted ?? qualified ?? applied ?? admitted ?? enrolled, qualified_date: qualified ?? applied ?? admitted ?? enrolled,
      applied_date: applied ?? admitted ?? enrolled, admitted_date: admitted ?? enrolled,
    }
    const programa = programs[0]?.properties.bi_programa ?? p.bi_programa_interes
    const shared = {
      person_id, date, periodo: periodFor(date).periodo, ...attribution, ...place,
      original_source: contacts.map((c) => c.properties.hs_analytics_source).find(Boolean) ?? 'UNKNOWN', advisor: contacts.map((c) => c.properties.bi_asesor).find(Boolean) ?? null,
      form: contacts.map((c) => c.properties.bi_formulario).find(Boolean) ?? null,
      loss_reason: stages.some((s) => s.lost) ? (contacts.map((c) => c.properties.bi_motivo_perdida).find(Boolean) ?? 'Sin motivo registrado') : null,
      mature: Number(daysBetween(date, today) >= MATURITY_DAYS),
    }
    people.push({
      ...shared, carrera: programa, nivel: PROGRAMS.find((x) => x.programa === programa)?.nivel ?? null,
      estado: flags.enrolled ? 'matriculado' : flags.applied ? 'inscrito' : stages.some((s) => s.lost) ? 'descartado' : flags.contacted ? 'contactado' : 'nuevo',
      ...flags, admitted: Number(dates.admitted_date !== null), ...dates, enrolled_date: enrolled, first_contact_days: contacted ? daysBetween(date, contacted) : null,
      first_contact_hours: contacted ? Number(contacts.map((c) => c.properties.bi_primer_contacto_horas).find(Boolean) ?? daysBetween(date, contacted) * 24) : null,
    })
    for (const [i, d] of programs.entries()) {
      const s = stages[i]
      funnel.push({
        ...shared, deal_id: d.id, carrera: d.properties.bi_programa, modalidad: d.properties.bi_modalidad ?? null,
        lead_date: date, contacted_date: contacted, qualified_date: qualified, applied_date: s.applied, admitted_date: s.admitted, enrolled_date: s.enrolled,
      })
    }
  })
  const touches = touchRows.filter((t) => personOf.has(t.properties.contact_id)).map((t) => ({ person_id: personOf.get(t.properties.contact_id), ...t.properties }))
  return { people, funnel, aliases, touches }
}

const insert = (db, table, rows, columns) => {
  const statement = db.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`)
  for (const row of rows) statement.run(...columns.map((c) => row[c] ?? null))
}

const PAUTA = ['date', 'network', 'account_name', 'campaign_id', 'campaign_name', 'adset_id', 'adset_name', 'ad_id', 'ad_name', 'spend', 'impressions', 'clicks', 'leads', 'objective', 'reach']
const PERSON = ['id', 'date', 'periodo', 'network', 'campaign_name', 'campaign_id', 'adset_id', 'ad_id', 'match_method', 'first_campaign_name', 'zona', 'ciudad', 'centro', 'carrera', 'nivel', 'estado', 'contacted', 'qualified', 'applied', 'admitted', 'enrolled', 'contacted_date', 'qualified_date', 'applied_date', 'admitted_date', 'enrolled_date', 'first_contact_days', 'first_contact_hours', 'mature', 'original_source', 'advisor', 'form', 'loss_reason']
const FUNNEL = ['person_id', 'deal_id', 'periodo', 'network', 'campaign_id', 'campaign_name', 'adset_id', 'ad_id', 'match_method', 'zona', 'ciudad', 'centro', 'carrera', 'modalidad', 'lead_date', 'contacted_date', 'qualified_date', 'applied_date', 'admitted_date', 'enrolled_date', 'mature']

// Aplica el mapeo campaña -> programa que la persona editó. Se llama al generar los datos y al guardar un cambio.
export function applyMappingOverrides(db) {
  const rows = appStore().prepare('SELECT * FROM campaign_mapping').all()
  const update = db.prepare('UPDATE dim_campaign SET nivel = :nivel, programa = :programa, modalidad = :modalidad, facultad = :facultad, mapping_source = :source WHERE network = :network AND account_name = :account AND campaign_id = :id')
  for (const r of rows) {
    const p = PROGRAMS.find((x) => x.id === r.programa_id)
    update.run({ nivel: r.nivel, programa: p?.programa ?? 'Marca o genérica', modalidad: p?.modalidad ?? null, facultad: p?.facultad ?? null, source: 'editado', network: r.network, account: r.account_name, id: r.campaign_id })
  }
}

// Crea y llena el modelo. `ads`: {red: filas de la fuente}; Meta va aparte en meta_ad_insights (ya cargada).
export function loadModel(db, { ads, hubspot, today }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS meta_ad_insights (date TEXT, account_id TEXT, campaign_id TEXT, campaign_name TEXT, adset_id TEXT, adset_name TEXT, ad_id TEXT, ad_name TEXT, spend REAL, impressions INTEGER, clicks INTEGER, leads INTEGER, reach INTEGER);
    CREATE TABLE pauta_redes (date TEXT NOT NULL, network TEXT NOT NULL, account_name TEXT NOT NULL, campaign_id TEXT NOT NULL, campaign_name TEXT NOT NULL, adset_id TEXT NOT NULL, adset_name TEXT NOT NULL, ad_id TEXT NOT NULL, ad_name TEXT NOT NULL, spend REAL NOT NULL, impressions INTEGER NOT NULL, clicks INTEGER NOT NULL, leads INTEGER, objective TEXT, reach INTEGER, UNIQUE (date, network, ad_id));
    CREATE VIEW pauta_diaria AS
      SELECT date, 'meta' AS network, account_id AS account_name, campaign_id, campaign_name, adset_id, adset_name, ad_id, ad_name, spend, impressions, clicks, leads, NULL AS objective, reach FROM meta_ad_insights
      UNION ALL SELECT * FROM pauta_redes;
    CREATE TABLE crm_leads (id INTEGER PRIMARY KEY, date TEXT NOT NULL, periodo TEXT NOT NULL, network TEXT, campaign_name TEXT NOT NULL, campaign_id TEXT, adset_id TEXT, ad_id TEXT, match_method TEXT NOT NULL, first_campaign_name TEXT, zona INTEGER, ciudad TEXT, centro TEXT, carrera TEXT, nivel TEXT, estado TEXT NOT NULL, contacted INTEGER NOT NULL, qualified INTEGER NOT NULL, applied INTEGER NOT NULL, admitted INTEGER NOT NULL, enrolled INTEGER NOT NULL, contacted_date TEXT, qualified_date TEXT, applied_date TEXT, admitted_date TEXT, enrolled_date TEXT, first_contact_days INTEGER, first_contact_hours INTEGER, mature INTEGER NOT NULL, original_source TEXT, advisor TEXT, form TEXT, loss_reason TEXT);
    CREATE TABLE crm_campaigns (campaign_id TEXT PRIMARY KEY, name TEXT NOT NULL, channel TEXT NOT NULL, type TEXT NOT NULL, nivel TEXT);
    CREATE TABLE crm_touches (person_id INTEGER NOT NULL, campaign_id TEXT NOT NULL, date TEXT NOT NULL, delivered INTEGER NOT NULL, opened INTEGER NOT NULL, replied INTEGER NOT NULL);
    CREATE TABLE fact_embudo (person_id INTEGER NOT NULL, deal_id TEXT PRIMARY KEY, periodo TEXT NOT NULL, network TEXT, campaign_id TEXT, campaign_name TEXT NOT NULL, adset_id TEXT, ad_id TEXT, match_method TEXT NOT NULL, zona INTEGER, ciudad TEXT, centro TEXT, carrera TEXT, modalidad TEXT, lead_date TEXT NOT NULL, contacted_date TEXT, qualified_date TEXT, applied_date TEXT, admitted_date TEXT, enrolled_date TEXT, mature INTEGER NOT NULL);
    CREATE TABLE dim_campaign (network TEXT NOT NULL, account_name TEXT NOT NULL, campaign_id TEXT NOT NULL, campaign_name_raw TEXT NOT NULL, periodo TEXT, nivel TEXT, modalidad TEXT, programa TEXT NOT NULL, facultad TEXT, geo TEXT, objetivo TEXT, rol TEXT, mapping_source TEXT NOT NULL, valid_from TEXT, valid_to TEXT, owner TEXT, PRIMARY KEY (network, account_name, campaign_id));
    CREATE TABLE dim_programa (programa_id TEXT PRIMARY KEY, programa TEXT NOT NULL, nivel TEXT NOT NULL, modalidad TEXT NOT NULL, facultad TEXT NOT NULL);
    CREATE TABLE dim_centro (centro TEXT PRIMARY KEY, ciudad TEXT NOT NULL, zona INTEGER NOT NULL);
    CREATE TABLE dim_periodo (periodo TEXT PRIMARY KEY, apertura TEXT NOT NULL, cierre TEXT NOT NULL, meta_matriculas INTEGER NOT NULL, presupuesto REAL NOT NULL);
    CREATE TABLE dim_meta (periodo TEXT NOT NULL, dimension TEXT NOT NULL, valor TEXT NOT NULL, objetivo REAL NOT NULL, PRIMARY KEY (periodo, dimension, valor));
    CREATE TABLE contact_id_alias (old_id TEXT PRIMARY KEY, contact_id TEXT NOT NULL);
  `)
  db.exec('BEGIN')
  const facts = Object.entries(ads).flatMap(([id, rows]) => (id === 'meta' ? [] : rows.map(NORMALIZE[id])))
  insert(db, 'pauta_redes', facts, PAUTA)
  const all = db.prepare('SELECT date, network, account_name, campaign_id, campaign_name, adset_id, ad_id, SUM(leads) AS leads FROM pauta_diaria GROUP BY date, network, ad_id').all()
  const { people, funnel, aliases, touches } = resolvePeople(hubspot, adIndex(all), today)
  insert(db, 'crm_leads', people.map((p) => ({ id: p.person_id, ...p })), PERSON)
  insert(db, 'fact_embudo', funnel, FUNNEL)
  insert(db, 'crm_campaigns', CRM_CAMPAIGNS.map((c) => ({ campaign_id: c.id, ...c })), ['campaign_id', 'name', 'channel', 'type', 'nivel'])
  insert(db, 'crm_touches', touches, ['person_id', 'campaign_id', 'date', 'delivered', 'opened', 'replied'])
  insert(db, 'contact_id_alias', aliases.map(([old_id, contact_id]) => ({ old_id, contact_id })), ['old_id', 'contact_id'])

  const campaigns = new Map(all.map((f) => [`${f.network}|${f.account_name}|${f.campaign_id}`, f]))
  insert(db, 'dim_campaign', [...campaigns.values()].map((c) => {
    const declared = CAMPAIGN_MAP[c.campaign_name]
    // Toda campaña queda mapeada: la que no está en el mapa manual se infiere del nombre y se marca para revisión.
    const map = declared ?? { nivel: /POSGRADO|MAESTR|EDUCACION CONTINUA|MBA/i.test(c.campaign_name) ? 'posgrado' : 'grado', programa: null, objetivo: null, rol: null, geo: 'nacional' }
    const program = PROGRAMS.find((p) => p.id === map?.programa)
    return {
      network: c.network, account_name: c.account_name, campaign_id: c.campaign_id, campaign_name_raw: c.campaign_name,
      periodo: /\b(\d{4}-\d)\b/.exec(c.campaign_name)?.[1] ?? null, nivel: map?.nivel ?? null, modalidad: program?.modalidad ?? null,
      programa: program?.programa ?? 'Marca o genérica', facultad: program?.facultad ?? null, geo: map?.geo ?? null, objetivo: map?.objetivo ?? null,
      rol: map?.rol ?? null, mapping_source: declared ? 'manual' : 'inferido del nombre', valid_from: null, valid_to: null, owner: declared ? 'Marketing (demo)' : null,
    }
  }), ['network', 'account_name', 'campaign_id', 'campaign_name_raw', 'periodo', 'nivel', 'modalidad', 'programa', 'facultad', 'geo', 'objetivo', 'rol', 'mapping_source', 'valid_from', 'valid_to', 'owner'])
  applyMappingOverrides(db)
  insert(db, 'dim_programa', PROGRAMS.map((p) => ({ programa_id: p.id, ...p })), ['programa_id', 'programa', 'nivel', 'modalidad', 'facultad'])
  insert(db, 'dim_centro', CENTERS, ['centro', 'ciudad', 'zona'])
  const periods = new Map([-365, -183, 0, 183].map((offset) => periodFor(addDays(today, offset))).map((p) => [p.periodo, p]))
  insert(db, 'dim_periodo', [...periods.values()].map((p) => ({ ...p, meta_matriculas: p.metaMatriculas })), ['periodo', 'apertura', 'cierre', 'meta_matriculas', 'presupuesto'])
  insert(db, 'dim_meta', [...periods.values()].flatMap((p) => Object.entries(GOAL_DIMENSIONS).flatMap(([dimension, d]) => Object.entries(d.shares).map(([valor, share]) => ({ periodo: p.periodo, dimension, valor, objetivo: Math.round(p.metaMatriculas * share * 10) / 10 })))), ['periodo', 'dimension', 'valor', 'objetivo'])
  db.exec('CREATE INDEX ix_crm_leads ON crm_leads (date, campaign_name)')
  db.exec('COMMIT')
}
