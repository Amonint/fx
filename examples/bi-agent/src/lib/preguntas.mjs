// Preguntas sugeridas por área del producto (?desde=). Configuración: se editan aquí, no en los componentes.
export const SUGGESTED = {
  panel: ['¿Vamos a ritmo para el cierre?', '¿Cuánto del gasto no puedo rastrear?', '¿Dónde pongo los próximos 1000 dólares?'],
  campanas: ['¿Qué campaña da leads baratos que no avanzan a la etapa final?', '¿Por qué subió el CPL esta semana?', '¿Qué anuncios superan la meta de CPL en más de 30%?'],
  embudo: ['¿Qué centros no están contactando a sus leads?', '¿En qué etapa se caen más los leads?'],
  datos: ['¿Cuánto del gasto no puedo rastrear?', '¿Qué campañas de pauta no tienen leads en el CRM?'],
  default: ['¿Qué anuncios superan la meta de CPL en más de 30%?', '¿Cuál es el CPL por país?', '¿Qué combinación de edad y género tiene mejor CTR?'],
}
export const suggestionsFor = (area) => SUGGESTED[area] ?? SUGGESTED.default
