// Única definición de cada métrica. Panel, agente, alertas, CRM y exportación usan estas expresiones:
// siempre cociente de sumas, nunca el promedio de ratios diarios. Documentadas en docs/modelo-datos.md.
export const METRICS = {
  ctr: 'SUM(clicks)*100.0/NULLIF(SUM(impressions),0)', // porcentaje
  cpc: 'SUM(spend)/NULLIF(SUM(clicks),0)',
  cpm: 'SUM(spend)*1000.0/NULLIF(SUM(impressions),0)',
  cpl: 'SUM(spend)/NULLIF(SUM(leads),0)',
  frequency: 'SUM(impressions)*1.0/NULLIF(SUM(reach),0)',
}

// CPL entre redes: X Ads no reporta leads (leads NULL); su inversión no puede inflar el costo por lead.
export const PAUTA_CPL = 'SUM(CASE WHEN leads IS NOT NULL THEN spend END)/NULLIF(SUM(leads),0)'

// Métricas de cohorte, sobre pauta_crm. Los costos usan solo campañas atribuibles (con gasto y con leads en el
// CRM): mezclar las demás los falsearía. [nombre]: columna del denominador.
export const COSTS = { costo_por_lead_crm: 'leads_crm', costo_por_calificado: 'qualified', costo_por_postulante: 'applicants', costo_por_matricula: 'enrollments' }
export const costSql = (name) => `SUM(CASE WHEN atribuible THEN spend END)/NULLIF(SUM(CASE WHEN atribuible THEN ${COSTS[name]} END),0)`
export const RATES = {
  conversion_clic_lead: 'SUM(CASE WHEN platform_leads IS NOT NULL THEN platform_leads END)*1.0/NULLIF(SUM(CASE WHEN platform_leads IS NOT NULL THEN clicks END),0)',
  conversion_lead_matricula: 'SUM(enrollments)*1.0/NULLIF(SUM(leads_crm),0)',
  tasa_contacto: 'SUM(contacted)*1.0/NULLIF(SUM(leads_crm),0)',
  cobertura_gasto: 'SUM(CASE WHEN atribuible THEN spend END)*1.0/NULLIF(SUM(spend),0)',
}

// El mismo costo sobre filas ya agregadas por campaña ({spend, atribuible, <denominador>}).
export function cost(rows, key) {
  let spend = 0, count = 0
  for (const r of rows) if (r.atribuible) { spend += r.spend ?? 0; count += r[key] ?? 0 }
  return count ? spend / count : null
}

// La misma expresión con las columnas prefijadas por el alias de una tabla (ej. 'i.').
export const metricSql = (name, prefix = '') => METRICS[name].replace(/\((spend|clicks|impressions|leads|reach)\)/g, `(${prefix}$1)`)
