// El cálculo de fechas vive en period.mjs.
export { resolveDatePreset } from './period.mjs'

export const EXPORT_LEVELS = [
  { value: 'campaign', label: 'Por campaña' },
  { value: 'adset', label: 'Por conjunto de anuncios' },
  { value: 'ad', label: 'Por anuncio' },
]

export const EXPORT_FIELDS = [
  { key: 'impressions', label: 'Impresiones', description: 'Veces que se mostró el anuncio', column: 'impressions', agg: 'SUM' },
  { key: 'reach', label: 'Alcance', description: 'Personas únicas que lo vieron', column: 'reach', agg: 'SUM' },
  { key: 'clicks', label: 'Clics', description: 'Clics totales', column: 'clicks', agg: 'SUM' },
  { key: 'spend', label: 'Inversión', description: 'Gasto en US$', column: 'spend', agg: 'SUM' },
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

export const PERIOD_PRESETS = ['today', 'yesterday', 'last_7d', 'last_30d', 'last_90d', 'last_6m', 'this_month', 'last_month', 'maximum', 'custom']
