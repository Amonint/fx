// Mapeo campaña -> programa: lectura y edición (solo administrador, ver auth).
import type { APIRoute } from 'astro'
import { listMapping, setMapping } from '../../lib/mapping.mjs'

export const prerender = false

export const GET: APIRoute = () => Response.json(listMapping())

export const PUT: APIRoute = async ({ request }) => {
  try {
    return Response.json(setMapping(await request.json()))
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: (e as { status?: number }).status ?? 500 })
  }
}
