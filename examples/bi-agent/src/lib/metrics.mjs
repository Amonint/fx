// Única definición de las métricas de ratio. Dashboard, chat y exportación usan estas expresiones:
// siempre cociente de sumas, nunca el promedio de ratios diarios.
export const METRICS = {
  ctr: 'SUM(clicks)*100.0/NULLIF(SUM(impressions),0)', // porcentaje
  cpc: 'SUM(spend)/NULLIF(SUM(clicks),0)',
  cpm: 'SUM(spend)*1000.0/NULLIF(SUM(impressions),0)',
  cpl: 'SUM(spend)/NULLIF(SUM(leads),0)',
  frequency: 'SUM(impressions)*1.0/NULLIF(SUM(reach),0)',
}

// CPL entre redes: X Ads no reporta leads (leads NULL); su inversión no puede inflar el costo por lead.
export const PAUTA_CPL = 'SUM(CASE WHEN leads IS NOT NULL THEN spend END)/NULLIF(SUM(leads),0)'

// La misma expresión con las columnas prefijadas por el alias de una tabla (ej. 'i.').
export const metricSql = (name, prefix = '') => METRICS[name].replace(/\((spend|clicks|impressions|leads|reach)\)/g, `(${prefix}$1)`)
