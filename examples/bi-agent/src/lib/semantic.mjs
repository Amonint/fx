// Vistas semánticas, su documentación en el catálogo del agente y las consultas verificadas del modelo
// universitario. Las vistas son temporales: se crean sobre las vistas recortadas por permisos de cada conexión.
import { COSTS, costSql, PAUTA_CPL, RATES } from './metrics.mjs'
import { MIN_QUALIFIED } from './universidad.mjs'

// Pauta y CRM ya agregados por día y campaña: el único cruce que no repite el gasto. El CRM atribuye por fecha de
// ingreso del lead (cohorte). `atribuible`: la campaña tiene gasto y leads en el CRM.
const PAUTA_CRM = `CREATE TEMP VIEW pauta_crm AS
  WITH n AS (SELECT campaign_name, group_concat(DISTINCT network) AS networks FROM pauta_diaria GROUP BY campaign_name),
  p AS (SELECT date, campaign_name, SUM(spend) AS spend, SUM(impressions) AS impressions, SUM(clicks) AS clicks, SUM(leads) AS platform_leads
    FROM pauta_diaria GROUP BY date, campaign_name),
  c AS (SELECT date, campaign_name, COUNT(*) AS leads_crm, SUM(contacted) AS contacted, SUM(qualified) AS qualified,
    SUM(applied) AS applicants, SUM(enrolled) AS enrollments, SUM(mature) AS mature_leads
    FROM crm_leads GROUP BY date, campaign_name),
  con_crm AS (SELECT DISTINCT campaign_name FROM crm_leads),
  d AS (SELECT campaign_name_raw AS campaign_name, MIN(programa) AS programa FROM dim_campaign GROUP BY campaign_name_raw)
  SELECT date, campaign_name, (SELECT periodo FROM dim_periodo x WHERE date BETWEEN x.apertura AND x.cierre) AS periodo,
    n.networks, d.programa, n.networks IS NOT NULL AND campaign_name IN (SELECT campaign_name FROM con_crm) AS atribuible,
    CASE WHEN n.networks IS NULL THEN 'sin pauta' WHEN campaign_name IN (SELECT campaign_name FROM con_crm) THEN 'rastreable'
      WHEN NOT EXISTS (SELECT 1 FROM pauta_diaria q WHERE q.campaign_name = p.campaign_name AND q.leads IS NOT NULL) THEN 'la red no reporta leads ni capturamos identificadores'
      ELSE 'la campaña no tiene ningún lead en el CRM' END AS rastreo,
    p.spend, p.impressions, p.clicks, p.platform_leads, c.leads_crm, c.contacted, c.qualified, c.applicants, c.enrollments, c.mature_leads
  FROM p FULL OUTER JOIN c USING (date, campaign_name) LEFT JOIN n USING (campaign_name) LEFT JOIN d USING (campaign_name)`

// Ritmo hacia el cierre de admisión: gasto por fecha de pauta y matrículas por fecha de matrícula, por semanas que
// faltan para el cierre, contra la meta del periodo repartida en línea recta.
const RITMO = `CREATE TEMP VIEW ritmo_cierre AS
  WITH x AS (
    SELECT date, SUM(spend) AS spend, 0 AS enrolled FROM pauta_diaria GROUP BY date
    UNION ALL SELECT enrolled_date, 0, COUNT(*) FROM crm_leads WHERE enrolled_date IS NOT NULL GROUP BY enrolled_date),
  w AS (
    SELECT p.periodo, p.cierre, p.apertura, p.meta_matriculas, p.presupuesto, CAST((julianday(p.cierre) - julianday(x.date)) / 7 AS INTEGER) AS semanas_al_cierre,
      MAX(x.date) AS hasta, SUM(x.spend) AS gasto, SUM(x.enrolled) AS matriculas
    FROM dim_periodo p JOIN x ON x.date BETWEEN p.apertura AND p.cierre GROUP BY p.periodo, semanas_al_cierre)
  SELECT periodo, cierre, semanas_al_cierre, hasta, gasto, matriculas,
    SUM(gasto) OVER s AS gasto_acumulado, presupuesto * (julianday(hasta) - julianday(apertura) + 1) / (julianday(cierre) - julianday(apertura) + 1) AS presupuesto_a_la_fecha,
    SUM(matriculas) OVER s AS matriculas_acumuladas, meta_matriculas * (julianday(hasta) - julianday(apertura) + 1) / (julianday(cierre) - julianday(apertura) + 1) AS meta_a_la_fecha,
    meta_matriculas, presupuesto
  FROM w WINDOW s AS (PARTITION BY periodo ORDER BY semanas_al_cierre DESC)`

