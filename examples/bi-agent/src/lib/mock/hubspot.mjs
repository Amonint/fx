// HubSpot SINTÉTICO: se genera persona por persona (a partir de los leads que reportó cada anuncio cada día) y
// devuelve Contactos y Negocios con los nombres internos de HubSpot. Semilla fija; nada es real.
import { mulberry32 } from './prng.mjs'
import { addDays, daysBetween } from '../today.mjs'
import {
  ADVISORS, CAMPAIGN_MAP, CENTERS, CRM_CAMPAIGNS, FORMS, LOSS_REASONS, MATURITY_DAYS, CRM_ONLY_CAMPAIGNS, NOT_IN_CRM, PIPELINE, PROGRAMS, STORIES, periodFor, programById,
} from '../universidad.mjs'

// Calidad del lead según de dónde viene: multiplica la probabilidad de calificar y de postular.
const QUALITY = { google: 1.35, meta: 1, linkedin: 0.9, tiktok: 0.7, x: 0.6 }
// Leads de la página de destino por clic en un anuncio de X.
const X_LEAD_RATE = 0.016
// Campañas de marca o video no capturan leads: son el caso de demostración de gasto sin cruce.
const BRAND_ONLY = /MARCA|CASOS DE EXITO|ALCANCE/
const UTM_SOURCE = { meta: 'facebook', google: 'google', tiktok: 'tiktok', linkedin: 'linkedin', x: 'twitter' }
const FIRST_NAMES = ['Ana', 'Luis', 'María', 'José', 'Daniela', 'Carlos', 'Verónica', 'Jorge', 'Paola', 'Andrés']
const LAST_NAMES = ['Pérez', 'Jaramillo', 'Torres', 'Castillo', 'Ordóñez', 'Vélez', 'Ríos', 'Armijos', 'Samaniego', 'Loaiza']

