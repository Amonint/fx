// Configuración de la universidad de DEMOSTRACIÓN. Todo lo marcado [S] es un supuesto que debe confirmar
// la universidad (ver docs/modelo-datos.md). Cambiar un valor aquí cambia datos, métricas y respuestas.

// [S] Atribución: último contacto pagado antes de crear la postulación, dentro de esta ventana.
export const ATTRIBUTION_WINDOW_DAYS = 90
// [S] Una cohorte con menos días que estos todavía puede matricular: sus costos por matrícula son provisionales.
export const MATURITY_DAYS = 45
// [S] Muestra mínima para recomendar presupuesto sobre el costo por lead calificado.
export const MIN_QUALIFIED = 30
// [S] Registros que no son leads: pruebas, personal y spam.
export const INVALID_EMAIL = /(@prueba\.example|@utpl\.example|\+test@)/i

// [S] Valores de HubSpot que significan cada etapa. Cada universidad cambia sus etapas: aquí se mapean.
export const PIPELINE = 'admisiones'
export const DEAL_STAGES = ['inquiry', 'application_started', 'application_submitted', 'admitted', 'closedwon', 'closedlost']
export const STAGE_OF = { applied: 'application_submitted', admitted: 'admitted', enrolled: 'closedwon', lost: 'closedlost' }
export const CONTACTED_STATUS = ['CONNECTED', 'OPEN_DEAL', 'UNQUALIFIED', 'BAD_TIMING']
export const QUALIFIED_LIFECYCLE = ['marketingqualifiedlead', 'salesqualifiedlead', 'opportunity', 'customer']

// [S] Cierres de admisión: abril y octubre. El periodo va del día siguiente al cierre anterior hasta su cierre.
// metaMatriculas y presupuesto son las metas institucionales de cada periodo, también [S].
export const PERIOD_GOALS = { A: { metaMatriculas: 550, presupuesto: 560000 }, B: { metaMatriculas: 500, presupuesto: 520000 } }
export function periodFor(iso) {
  const year = Number(iso.slice(0, 4)), md = iso.slice(5)
  if (md <= '04-15') return { periodo: `${year}A`, apertura: `${year - 1}-10-16`, cierre: `${year}-04-15`, ...PERIOD_GOALS.A }
  if (md <= '10-15') return { periodo: `${year}B`, apertura: `${year}-04-16`, cierre: `${year}-10-15`, ...PERIOD_GOALS.B }
  return { periodo: `${year + 1}A`, apertura: `${year}-10-16`, cierre: `${year + 1}-04-15`, ...PERIOD_GOALS.A }
}

// [S] Centros de apoyo con su ciudad y zona. La zonificación real está pendiente de confirmar.
export const CENTERS = [
  ['Centro Ibarra', 'Ibarra', 1, 3], ['Centro Esmeraldas', 'Esmeraldas', 1, 2], ['Centro Quito', 'Quito', 2, 14], ['Centro Tena', 'Tena', 2, 1],
  ['Centro Ambato', 'Ambato', 3, 4], ['Centro Riobamba', 'Riobamba', 3, 3], ['Centro Portoviejo', 'Portoviejo', 4, 4], ['Centro Santo Domingo', 'Santo Domingo', 4, 3],
  ['Centro Guayaquil', 'Guayaquil', 5, 11], ['Centro Babahoyo', 'Babahoyo', 5, 2], ['Centro Cuenca', 'Cuenca', 6, 6], ['Centro Macas', 'Macas', 6, 1],
  ['Centro Loja', 'Loja', 7, 7], ['Centro Machala', 'Machala', 7, 4],
].map(([centro, ciudad, zona, weight]) => ({ centro, ciudad, zona, weight }))

const program = (id, programa, nivel, modalidad, facultad) => ({ id, programa, nivel, modalidad, facultad })
export const PROGRAMS = [
  program('adm', 'Administración de Empresas', 'grado', 'distancia', 'Ciencias Económicas'),
  program('der', 'Derecho', 'grado', 'distancia', 'Ciencias Jurídicas'),
  program('psi', 'Psicología', 'grado', 'distancia', 'Ciencias de la Salud'),
  program('con', 'Contabilidad y Auditoría', 'grado', 'distancia', 'Ciencias Económicas'),
  program('ti', 'Tecnologías de la Información', 'grado', 'distancia', 'Ingenierías'),
  program('edu', 'Educación Básica', 'grado', 'distancia', 'Ciencias Sociales y Educación'),
  program('medu', 'Maestría en Educación', 'posgrado', 'en línea', 'Ciencias Sociales y Educación'),
  program('mba', 'Maestría en Gestión Empresarial', 'posgrado', 'en línea', 'Ciencias Económicas'),
  program('mder', 'Maestría en Derecho', 'posgrado', 'en línea', 'Ciencias Jurídicas'),
]
export const programById = (id) => PROGRAMS.find((p) => p.id === id)