export const VIEWS = [PAUTA_CRM, RITMO]

// [tabla, descripción, dominio, columnas: [nombre, tipo, rol, descripción, sinónimos]]
const dim = (name, description, synonyms = '', type = 'text') => [name, type, 'dimension', description, synonyms]
const measure = (name, description, synonyms = '', type = 'number') => [name, type, 'measure', description, synonyms]
const ADS_COLUMNS = [
  dim('date', 'Calendar day.', 'fecha,día', 'date'), dim('network', 'Ad network: meta, google, tiktok, linkedin or x. Google Ads is paid media (search, display), not a social network.', 'red,plataforma'),
  dim('account_name', 'Ad account.', 'cuenta'), dim('campaign_id', 'Campaign id in the ad network.', 'id de campaña'), dim('campaign_name', 'Campaign name.', 'campaña'),
  dim('adset_id', 'Ad set id.', 'id de conjunto'), dim('adset_name', 'Ad set, ad group or line item.', 'conjunto'), dim('ad_id', 'Ad id.', 'id de anuncio'), dim('ad_name', 'Ad. Names repeat: group by ad_id.', 'anuncio'),
  measure('spend', 'Spend in USD.', 'inversión,gasto', 'currency'), measure('impressions', 'Impressions.', 'impresiones'), measure('clicks', 'Clicks.', 'clics'), measure('reach', 'Reach (sum of daily reach). Only Meta and TikTok report it; NULL elsewhere. Frequency = impressions / reach.', 'alcance,frecuencia'),
  measure('leads', 'Leads reported by the platform (platform CPL). NULL when the network does not report leads (X). They never equal CRM leads.', 'leads,prospectos'),
  dim('objective', 'Campaign objective (TikTok, LinkedIn); NULL otherwise.', 'objetivo'),
]
const PLACE = [dim('zona', 'Zone 1 to 7 [assumed numbering].', 'zona', 'number'), dim('ciudad', 'City.', 'ciudad'), dim('centro', 'Support center.', 'centro,centro de apoyo')]
const ATTRIBUTION = [
  dim('network', 'Network of the attributed ad (last paid touch before applying). NULL: unattributed.', 'red'),
  dim('campaign_name', 'Attributed campaign, joins to pauta_diaria.campaign_name. "Sin atribución": offline, direct or no identifiers. A name that matches no ad stays as written.', 'campaña,sin atribución'),
  dim('campaign_id', 'Attributed campaign id.', 'id de campaña'), dim('adset_id', 'Attributed ad set id; NULL when the match has no ad.', 'id de conjunto'), dim('ad_id', 'Attributed ad id; NULL when only the campaign is known.', 'id de anuncio'),
  dim('match_method', 'How it was matched: ad_id, campaign_id, utm_id, nombre (weak) or sin_atribucion.', 'cruce,atribución,cobertura'),
]
export const CATALOG = [
  ['pauta_diaria', 'Unified daily ad performance across all networks including Google Ads (pauta de todas las redes): one row per day and ad. Synthetic demo data. Use it for any question across networks.', 'pauta', ADS_COLUMNS],
  ['crm_leads', 'CRM (HubSpot sintético): one row per PERSON (leads, deduplicated), with attribution, place, first program and furthest stage. Count institution totals here. Never contains names, e-mails or phones.', 'crm', [
    dim('date', 'Day the person became a lead.', 'fecha,día', 'date'), dim('periodo', 'Admission period (cohort), joins to dim_periodo.', 'periodo,cohorte'), ...ATTRIBUTION,
    dim('first_campaign_name', 'First paid touch (secondary view).', 'primer contacto pagado'), ...PLACE,
    dim('carrera', 'First program applied to or declared.', 'carrera,programa'), dim('nivel', 'grado or posgrado.', 'nivel'),
    dim('estado', 'Furthest stage: nuevo, contactado, inscrito (application submitted), matriculado or descartado.', 'estado,etapa,matrícula'),
    measure('contacted', '1 if the person was contacted.', 'contactados,contactando'), measure('qualified', '1 if qualified (marketingqualifiedlead).', 'calificados'),
    measure('applied', '1 if an application was submitted.', 'postulantes,inscritos'), measure('admitted', '1 if admitted.', 'admitidos'), measure('enrolled', '1 if enrolled (closedwon).', 'matriculados,matrículas'),
    dim('contacted_date', 'Day of first contact.', 'fecha de contacto', 'date'), dim('qualified_date', 'Day the lead was qualified.', 'fecha de calificación', 'date'),
    dim('applied_date', 'Day the application was submitted.', 'fecha de postulación', 'date'), dim('admitted_date', 'Admission day.', 'fecha de admisión', 'date'),
    dim('enrolled_date', 'Enrollment day.', 'fecha de matrícula', 'date'), dim('original_source', 'HubSpot original source: PAID_SOCIAL, PAID_SEARCH, ORGANIC_SEARCH, EMAIL_MARKETING, REFERRALS, OFFLINE, DIRECT_TRAFFIC, OTHER_CAMPAIGNS or UNKNOWN.', 'fuente original'), dim('advisor', 'Assigned advisor (HubSpot owner).', 'asesor'), dim('form', 'Capture form.', 'formulario'), dim('loss_reason', 'Loss reason when the person was lost.', 'motivo de pérdida'), measure('first_contact_hours', 'Hours from lead creation to first contact; NULL if never contacted.', 'horas al primer contacto'), measure('first_contact_days', 'Days from lead to first contact; NULL if never contacted.', 'días al primer contacto'),
    measure('mature', '1 if the lead is old enough to have enrolled (cohort maturity).', 'madurez,maduro'),
  ]],
  ['fact_embudo', 'One row per person and program (postulaciones). Use it only for questions by program: its totals do not equal people totals.', 'crm', [
    measure('person_id', 'Pseudonymous person key, for COUNT(DISTINCT ...).', 'personas'), dim('periodo', 'Admission period.', 'periodo'), ...ATTRIBUTION, ...PLACE,
    dim('carrera', 'Program of the application.', 'carrera,programa,postulaciones'), dim('modalidad', 'Modality.', 'modalidad'),
    dim('lead_date', 'Lead day.', 'fecha', 'date'), dim('contacted_date', 'First contact day.', '', 'date'), dim('qualified_date', 'Qualification day.', '', 'date'),
    dim('applied_date', 'Application day.', '', 'date'), dim('admitted_date', 'Admission day.', '', 'date'), dim('enrolled_date', 'Enrollment day.', '', 'date'), measure('mature', '1 if mature cohort.', 'madurez'),
  ]],
  ['pauta_crm', 'Pauta (inversión, gasto) cruzada con el CRM (leads, calificados, postulantes y matrículas), ya agregada: una fila por día y campaña. Úsala para cualquier pregunta que combine gasto con CRM. Nunca la unas con otra tabla.', 'crm', [
    dim('date', 'Day of the spend and of the CRM lead entry (cohort).', 'fecha,día', 'date'), dim('campaign_name', 'Campaign name.', 'campaña'), dim('periodo', 'Admission period of that day.', 'periodo,cohorte'),
    dim('networks', 'Ad networks of the campaign, comma separated; NULL for CRM-only or unattributed rows.', 'red,redes'),
    dim('programa', 'Program of the campaign mapping; "Marca o genérica" when the campaign is not for one program.', 'programa,carrera'),
    dim('atribuible', '1 if the campaign has both spend and CRM leads; costs use only these rows.', 'cobertura', 'number'),
    dim('rastreo', 'rastreable, sin pauta, or why the spend cannot be traced.', 'rastrear,rastreable,cobertura,trazabilidad'),
    measure('spend', 'Spend in USD.', 'inversión,gasto,pauta', 'currency'), measure('impressions', 'Impressions.', 'impresiones'), measure('clicks', 'Clicks.', 'clics'), measure('reach', 'Reach (sum of daily reach). Only Meta and TikTok report it; NULL elsewhere. Frequency = impressions / reach.', 'alcance,frecuencia'),
    measure('platform_leads', 'Leads reported by the ad network.', 'leads de la red'), measure('leads_crm', 'People in the CRM.', 'leads,prospectos'),
    measure('contacted', 'Contacted people.', 'contactados'), measure('qualified', 'Qualified people.', 'calificados'), measure('applicants', 'People who applied.', 'postulantes,inscritos'),
    measure('enrollments', 'Enrolled people, by lead date.', 'matrículas,matriculados,costo por matrícula'), measure('mature_leads', 'People old enough to have enrolled.', 'madurez'),
  ]],
  ['ritmo_cierre', 'Ritmo hacia el cierre de admisión: gasto y matrículas por semanas que faltan para el cierre, contra meta y presupuesto del periodo (supuestos). Vamos a ritmo.', 'crm', [
    dim('periodo', 'Admission period.', 'periodo'), dim('cierre', 'Closing date.', 'cierre', 'date'), dim('semanas_al_cierre', 'Weeks left until closing.', 'semanas,ritmo', 'number'), dim('hasta', 'Last day with data in that week.', '', 'date'),
    measure('gasto', 'Spend in the week.', 'gasto', 'currency'), measure('matriculas', 'Enrollments in the week.', 'matrículas'), measure('gasto_acumulado', 'Spend since opening (only the days with ad data).', '', 'currency'),
    measure('presupuesto_a_la_fecha', 'Straight-line budget to date.', 'presupuesto', 'currency'), measure('matriculas_acumuladas', 'Enrollments since opening.', 'matrículas'),
    measure('meta_a_la_fecha', 'Straight-line enrollment goal to date.', 'meta'), measure('meta_matriculas', 'Enrollment goal of the period.', 'meta'), measure('presupuesto', 'Budget of the period.', 'presupuesto', 'currency'),
  ]],
  ['dim_campaign', 'Mapeo de campañas CRM y anuncios: nivel, programa, objetivo y rol de cada campaña.', 'pauta', [
    dim('network', 'Ad network.', 'red'), dim('account_name', 'Ad account.', 'cuenta'), dim('campaign_id', 'Campaign id.'), dim('campaign_name_raw', 'Campaign name as in the ad network.', 'campaña'),
    dim('periodo', 'Period written in the name.'), dim('nivel', 'grado or posgrado.'), dim('modalidad', 'Modality.'), dim('programa', 'Program, or "Marca o genérica".', 'programa'), dim('facultad', 'Faculty.', 'facultad'),
    dim('geo', 'Center or nacional.'), dim('objetivo', 'Objective.'), dim('rol', 'Role in the funnel.'), dim('mapping_source', 'manual, or "inferido del nombre" (level guessed from the campaign name; review it).', 'mapeo'), dim('owner', 'Responsible team.'),
  ]],
  ['crm_campaigns', 'HubSpot campaigns without ad spend: email, WhatsApp, advisor follow-up and events.', 'crm', [
    dim('campaign_id', 'CRM campaign id.'), dim('name', 'CRM campaign name.', 'campaña CRM'), dim('channel', 'correo, whatsapp, asesor or evento.', 'canal'), dim('type', 'nutrición, secuencia, seguimiento or evento.', 'tipo'), dim('nivel', 'grado, posgrado or NULL for both.'),
  ]],
  ['crm_touches', 'One row per person reached by a CRM campaign. Only touches registered in HubSpot: WhatsApp or advisor contact outside HubSpot is not seen. Join person_id to crm_leads.id.', 'crm', [
    dim('person_id', 'crm_leads.id.', 'persona', 'number'), dim('campaign_id', 'crm_campaigns.campaign_id.'), dim('date', 'Touch day.', 'fecha', 'date'), measure('delivered', '1 if delivered.', 'entregado'), measure('opened', '1 if opened or read.', 'abierto'), measure('replied', '1 if the person replied.', 'respondió'),
  ]],
  ['dim_meta', 'Goals of the final funnel metric (enrollments) per period, by a generic dimension: dimension is a crm_leads column (nivel, carrera) and valor one of its values. Assumptions.', 'crm', [
    dim('periodo', 'Period, joins to dim_periodo.', 'periodo'), dim('dimension', 'crm_leads column the goal is split by.', 'dimensión'), dim('valor', 'Value of that column.', 'valor'), measure('objetivo', 'Goal for the final metric in the whole period.', 'meta'),
  ]],
  ['dim_programa', 'Catalog of programs.', 'crm', [dim('programa_id', 'Program id.'), dim('programa', 'Program.', 'carrera'), dim('nivel', 'grado or posgrado.'), dim('modalidad', 'Modality.'), dim('facultad', 'Faculty.')]],
  ['dim_centro', 'Support centers with city and zone.', 'crm', [dim('centro', 'Center.'), dim('ciudad', 'City.'), dim('zona', 'Zone.', '', 'number')]],
  ['dim_periodo', 'Admission periods: opening, closing, enrollment goal and budget (assumptions).', 'crm', [
    dim('periodo', 'Period.', 'periodo,cohorte'), dim('apertura', 'Opening.', '', 'date'), dim('cierre', 'Closing.', 'cierre', 'date'), measure('meta_matriculas', 'Goal.', 'meta'), measure('presupuesto', 'Budget.', 'presupuesto', 'currency'),
  ]],
]

