// Planes propuestos a la espera de aprobación. Cada uno sirve una vez, para su usuario y su pregunta.
import { randomUUID } from 'node:crypto'

// ponytail: en memoria (se pierden al reiniciar y no sirven con varios procesos); si hace falta, a appStore.
const plans = (globalThis.__biPlans ??= new Map())

export function proposePlan(entry) {
  if (plans.size >= 500) plans.delete(plans.keys().next().value)
  const id = randomUUID()
  plans.set(id, entry)
  return id
}

export function takePlan(id, { userId, prompt }) {
  const entry = plans.get(id)
  if (!entry || entry.userId !== userId || entry.prompt !== prompt) return null
  plans.delete(id)
  return entry.plan
}
