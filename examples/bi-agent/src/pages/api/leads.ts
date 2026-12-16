// Leads seudonimizados de un nodo de la jerarquía, paginados. Nunca trae nombre, correo ni teléfono.
import type { APIRoute } from 'astro'
import { leads } from '../../lib/drilldown.mjs'

export const GET: APIRoute = ({ url }) => {
  try { return Response.json(leads(Object.fromEntries(url.searchParams))) } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
}
