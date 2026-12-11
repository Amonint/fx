import { ecuadorToday } from './today.mjs'

export const EXPORT_LEVELS = [
  { value: 'campaign', label: 'Por campaña' },
  { value: 'adset', label: 'Por conjunto de anuncios' },
  { value: 'ad', label: 'Por anuncio' },
]

export const EXPORT_FIELDS = [
  { key: 'impressions', label: 'Impresiones', description: 'Veces que se mostró el anuncio', column: 'impressions', agg: 'SUM' },
  { key: 'reach', label: 'Alcance', description: 'Personas únicas que lo vieron', column: 'reach', agg: 'SUM' },
  { key: 'clicks', label: 'Clics', description: 'Clics totales', column: 'clicks', agg: 'SUM' },
  { key: 'spend', label: 'Inversión', description: 'Gasto en USD', column: 'spend', agg: 'SUM' },
  { key: 'leads', label: 'Leads', description: 'Formularios/leads generados', column: 'leads', agg: 'SUM' },
  { key: 'conversions', label: 'Conversiones', description: 'Conversiones atribuidas', column: 'conversions', agg: 'SUM' },
  { key: 'frequency', label: 'Frecuencia', description: 'Veces promedio que cada persona lo vio', column: 'frequency', agg: 'RATIO' },
  { key: 'ctr', label: 'CTR', description: 'Clics / Impresiones', column: 'ctr', agg: 'RATIO' },
  { key: 'cpc', label: 'CPC', description: 'Costo por clic', column: 'cpc', agg: 'RATIO' },
  { key: 'cpm', label: 'CPM', description: 'Costo por mil impresiones', column: 'cpm', agg: 'RATIO' },
  { key: 'target_cpl', label: 'CPL objetivo', description: 'Costo por lead que se fijó como meta', column: 'target_cpl', agg: 'AVG' },
  { key: 'conversations_started', label: 'Conversaciones iniciadas', description: 'Chats de Messenger/WhatsApp iniciados', column: 'conversations_started', agg: 'SUM' },
  { key: 'first_replies', label: 'Primeras respuestas', description: 'Veces que el negocio respondió por primera vez', column: 'first_replies', agg: 'SUM' },
  { key: 'conversations_replied', label: 'Conversaciones respondidas', description: 'Chats que tuvieron respuesta del negocio', column: 'conversations_replied', agg: 'SUM' },
  { key: 'inline_link_clicks', label: 'Clics en el enlace', description: 'Campo real de Ads Insights (actions: link_click)', column: 'inline_link_clicks', agg: 'SUM' },
  { key: 'post_engagement', label: 'Interacciones con la publicación', description: 'Campo real de Ads Insights (actions: post_engagement/page_engagement)', column: 'post_engagement', agg: 'SUM' },
  { key: 'video_views', label: 'Reproducciones de video', description: 'Campo real de Ads Insights (actions: video_view)', column: 'video_views', agg: 'SUM' },
]

export const EXPORT_BREAKDOWNS = [
  { value: 'none', label: 'Sin desagregar' },
  { value: 'age_gender', label: 'Edad y género' },
  { value: 'country', label: 'País' },
  { value: 'platform', label: 'Dispositivo y plataforma' },
]

// Campos que cada desglose trae en su propia tabla; el resto no se puede desagregar sin repetir el total del anuncio.
export const BREAKDOWN_FIELDS = {
  age_gender: ['impressions', 'clicks', 'reach', 'leads'],
  country: ['impressions', 'clicks', 'spend', 'reach', 'leads'],
  platform: ['impressions', 'clicks', 'spend', 'leads'],
}

export const DATE_PRESETS = [
  { value: 'today', label: 'Hoy' },
  { value: 'last_7d', label: 'Últimos 7 días' },
  { value: 'last_30d', label: 'Último mes' },
  { value: 'last_90d', label: 'Últimos 3 meses' },
  { value: 'last_6m', label: 'Últimos 6 meses' },
  { value: 'maximum', label: 'Todo el histórico' },
  { value: 'custom', label: 'Rango personalizado' },
]

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/
const isDay = (s) => ISO_DAY.test(s ?? '') && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s

// Las fechas las calcula el código, nunca el modelo. Los rangos son inclusivos y «últimos N días» son días cerrados:
// «últimos 7 días» son los 7 que terminan ayer en Ecuador.
export function resolveDatePreset(preset, { since, until } = {}, now = new Date()) {
  if (preset === 'custom') {
    if (!isDay(since) || !isDay(until) || since > until) throw new Error('Rango de fechas inválido (usa AAAA-MM-DD, desde <= hasta).')
    return { since, until }
  }
  const [y, mo, d0] = ecuadorToday(now).split('-').map(Number)
  const day = (offset) => new Date(Date.UTC(y, mo - 1, d0 + offset)).toISOString().slice(0, 10)
  const month = (m, d) => new Date(Date.UTC(y, mo - 1 + m, d)).toISOString().slice(0, 10)
  if (preset === 'yesterday') return { since: day(-1), until: day(-1) }
  if (preset === 'this_month') return { since: month(0, 1), until: day(0) }
  if (preset === 'last_month') return { since: month(-1, 1), until: month(0, 0) }
  if (preset === 'maximum') return { since: '1970-01-01', until: day(0) }
  const length = { today: 1, last_7d: 7, last_30d: 30, last_90d: 90, last_6m: 182 }[preset]
  if (!length) throw new Error(`Periodo desconocido: ${preset}`)
  if (preset === 'today') return { since: day(0), until: day(0) }
  return { since: day(-length), until: day(-1) }
}

export const PERIOD_PRESETS = ['today', 'yesterday', 'last_7d', 'last_30d', 'last_90d', 'last_6m', 'this_month', 'last_month', 'maximum', 'custom']
