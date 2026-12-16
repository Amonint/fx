import type { APIRoute } from 'astro'
import { heatmap } from '../../lib/analisis.mjs'

export const prerender = false

export const GET: APIRoute = ({ url }) => {
  try {
    return Response.json(heatmap(Object.fromEntries(url.searchParams)))
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
}