// `facts`: filas normalizadas de pauta (con leads de plataforma). Devuelve filas {objectType, id, properties}.
export function buildHubspot(facts, today) {
  const rand = mulberry32(2026)
  const pick = (list) => list[Math.floor(rand() * list.length)]
  const weighted = (list) => { let r = rand() * list.reduce((s, i) => s + i.weight, 0); return list.find((i) => (r -= i.weight) < 0) ?? list.at(-1) }
  const between = (a, b) => a + Math.floor(rand() * (b - a + 1))
  const rows = []
  let contactSeq = 1000, dealSeq = 5000, personSeq = 0, touchSeq = 0

  // Programa de interés: el de la campaña o, si es genérica, uno de su nivel.
  const programFor = (campaign) => {
    const map = CAMPAIGN_MAP[campaign]
    if (map?.programa) return programById(map.programa)
    const nivel = map?.nivel ?? (/POSGRADOS|MAESTRIA/.test(campaign) ? 'posgrado' : 'grado')
    return pick(PROGRAMS.filter((p) => p.nivel === nivel))
  }

  function contact(person, date, extra) {
    const id = String(++contactSeq)
    rows.push({
      objectType: 'contacts', id,
      properties: {
        hs_object_id: id, createdate: `${date}T15:00:00Z`, email: person.email, phone: person.phone, firstname: person.firstname, lastname: person.lastname,
        bi_programa_interes: person.program.programa, bi_ciudad: person.center.ciudad, bi_zona: String(person.center.zona), bi_centro: person.center.centro,
        ...extra,
      },
    })
    return rows.at(-1)
  }

  // Una persona: contacto, avance por el embudo con fechas monótonas y su postulación (Negocio).
  function person(date, { campaign, network, ids = {}, quality = 1 }) {
    personSeq++
    const center = weighted(CENTERS)
    const p = {
      email: `persona${personSeq}@correo.example`, phone: `09${String(80000000 + personSeq)}`,
      firstname: pick(FIRST_NAMES), lastname: pick(LAST_NAMES), center, program: programFor(campaign),
    }
    const silent = center.centro === STORIES.silentCenter
    const cheap = campaign === STORIES.cheapLead
    const posgrado = p.program.nivel === 'posgrado'
    // Toques de HubSpot (correo, WhatsApp, asesor, evento): no todos los leads reciben alguno. El efecto sobre
    // postular es moderado y con ruido; la secuencia de WhatsApp ayuda a posgrado y casi no mueve a grado.
    const touchPlan = []
    if (rand() < 0.62) {
      const pool = CRM_CAMPAIGNS.filter((c) => !c.nivel || c.nivel === p.program.nivel)
      for (const c of pool) if (rand() < (c.channel === 'evento' ? 0.12 : c.channel === 'asesor' ? 0.35 : 0.5)) touchPlan.push(c)
    }
    const boost = touchPlan.reduce((m, c) => m * (c.channel === 'whatsapp' ? (posgrado ? 1.35 : 1.04) : c.channel === 'evento' ? 1.15 : 1.03), 1) * (0.9 + rand() * 0.2)
    const q = quality * (cheap ? 0.08 : 1) * Math.min(boost, 1.5)
    const close = periodFor(date).cierre
    // Tras el cierre de admisión los trámites de admitidos y matrícula siguen: hasta MATURITY_DAYS días de gracia.
    const lastDay = addDays(close, MATURITY_DAYS)
    const until = lastDay < today ? lastDay : today
    const reached = (d) => (d <= until ? d : null)

    const contactedOn = rand() < (silent ? 0.24 : 0.8) ? reached(addDays(date, silent ? between(4, 9) : between(0, 3))) : null
    const qualifiedOn = contactedOn && rand() < 0.5 * q ? reached(addDays(contactedOn, between(0, 3))) : null
    const appliedOn = qualifiedOn && rand() < (posgrado ? 0.2 : 0.24) * (cheap ? 0.2 : Math.min(quality, 1.2)) ? reached(addDays(qualifiedOn, between(2, 12))) : null
    const admittedOn = appliedOn && rand() < 0.82 ? reached(addDays(appliedOn, between(2, 8))) : null
    const enrolledOn = admittedOn && !cheap && rand() < 0.68 ? reached(addDays(admittedOn, between(1, 10))) : null
    const lost = !appliedOn && rand() < (contactedOn ? 0.18 : 0.05)
    const advisor = ADVISORS[(center.centro.length + personSeq) % ADVISORS.length]

    const lifecycle = enrolledOn ? 'customer' : appliedOn ? 'opportunity' : qualifiedOn ? 'marketingqualifiedlead' : 'lead'
    const dates = { lead: date, marketingqualifiedlead: qualifiedOn, opportunity: appliedOn, customer: enrolledOn }
    const first = contact(p, date, {
      lifecyclestage: lifecycle,
      hs_lead_status: lost ? 'UNQUALIFIED' : contactedOn ? 'CONNECTED' : rand() < 0.4 ? 'ATTEMPTED_TO_CONTACT' : 'NEW',
      ...Object.fromEntries(Object.entries(dates).filter(([, d]) => d).map(([stage, d]) => [`hs_lifecyclestage_${stage}_date`, d])),
      ...(contactedOn ? { bi_primer_contacto_date: contactedOn, bi_primer_contacto_horas: String(daysBetween(date, contactedOn) * 24 + between(0, 23)) } : {}),
      bi_asesor: advisor, bi_formulario: FORMS[personSeq % FORMS.length], ...(lost ? { bi_motivo_perdida: LOSS_REASONS[Math.floor(rand() * LOSS_REASONS.length)] } : {}),
      ...ids,
    })
    for (const c of touchPlan) {
      const on = addDays(date, between(1, 25))
      if (on > until) continue
      const delivered = c.channel === 'evento' || c.channel === 'asesor' || rand() < 0.96
      rows.push({ objectType: 'touches', id: `t${++touchSeq}`, properties: { hs_object_id: `t${touchSeq}`, contact_id: first.id, campaign_id: c.id, date: on, createdate: `${on}T12:00:00Z`, delivered: Number(delivered), opened: Number(delivered && rand() < (c.channel === 'whatsapp' ? 0.82 : 0.38)), replied: Number(delivered && rand() < (c.channel === 'whatsapp' ? 0.3 : c.channel === 'asesor' ? 0.6 : 0.05)) } })
    }

    const deal = (program, stage, extra = {}) => {
      const id = String(++dealSeq)
      rows.push({
        objectType: 'deals', id, associations: { contacts: [first.id] },
        properties: {
          hs_object_id: id, dealname: `Postulación ${program.programa}`, pipeline: PIPELINE, dealstage: stage, createdate: `${date}T15:00:00Z`,
          amount: String(program.nivel === 'posgrado' ? 4800 : 1600), bi_programa: program.programa, bi_modalidad: program.modalidad,
          bi_periodo: periodFor(date).periodo, bi_centro: center.centro, ...extra,
        },
      })
    }
    const stage = enrolledOn ? 'closedwon' : lost ? 'closedlost' : admittedOn ? 'admitted' : appliedOn ? 'application_submitted' : qualifiedOn && rand() < 0.3 ? 'application_started' : 'inquiry'
    deal(p.program, stage, {
      ...(appliedOn ? { bi_postulacion_date: appliedOn } : {}),
      ...(admittedOn ? { bi_admision_date: admittedOn } : {}),
      ...(enrolledOn ? { closedate: enrolledOn } : {}),
    })
    // Algunas personas postulan a un segundo programa del mismo nivel: cuenta una persona y dos postulaciones.
    if (rand() < 0.03) deal(pick(PROGRAMS.filter((x) => x.nivel === p.program.nivel && x.id !== p.program.id)), 'inquiry')
    return { p, first, date }
  }

  // Qué identificadores capturó el formulario: casi siempre el anuncio; a veces menos; a veces nada.
  function captured(f) {
    const utm = {
      utm_source: UTM_SOURCE[f.network], utm_medium: 'cpc', utm_campaign: f.campaign_name.toLowerCase(), utm_id: String(f.campaign_id), utm_content: String(f.ad_id),
    }
    const paid = { hs_analytics_source: f.network === 'google' ? 'PAID_SEARCH' : 'PAID_SOCIAL', hs_analytics_source_data_1: UTM_SOURCE[f.network], hs_analytics_source_data_2: f.campaign_name }
    const click = f.network === 'meta' ? { hs_facebook_click_id: `fb.${contactSeq}` } : f.network === 'google' ? { hs_google_click_id: `g.${contactSeq}` } : {}
    const r = rand()
    if (r < 0.82) return { ...paid, ...utm, ...click, bi_platform: f.network, bi_campaign_id: String(f.campaign_id), bi_adset_id: String(f.adset_id), bi_ad_id: String(f.ad_id), bi_platform_lead_id: `lead-${contactSeq + 1}` }
    if (r < 0.89) return { ...paid, bi_platform: f.network, bi_campaign_id: String(f.campaign_id) }
    if (r < 0.93) return { ...paid, utm_id: utm.utm_id }
    if (r < 0.96) return { ...paid, utm_campaign: utm.utm_campaign }
    return {}
  }

  const people = []
  for (const f of facts) {
    // X no reporta leads, pero su formulario de la página de destino sí llega al CRM con los identificadores del anuncio.
    const volume = f.leads || (f.network === 'x' || (f.network === 'linkedin' && !BRAND_ONLY.test(f.campaign_name)) ? f.clicks * X_LEAD_RATE : 0)
    if (!volume || NOT_IN_CRM.has(f.campaign_name)) continue
    // No todo lead de la plataforma llega al CRM: las cifras de la red y las del CRM no coinciden.
    const count = Math.floor(volume * 0.8 + rand())
    for (let i = 0; i < count; i++) people.push({ ...person(f.date, { campaign: f.campaign_name, network: f.network, ids: captured(f), quality: QUALITY[f.network] ?? 1 }), fact: f })
  }

  // Campañas que solo existen en el CRM, con nombres que no cruzan (la tilde de HOMOLOGACIÓN incluida).
  for (const campaign of CRM_ONLY_CAMPAIGNS) {
    for (let i = 0; i < 60; i++) person(addDays(today, -between(0, 89)), { campaign, ids: { hs_analytics_source: 'OTHER_CAMPAIGNS', utm_campaign: campaign }, quality: 1.1 })
  }
  // Registros offline y tráfico directo: no hay anuncio al que atribuirlos.
  const first = facts.reduce((min, f) => (f.date < min ? f.date : min), today)
  const direct = Math.round(people.length * 0.07)
  for (let i = 0; i < direct; i++) {
    person(addDays(first, between(0, daysBetween(first, today))), { campaign: 'MKT MAD 2026-1 PREGRADO', ids: { hs_analytics_source: rand() < 0.5 ? 'OFFLINE' : 'DIRECT_TRAFFIC' }, quality: 1.2 })
  }

  // Duplicados: la misma persona deja sus datos otra vez con otro correo y el mismo teléfono escrito distinto.
  for (const entry of people) {
    if (rand() >= 0.03) continue
    const { p, date } = entry
    const again = addDays(date, between(0, 5))
    contact({ ...p, email: p.email.replace('@', '.2@'), phone: `+593 ${p.phone.slice(1, 3)} ${p.phone.slice(3)}` }, again > today ? today : again,
      { lifecyclestage: 'lead', hs_lead_status: 'NEW', ...captured(entry.fact) })
  }
  // Registros que HubSpot ya fusionó: el contacto vivo guarda el ID del anterior.
  for (let i = 0; i < people.length; i += 97) people[i].first.properties.hs_merged_object_ids = String(100 + i)
  // Pruebas internas que no deben contar.
  for (let i = 0; i < 25; i++) {
    const date = addDays(today, -between(1, 60))
    contact({ email: `qa${i}@prueba.example`, phone: `0900000${String(i).padStart(3, '0')}`, firstname: 'Prueba', lastname: 'Interna', center: CENTERS[2], program: PROGRAMS[0] }, date, { lifecyclestage: 'lead', hs_lead_status: 'NEW' })
  }
  return rows
}