export const METRIC_ROWS = [
  ...Object.keys(COSTS).map((name) => [name, `${name.replaceAll('_', ' ')} (cohorte, sobre pauta_crm; solo campañas atribuibles). Always use this exact expression.`, costSql(name), 'currency']),
  ...Object.entries(RATES).map(([name, sql]) => [name, `${name.replaceAll('_', ' ')} (sobre pauta_crm). Always use this exact expression.`, sql, 'percent']),
]

const range = 'date BETWEEN :since AND :until'
const currentPeriod = '(SELECT periodo FROM dim_periodo WHERE :until BETWEEN apertura AND cierre)'

// Por qué cambió el CPL de plataforma frente al periodo anterior de igual duración. CPL = CPM / (1000·CTR·conv), así
// que el logaritmo del cambio se reparte exacto entre CPM, CTR y conversión; el resto del total es la mezcla.
// Sin JOIN: los dos periodos salen de una sola pasada, que es lo que admite assertNoSpendFanout.
const CPL_WHY = `WITH a AS (SELECT campaign_name,
    SUM(CASE WHEN date >= :since THEN spend END) AS s1, SUM(CASE WHEN date >= :since THEN impressions END) AS i1, SUM(CASE WHEN date >= :since THEN clicks END) AS c1, SUM(CASE WHEN date >= :since THEN leads END) AS l1,
    SUM(CASE WHEN date < :since THEN spend END) AS s0, SUM(CASE WHEN date < :since THEN impressions END) AS i0, SUM(CASE WHEN date < :since THEN clicks END) AS c0, SUM(CASE WHEN date < :since THEN leads END) AS l0
  FROM pauta_diaria WHERE leads IS NOT NULL AND date BETWEEN date(:since, '-' || (CAST(julianday(:until) - julianday(:since) AS INTEGER) + 1) || ' day') AND :until GROUP BY campaign_name),
t AS (SELECT SUM(s1) / NULLIF(SUM(l1),0) AS cpl_actual, SUM(s0) / NULLIF(SUM(l0),0) AS cpl_previo, SUM(s1) AS s FROM a),
k AS (SELECT campaign_name, s1 / (SELECT s FROM t) AS peso, s0 / l0 AS cpl_previo, s1 / l1 AS cpl_actual,
    100 * ln((s1 / i1) / (s0 / i0)) AS efecto_cpm, -100 * ln((c1 * 1.0 / i1) / (c0 * 1.0 / i0)) AS efecto_ctr, -100 * ln((l1 * 1.0 / c1) / (l0 * 1.0 / c0)) AS efecto_conversion
  FROM a WHERE l0 > 0 AND l1 > 0),
tot AS (SELECT 100 * ln((SELECT cpl_actual FROM t) / (SELECT cpl_previo FROM t)) AS cambio,
    SUM(peso * efecto_cpm) AS efecto_cpm, SUM(peso * efecto_ctr) AS efecto_ctr, SUM(peso * efecto_conversion) AS efecto_conversion FROM k)
SELECT 'TOTAL' AS campaign_name, ROUND((SELECT cpl_previo FROM t),2) AS cpl_previo, ROUND((SELECT cpl_actual FROM t),2) AS cpl_actual,
  ROUND(cambio,1) AS cambio, ROUND(efecto_cpm,1) AS efecto_cpm, ROUND(efecto_ctr,1) AS efecto_ctr, ROUND(efecto_conversion,1) AS efecto_conversion,
  ROUND(cambio - efecto_cpm - efecto_ctr - efecto_conversion,1) AS efecto_mezcla FROM tot
UNION ALL SELECT * FROM (SELECT campaign_name, ROUND(cpl_previo,2), ROUND(cpl_actual,2), ROUND(peso * (efecto_cpm + efecto_ctr + efecto_conversion),1),
  ROUND(peso * efecto_cpm,1), ROUND(peso * efecto_ctr,1), ROUND(peso * efecto_conversion,1), NULL FROM k ORDER BY 4 DESC LIMIT 8)`

