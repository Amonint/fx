// Desglose ortogonal aplicado al nodo actual. ?dim=edad|plataforma|centro|programa
import type { APIRoute } from 'astro'
import { dimension } from '../../lib/drilldown.mjs'

export const GET: APIRoute = ({ url }) => {
  const q = Object.fromEntries(url.searchParams)
  try { return Response.json(dimension(q.dim ?? '', q)) } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
}
