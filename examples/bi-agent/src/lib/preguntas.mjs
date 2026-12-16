// Preguntas sugeridas por área del producto (?desde=). Configuración: se editan aquí, no en los componentes.
export const SUGGESTED = {
  inicio: ['¿Por qué subió el costo por calificado?', '¿Vamos a ritmo hacia la meta?', '¿Qué campaña trae contactos baratos que no avanzan?'],
  tablero: ['¿Vamos a ritmo hacia la meta?', '¿Qué canal gasta de más contra el plan?', '¿Dónde rinde mejor el próximo presupuesto?'],
  panel: ['¿Vamos a ritmo hacia la meta?', '¿Qué canal gasta de más contra el plan?', '¿Dónde rinde mejor el próximo presupuesto?'],
  campanas: ['¿Qué campaña da contactos baratos que no avanzan a conversión?', '¿Por qué subió el CPL esta semana?', '¿Qué anuncios superan la meta de CPL en más de 30%?'],
  embudo: ['¿En qué etapa se caen más las personas?', '¿Qué equipos no están contactando a tiempo?'],
  datos: ['¿Qué porcentaje del gasto no tiene persona en el CRM?', '¿Qué campañas de pauta no tienen contactos en el CRM?'],
  default: ['¿Qué anuncios superan la meta de CPL en más de 30%?', '¿Cuál es el CPL por país?', '¿Qué combinación de edad y género tiene mejor CTR?'],
}
export const suggestionsFor = (area) => SUGGESTED[area] ?? SUGGESTED.default
