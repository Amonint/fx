// Modelo común de la interfaz: redes, áreas, rutas y quién ve qué. Sin dependencias del servidor ni de React.
import { DEFAULT_PERIOD } from './period.mjs'

export const NETWORK_NAMES = { meta: 'Meta Ads', google: 'Google Ads', instagram: 'Instagram', tiktok: 'TikTok Ads', linkedin: 'LinkedIn Ads', x: 'X Ads' }

export const AREAS = [
  { id: 'inicio', label: 'Inicio' }, { id: 'tablero', label: 'Tablero' }, { id: 'campanas', label: 'Campañas' },
  { id: 'informes', label: 'Informes' }, { id: 'asistente', label: 'Asistente' },
  { id: 'datos', label: 'Datos' }, { id: 'configuracion', label: 'Configuración' },
]
export const PRIMARY_AREAS = AREAS.filter((a) => !['datos', 'configuracion'].includes(a.id))

// Informes: biblioteca #/informes, plantillas #/informes/plantillas[:/id], envíos #/informes/programados[/nuevo].
export const INFORMES_SECTIONS = [
  { id: 'biblioteca', href: '#/informes', label: 'Biblioteca' },
  { id: 'plantillas', href: '#/informes/plantillas', label: 'Plantillas' },
  { id: 'programados', href: '#/informes/programados', label: 'Envíos programados', admin: true },
]

export const SETTINGS_TABS = [
  { id: 'perfil', label: 'Perfil y región' },
  { id: 'exportacion', label: 'Exportación' },
  { id: 'notificaciones', label: 'Notificaciones' },
  { id: 'conexiones', label: 'Conexiones y credenciales' },
  { id: 'apariencia', label: 'Apariencia' },
]
export const SETTINGS_EXTRA = [
  { id: 'embudo', label: 'Embudo' },
  { id: 'agente', label: 'Agente' },
  { id: 'memorias', label: 'Memorias' },
  { id: 'usuarios', label: 'Usuarios' },
]
const SETTINGS_IDS = new Set([...SETTINGS_TABS, ...SETTINGS_EXTRA].map((t) => t.id))

const LEGACY = {
  panel: ['tablero'], informe: ['informes'], alertas: ['inicio', 'alertas'], comparativa: ['campanas'], reportes: ['campanas'],
  crm: ['campanas', 'embudo'], admisiones: ['campanas', 'embudo'], agente: ['asistente'], conexiones: ['datos', 'fuentes'], sincronizacion: ['datos', 'fuentes'],
  exportar: ['datos', 'exportar'], integraciones: ['datos', 'exportar', 'integraciones'], envios: ['informes', 'programados'],
  plantillas: ['informes', 'plantillas'],
  ajustes: ['configuracion'], 'agente-config': ['configuracion', 'agente'], memorias: ['configuracion', 'memorias'], usuarios: ['configuracion', 'usuarios'],
}

export const HIDDEN_AREAS = [{ id: 'organico', label: 'Orgánico' }]

export const AREA_PERIOD = { tablero: 'academic', campanas: 'last_90d' }

const split = (hash) => {
  const [path, search = ''] = hash.replace(/^#\/?/, '').split('?')
  return { parts: path.split('/').filter(Boolean), params: new URLSearchParams(search) }
}

export function keptAfter(kept, hash) {
  const { area = 'inicio', query } = parseHash(hash)
  const { periodo, since, until, red } = query
  if (periodo && periodo !== AREA_PERIOD[area]) return { periodo, since, until, red }
  return periodo && area !== 'tablero' ? { red } : { ...kept, red }
}

export function canonicalHash(hash, keep = {}) {
  const { parts, params } = split(hash)
  let [area = 'inicio', ...rest] = parts
  if (area === 'reportes') {
    if (NETWORK_NAMES[rest[0]]) params.set('red', rest[0])
    rest = []
  }
  if (area === 'conexiones') rest = []
  if (Object.hasOwn(LEGACY, area)) [area, ...rest] = [...LEGACY[area], ...rest]
  if (area === 'configuracion' && !SETTINGS_IDS.has(rest[0])) rest = ['perfil', ...rest.slice(1)]

  if (area === 'campanas' && ['creatividades', 'audiencia'].includes(rest[0]) && params.get('red') !== 'instagram') rest = ['pauta']
  if (area === 'campanas' && (['organico', 'audiencia'].includes(rest[0]) || params.get('red') === 'instagram')) {
    rest = rest[0] === 'audiencia' ? ['audiencia'] : []
    area = 'organico'
    params.delete('red')
  }
  if (![...AREAS, ...HIDDEN_AREAS].some((a) => a.id === area)) [area, rest] = ['inicio', []]
  if (!params.has('periodo') && keep.periodo && area !== 'tablero') {
    for (const key of ['periodo', 'since', 'until']) if (keep[key]) params.set(key, keep[key])
  } else if (!params.has('periodo') && AREA_PERIOD[area]) {
    params.set('periodo', AREA_PERIOD[area])
  }
  if (params.get('red') === 'todas') params.delete('red')
  else if (!params.has('red') && keep.red) params.set('red', keep.red)
  const search = params.toString().replaceAll('%2C', ',')
  return `#/${[area, ...rest].join('/')}${search ? `?${search}` : ''}`
}

export function parseHash(hash) {
  const { parts: [area = 'inicio', section, sub], params } = split(hash)
  return { area, section, sub, query: Object.fromEntries(params) }
}

export function periodQuery({ periodo = DEFAULT_PERIOD, since, until } = {}) {
  return `?${new URLSearchParams(periodo === 'custom' ? { periodo, since: since ?? '', until: until ?? '' } : { periodo })}`
}

export function blockedReason(user, { area, section, sub, query }) {
  if (user?.role !== 'viewer') return false
  const admin = (area === 'datos' && (!section || section === 'fuentes' || sub === 'integraciones'))
    || (area === 'informes' && section === 'programados')
    || (area === 'configuracion' && (section === 'agente' || section === 'usuarios'))
  if (admin) return 'Esta sección es solo para administradores.'
  return area === 'campanas' && NETWORK_NAMES[query.red] !== undefined && !user.scopes.some((s) => s.network === query.red) && 'No tienes permiso para ver esta red.'
}
