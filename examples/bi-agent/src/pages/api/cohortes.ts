// Matriz de cohortes por mes de ingreso y motivos de pérdida.
import type { APIRoute } from 'astro'
import { cohortes } from '../../lib/cohortes.mjs'

export const prerender = false

export const GET: APIRoute = ({ url }) => {
  try {
    return Response.json(cohortes(Object.fromEntries(url.searchParams)))
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
}
