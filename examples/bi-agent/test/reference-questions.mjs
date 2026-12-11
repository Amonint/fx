// Preguntas de referencia: [pregunta, periodo, SQL verificado]. El resultado esperado vive en el test.
import { METRICS, PAUTA_CPL } from '../src/lib/metrics.mjs'

const period = 'date BETWEEN :since AND :until'

export const QUESTIONS = [
  ['¿Cuánto invertimos por red en los últimos 30 días?', 'last_30d', `SELECT network, ROUND(SUM(spend),2) AS spend FROM pauta_diaria WHERE ${period} GROUP BY network ORDER BY network`],
  ['¿Cuántos leads generó cada red en los últimos 7 días?', 'last_7d', `SELECT network, SUM(leads) AS leads FROM pauta_diaria WHERE ${period} GROUP BY network ORDER BY network`],
  ['¿Cuál es el costo por lead entre redes en los últimos 30 días?', 'last_30d', `SELECT ROUND(${PAUTA_CPL},4) AS cpl FROM pauta_diaria WHERE ${period}`],
  ['¿Cuál es el CTR de cada red en los últimos 30 días?', 'last_30d', `SELECT network, ROUND(${METRICS.ctr},4) AS ctr FROM pauta_diaria WHERE ${period} GROUP BY network ORDER BY network`],
  ['¿Cuál es el CPC de cada red en los últimos 90 días?', 'last_90d', `SELECT network, ROUND(${METRICS.cpc},4) AS cpc FROM pauta_diaria WHERE ${period} GROUP BY network ORDER BY network`],
  ['¿Cuál es el CPM por campaña de Meta en los últimos 7 días?', 'last_7d', `SELECT campaign_name, ROUND(${METRICS.cpm},4) AS cpm FROM pauta_diaria WHERE ${period} AND network = 'meta' GROUP BY campaign_name ORDER BY campaign_name`],
  ['¿Cuántos días de datos hay en los últimos 7 días?', 'last_7d', `SELECT COUNT(DISTINCT date) AS dias FROM pauta_diaria WHERE ${period}`],
  ['¿Qué campaña de Meta tiene el CPL más alto en los últimos 30 días?', 'last_30d', `SELECT campaign_name, ROUND(${METRICS.cpl},4) AS cpl FROM meta_ad_insights WHERE ${period} GROUP BY campaign_name ORDER BY cpl DESC LIMIT 1`],
  ['¿Cuáles son las 3 campañas con más inversión en los últimos 90 días?', 'last_90d', `SELECT campaign_name, ROUND(SUM(spend),2) AS spend FROM pauta_diaria WHERE ${period} GROUP BY campaign_name ORDER BY spend DESC LIMIT 3`],
  ['¿Cuántos leads y matrículas entraron al CRM en los últimos 90 días?', 'last_90d', `SELECT COUNT(*) AS leads, SUM(estado = 'matriculado') AS matriculas FROM crm_leads WHERE ${period}`],
  ['¿Cuántas matrículas hay por zona en los últimos 90 días?', 'last_90d', `SELECT zona, SUM(estado = 'matriculado') AS matriculas FROM crm_leads WHERE ${period} GROUP BY zona ORDER BY zona`],
  ['¿Qué 3 carreras tienen más matrículas?', 'maximum', `SELECT carrera, SUM(estado = 'matriculado') AS matriculas FROM crm_leads WHERE ${period} GROUP BY carrera ORDER BY matriculas DESC, carrera LIMIT 3`],
  ['¿Cómo está el embudo del CRM en los últimos 30 días?', 'last_30d', `SELECT estado, COUNT(*) AS leads FROM crm_leads WHERE ${period} GROUP BY estado ORDER BY estado`],
  ['¿Cuál es el costo por matrícula de las campañas de Meta en los últimos 90 días?', 'last_90d', `WITH p AS (SELECT campaign_name, SUM(spend) AS spend FROM pauta_diaria WHERE ${period} AND network = 'meta' GROUP BY campaign_name), c AS (SELECT campaign_name, SUM(estado = 'matriculado') AS matriculas FROM crm_leads WHERE ${period} GROUP BY campaign_name) SELECT p.campaign_name, ROUND(p.spend / NULLIF(c.matriculas,0),2) AS costo FROM p JOIN c ON c.campaign_name = p.campaign_name ORDER BY p.campaign_name`],
  ['¿Qué campañas del CRM no tienen pauta?', null, 'SELECT DISTINCT campaign_name FROM crm_leads WHERE campaign_name NOT IN (SELECT campaign_name FROM pauta_diaria) ORDER BY campaign_name'],
  ['¿Qué campañas pautadas no tienen registros en el CRM?', null, "SELECT DISTINCT campaign_name FROM pauta_diaria WHERE campaign_name NOT IN (SELECT campaign_name FROM crm_leads) AND network IN ('meta','tiktok') ORDER BY campaign_name"],
  ['¿Cuántas ciudades hay por zona en el CRM?', null, 'SELECT zona, COUNT(DISTINCT ciudad) AS ciudades FROM crm_leads GROUP BY zona ORDER BY zona'],
]
