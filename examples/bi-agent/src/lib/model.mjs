// Modelo común de la interfaz: redes, áreas, rutas y quién ve qué. Sin dependencias del servidor ni de React.
import { DEFAULT_PERIOD } from './period.mjs'

export const NETWORK_NAMES = { meta: 'Meta Ads', google: 'Google Ads', instagram: 'Instagram', tiktok: 'TikTok Ads', linkedin: 'LinkedIn Ads', x: 'X Ads' }

export const AREAS = [
  { id: 'panel', label: 'Panel' }, { id: 'campanas', label: 'Campañas' },
  { id: 'asistente', label: 'Asistente' }, { id: 'datos', label: 'Datos' }, { id: 'ajustes', label: 'Ajustes' },
]

// Rutas anteriores a las cinco áreas: [área, sección, subsección]. Lo que sigue a la ruta antigua se conserva.
const LEGACY = {
  inicio: ['panel'], informe: ['panel', 'informe'], alertas: ['campanas', 'alertas'], comparativa: ['campanas'], reportes: ['campanas'],
  crm: ['campanas', 'embudo'], admisiones: ['campanas', 'embudo'], agente: ['asistente'], conexiones: ['datos', 'fuentes'], sincronizacion: ['datos', 'fuentes'],
  exportar: ['datos', 'exportar'], integraciones: ['datos', 'exportar', 'integraciones'], envios: ['datos', 'envios'],
  configuracion: ['ajustes'], 'agente-config': ['ajustes', 'agente'], memorias: ['ajustes', 'memorias'], usuarios: ['ajustes', 'usuarios'],
}

// Áreas válidas que no van en la navegación: se llega a ellas desde un enlace (Orgánico, desde Datos › Fuentes).
export const HIDDEN_AREAS = [{ id: 'organico', label: 'Orgánico' }]

export const AREA_PERIOD = { panel: 'academic', campanas: 'last_90d' }

const split = (hash) => {
  const [path, search = ''] = hash.replace(/^#\/?/, '').split('?')
  return { parts: path.split('/').filter(Boolean), params: new URLSearchParams(search) }
}

// Qué periodo y red se recuerdan tras visitar `hash`. El periodo propio de un área no cuenta como elegido: lo escribe la app.
export function keptAfter(kept, hash) {
  const { area = 'panel', query } = parseHash(hash)
  const { periodo, since, until, red } = query
  if (periodo && periodo !== AREA_PERIOD[area]) return { periodo, since, until, red }
  // Volver al periodo propio de Campañas olvida el elegido; abrir el Panel no lo toca.
  return periodo && area !== 'panel' ? { red } : { ...kept, red }
}

// Devuelve el hash definitivo. `keep` es el último periodo y red vistos: se añaden a los enlaces que no los traen.
// `red=todas` quita el filtro de red.
export function canonicalHash(hash, keep = {}) {
  const { parts, params } = split(hash)
  let [area = 'panel', ...rest] = parts
  if (area === 'reportes') {
    if (NETWORK_NAMES[rest[0]]) params.set('red', rest[0])
    rest = []
  }
  if (area === 'conexiones') rest = []
  if (area === 'configuracion' && rest[0] === 'conexiones') [area, rest] = ['conexiones', []]
  if (Object.hasOwn(LEGACY, area)) [area, ...rest] = [...LEGACY[area], ...rest]
  // Las vistas por red de Campañas se unificaron en «pauta»; Instagram (red=instagram) conserva Orgánico y su audiencia.
  if (area === 'campanas' && ['creatividades', 'audiencia'].includes(rest[0]) && params.get('red') !== 'instagram') rest = ['pauta']
  // Orgánico (Instagram) salió de Campañas: ya no es pauta.
  if (area === 'campanas' && (['organico', 'audiencia'].includes(rest[0]) || params.get('red') === 'instagram')) {
    rest = rest[0] === 'audiencia' ? ['audiencia'] : []
    area = 'organico'
    params.delete('red')
  }
  if (![...AREAS, ...HIDDEN_AREAS].some((a) => a.id === area)) [area, rest] = ['panel', []]
  // El Panel siempre abre con su periodo (el académico) salvo que el enlace traiga otro: el periodo elegido en otras áreas no lo cambia.
  if (!params.has('periodo') && keep.periodo && area !== 'panel') {
    for (const key of ['periodo', 'since', 'until']) if (keep[key]) params.set(key, keep[key])
  } else if (!params.has('periodo') && AREA_PERIOD[area]) {
    // Sin periodo elegido, cada área abre con el suyo: el académico en el Panel y 90 días en Campañas.
    params.set('periodo', AREA_PERIOD[area])
  }
  if (params.get('red') === 'todas') params.delete('red')
  else if (!params.has('red') && keep.red) params.set('red', keep.red)
  const search = params.toString().replaceAll('%2C', ',')
  return `#/${[area, ...rest].join('/')}${search ? `?${search}` : ''}`
}

// Espera un hash ya canónico.
export function parseHash(hash) {
  const { parts: [area = 'panel', section, sub], params } = split(hash)
  return { area, section, sub, query: Object.fromEntries(params) }
}

// Consulta de periodo para /api/overview y para enlaces que lo conserven.
export function periodQuery({ periodo = DEFAULT_PERIOD, since, until } = {}) {
  return `?${new URLSearchParams(periodo === 'custom' ? { periodo, since: since ?? '', until: until ?? '' } : { periodo })}`
}

// El servidor es quien niega los datos; esto solo evita mostrar pantallas que no cargarían.
export function blockedReason(user, { area, section, sub, query }) {
  if (user?.role !== 'viewer') return false
  const admin = (area === 'datos' && (!section || section === 'fuentes' || section === 'envios' || sub === 'integraciones'))
    || (area === 'ajustes' && (section === 'agente' || section === 'usuarios'))
  if (admin) return 'Esta sección es solo para administradores.'
  return area === 'campanas' && NETWORK_NAMES[query.red] !== undefined && !user.scopes.some((s) => s.network === query.red) && 'No tienes permiso para ver esta red.'
}