// Tabla de mapeo de campañas CRM y anuncios (dim_campaign). `programa` null: campaña genérica; el programa sale
// del interés declarado del lead. `geo` es un centro o 'nacional'.
const campaign = (nivel, programa, objetivo, rol, geo = 'nacional') => ({ nivel, programa, objetivo, rol, geo })
export const CAMPAIGN_MAP = {
  'MKT MEL 2026-1 POSGRADOS': campaign('posgrado', null, 'leads', 'prospección'),
  'MKT MAD 2026-1 PREGRADO': campaign('grado', null, 'leads', 'prospección'),
  'MKT MEL 2026-1 HOMOLOGACION': campaign('grado', null, 'leads', 'homologación'),
  'MKT MEL 2026-1 ADMISIONES': campaign('grado', null, 'tráfico', 'prospección'),
  'MKT MEL 2026-1 ALCANCE': campaign('grado', null, 'alcance', 'marca'),
  'MKT MAD 2026-1 MARCA': campaign('grado', null, 'video', 'marca'),
  'MKT MEL 2026-1 EDUCACION CONTINUA 2': campaign('posgrado', 'mba', 'leads', 'prospección'),
  'MKT MEL 2026-1 WEBINAR 4': campaign('posgrado', 'medu', 'leads', 'nutrición'),
  'MKT MAD 2027-1 BUSQUEDA DERECHO': campaign('grado', 'der', 'leads', 'búsqueda'),
  'MKT MEL 2027-1 BUSQUEDA MAESTRIA EDUCACION': campaign('posgrado', 'medu', 'leads', 'búsqueda'),
  'MKT MAD 2027-1 DISPLAY SORTEO BECAS': campaign('grado', null, 'leads', 'prospección'),
}
// Campañas sin pareja a propósito: MARCA no captura leads; las otras solo existen en el CRM.
export const NOT_IN_CRM = new Set(['MKT MAD 2026-1 MARCA'])
export const CRM_ONLY_CAMPAIGNS = ['MKT MEL 2026-1 HOMOLOGACIÓN', 'MKT MAD 2025-2 REFERIDOS', 'MKT MEL 2026-1 FERIA LOJA']

// Las cuatro historias sembradas.
export const STORIES = {
  cheapLead: 'MKT MAD 2027-1 DISPLAY SORTEO BECAS', // lead barato que casi no matricula
  ctrDrop: { campaign: 'MKT MAD 2026-1 PREGRADO', days: 7, factor: 0.45 }, // el CPL sube porque cae el CTR
  trackingOutage: { campaign: 'MKT MEL 2027-1 BUSQUEDA MAESTRIA EDUCACION', days: 6, factor: 0.04 }, // clics estables, casi sin leads
  silentCenter: 'Centro Guayaquil', // no contacta a sus leads
}

// Campañas de HubSpot (correo, WhatsApp, eventos, asesores): no tienen gasto en redes. Datos de demostración.
export const CRM_CAMPAIGNS = [
  { id: 'crm-correo-bienvenida', name: 'Correo de bienvenida', channel: 'correo', type: 'nutrición', nivel: null },
  { id: 'crm-correo-becas', name: 'Correo de becas y financiamiento', channel: 'correo', type: 'nutrición', nivel: 'grado' },
  { id: 'crm-wa-posgrado', name: 'Secuencia de WhatsApp para posgrado', channel: 'whatsapp', type: 'secuencia', nivel: 'posgrado' },
  { id: 'crm-wa-grado', name: 'Secuencia de WhatsApp para grado', channel: 'whatsapp', type: 'secuencia', nivel: 'grado' },
  { id: 'crm-asesor-seguimiento', name: 'Seguimiento de asesor', channel: 'asesor', type: 'seguimiento', nivel: null },
  { id: 'crm-webinar-posgrado', name: 'Webinar de posgrados', channel: 'evento', type: 'evento', nivel: 'posgrado' },
  { id: 'crm-feria-presencial', name: 'Feria presencial de carreras', channel: 'evento', type: 'evento', nivel: 'grado' },
]
export const ADVISORS = ['Carolina Mena', 'Diego Paredes', 'Lucía Andrade', 'Marcelo Vera', 'Sofía Cedeño', 'Patricio Naranjo']
export const LOSS_REASONS = ['No contesta', 'Eligió otra universidad', 'Motivo económico', 'Horario incompatible', 'Programa no ofrecido']
export const FORMS = ['Formulario de la página de destino', 'Formulario instantáneo de la red', 'Formulario de beca']

// Etiquetas que ve la interfaz: la métrica final del embudo y el nombre de cada etapa vienen de aquí, no de los componentes.
export const LABELS = {
  final: { plural: 'Matrículas', singular: 'matrícula', perPerson: 'Costo por matrícula' },
  stages: { leads: 'Leads', contacted: 'Contactados', qualified: 'Calificados', applied: 'Postulantes', admitted: 'Admitidos', enrolled: 'Matriculados' },
}

// Metas de la métrica final por dimensión (tabla dim_meta). `column` es una columna de crm_leads; `shares` reparte la meta
// institucional de cada periodo entre los valores. Agregar una dimensión es agregar una entrada.
const levelShare = { grado: 0.8, posgrado: 0.2 }
const byLevel = (nivel) => PROGRAMS.filter((p) => p.nivel === nivel)
export const GOAL_DIMENSIONS = {
  nivel: { label: 'Nivel', column: 'nivel', shares: levelShare },
  carrera: { label: 'Programa', column: 'carrera', shares: Object.fromEntries(PROGRAMS.map((p) => [p.programa, levelShare[p.nivel] / byLevel(p.nivel).length])) },
}