// Descomponer el cambio del CPL no es algo que el modelo arme bien: esta la ejecuta el servidor (api/report.ts).
export const CPL_WHY_TITLE = 'Por qué cambió el CPL frente al periodo anterior'

// [pregunta, sql, título, gráfica]
export const VERIFIED = [
  ['cuanto cuesta una matricula por red y programa en la cohorte actual (costo por matricula, madurez)',
    `SELECT COALESCE(networks,'sin pauta') AS red, programa, ROUND(SUM(CASE WHEN atribuible THEN spend END),2) AS gasto, SUM(CASE WHEN atribuible THEN enrollments END) AS matriculas, ROUND(${costSql('costo_por_matricula')},2) AS costo_por_matricula, ROUND(SUM(mature_leads)*100.0/NULLIF(SUM(leads_crm),0),0) AS madurez_pct FROM pauta_crm WHERE date <= :until AND periodo = ${currentPeriod} AND atribuible GROUP BY networks, programa ORDER BY gasto DESC`,
    'Costo por matrícula por red y programa (cohorte actual)', 'bar'],
  ['por que subio el cpl esta semana (cambio del costo por lead: cpm, ctr, conversion y mezcla)', CPL_WHY, CPL_WHY_TITLE, 'table'],
  ['que campaña da leads baratos que no se matriculan (cpl frente a costo por lead calificado)',
    `SELECT campaign_name, ROUND(SUM(spend)/NULLIF(SUM(platform_leads),0),2) AS cpl, ROUND(${costSql('costo_por_calificado')},2) AS costo_por_calificado, SUM(qualified) AS calificados, SUM(enrollments) AS matriculas, ROUND(${RATES.conversion_lead_matricula}*100,2) AS lead_a_matricula_pct FROM pauta_crm WHERE date <= :until AND atribuible GROUP BY campaign_name HAVING SUM(leads_crm) >= 100 ORDER BY lead_a_matricula_pct, cpl IS NULL, cpl`,
    'CPL frente a costo por calificado', 'table'],
  [`donde pongo los proximos 1000 dolares (presupuesto: costo por lead calificado con muestra minima de ${MIN_QUALIFIED})`,
    `SELECT campaign_name, networks AS red, ROUND(${costSql('costo_por_calificado')},2) AS costo_por_calificado, SUM(qualified) AS calificados, SUM(enrollments) AS matriculas, ROUND(SUM(mature_leads)*100.0/NULLIF(SUM(leads_crm),0),0) AS madurez_pct, CASE WHEN SUM(qualified) >= ${MIN_QUALIFIED} THEN 'suficiente' ELSE 'insuficiente' END AS muestra FROM pauta_crm WHERE ${range} AND atribuible GROUP BY campaign_name, networks HAVING SUM(spend) > 0 ORDER BY muestra DESC, costo_por_calificado IS NULL, costo_por_calificado`,
    'Costo por lead calificado por campaña (dónde poner presupuesto)', 'table'],
  ['vamos a ritmo para el cierre (gasto y matriculas frente a meta por semana al cierre)',
    `SELECT semanas_al_cierre, hasta, ROUND(gasto_acumulado,2) AS gasto_acumulado, ROUND(presupuesto_a_la_fecha,2) AS presupuesto_a_la_fecha, matriculas_acumuladas, ROUND(meta_a_la_fecha,0) AS meta_a_la_fecha, meta_matriculas FROM ritmo_cierre WHERE periodo = ${currentPeriod} AND hasta <= :until ORDER BY semanas_al_cierre DESC`,
    'Ritmo hacia el cierre de admisión', 'line'],
  ['que centros no estan contactando a sus leads (tasa de contacto y dias al primer contacto)',
    `SELECT centro, COUNT(*) AS leads, ROUND(SUM(contacted)*100.0/COUNT(*),1) AS tasa_contacto_pct, ROUND(AVG(first_contact_days),1) AS dias_al_primer_contacto FROM crm_leads WHERE ${range} AND date <= date(:until,'-3 day') GROUP BY centro ORDER BY tasa_contacto_pct`,
    'Contacto por centro de apoyo', 'horizontal-bar'],
  ['cuanto del gasto no puedo rastrear (cobertura de trazabilidad por red y motivo)',
    `SELECT networks AS red, rastreo AS motivo, ROUND(SUM(spend),2) AS gasto, ROUND(SUM(spend)*100.0/(SELECT SUM(spend) FROM pauta_crm WHERE ${range}),1) AS pct_del_gasto_total FROM pauta_crm WHERE ${range} AND spend IS NOT NULL GROUP BY networks, rastreo ORDER BY motivo, gasto DESC`,
    'Gasto rastreable y no rastreable por red', 'table'],
  ['cuantos leads no tienen atribucion (cobertura de leads por metodo de cruce)',
    `SELECT match_method, COUNT(*) AS personas, ROUND(COUNT(*)*100.0/(SELECT COUNT(*) FROM crm_leads WHERE ${range}),1) AS pct FROM crm_leads WHERE ${range} GROUP BY match_method ORDER BY personas DESC`,
    'Personas por método de cruce', 'bar'],
  ['postulaciones y matriculas por programa', `SELECT carrera, COUNT(*) AS postulaciones, COUNT(DISTINCT person_id) AS personas, COUNT(enrolled_date) AS matriculas FROM fact_embudo WHERE lead_date BETWEEN :since AND :until GROUP BY carrera ORDER BY matriculas DESC`, 'Postulaciones y matrículas por programa', 'horizontal-bar'],
  ['inversion leads y cpl por red', `SELECT network, SUM(spend) AS spend, SUM(leads) AS leads, ${PAUTA_CPL} AS cpl FROM pauta_diaria WHERE ${range} GROUP BY network ORDER BY spend DESC`, 'Inversión, leads y CPL por red', 'table'],
  ['matriculas por zona', `SELECT zona, COUNT(*) AS leads, SUM(enrolled) AS matriculas FROM crm_leads WHERE ${range} GROUP BY zona ORDER BY zona`, 'Leads y matrículas por zona', 'bar'],
  ['costo por matricula por campaña', `SELECT campaign_name, SUM(spend) AS spend, SUM(enrollments) AS matriculas, ${costSql('costo_por_matricula')} AS costo_por_matricula FROM pauta_crm WHERE ${range} AND atribuible GROUP BY campaign_name ORDER BY costo_por_matricula`, 'Costo por matrícula por campaña', 'table'],
  ['inversion, leads del CRM, matriculas y costo por matricula en total', `SELECT SUM(spend) AS spend, SUM(leads_crm) AS leads_crm, SUM(enrollments) AS matriculas, ${costSql('costo_por_matricula')} AS costo_por_matricula FROM pauta_crm WHERE ${range}`, 'Inversión, leads, matrículas y costo por matrícula', 'table'],
  ['inversion leads del CRM y matriculas por red', `SELECT COALESCE(CASE WHEN instr(networks, ',') THEN 'varias' ELSE networks END, 'sin pauta') AS network, SUM(spend) AS spend, SUM(leads_crm) AS leads_crm, SUM(enrollments) AS matriculas FROM pauta_crm WHERE ${range} GROUP BY 1 ORDER BY spend DESC`, 'Inversión, leads del CRM y matrículas por red', 'table'],
  ['instagram pagado (ubicacion dentro de meta) gasto y leads', `SELECT publisher_platform, SUM(spend) AS spend, SUM(leads) AS leads, SUM(spend)/NULLIF(SUM(leads),0) AS cpl FROM meta_platform_breakdown WHERE ${range} AND publisher_platform = 'instagram' GROUP BY publisher_platform`, 'Instagram pagado dentro de Meta', 'table'],
]

export function documentModel(db) {
  const table = db.prepare('INSERT INTO __bi_tables (name, description, domain) VALUES (?, ?, ?)')
  const column = db.prepare('INSERT INTO __bi_columns (table_name, column_name, description, business_type, role, synonyms) VALUES (?, ?, ?, ?, ?, ?)')
  for (const [name, description, domain, columns] of CATALOG) {
    table.run(name, description, domain)
    for (const [key, type, role, about, synonyms] of columns) column.run(name, key, about, type, role, synonyms)
  }
  const metric = db.prepare('INSERT INTO __bi_metrics (name, description, expression_sql, format) VALUES (?, ?, ?, ?)')
  for (const row of METRIC_ROWS) metric.run(...row)
  const verified = db.prepare('INSERT INTO __bi_verified_queries (question, sql, title, chart) VALUES (?, ?, ?, ?)')
  for (const row of VERIFIED) verified.run(...row)
}
