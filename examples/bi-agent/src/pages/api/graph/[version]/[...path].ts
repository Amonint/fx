import type { APIRoute } from 'astro'
import { handleGraph } from '../../../../lib/graph/router.mjs'
import { openDatabase } from '../../../../lib/database.mjs'

export const prerender = false

async function respond(request: Request, params: Record<string, string | undefined>) {
  const url = new URL(request.url)
  const query = Object.fromEntries(url.searchParams.entries())
  let body: Record<string, unknown> = {}
  if (request.method === 'POST') {
    const type = request.headers.get('content-type') ?? ''
    try {
      body = type.includes('json') ? await request.json() : Object.fromEntries(new URLSearchParams(await request.text()).entries())
    } catch {
      body = {}
    }
  }
  const { status, body: out, headers } = handleGraph(
    { method: request.method, path: `${params.version}/${params.path ?? ''}`, query, body },
    { openDb: openDatabase },
  )
  return new Response(JSON.stringify(out), { status, headers: { 'content-type': 'application/json', ...headers } })
}

export const GET: APIRoute = ({ request, params }) => respond(request, params)
export const POST: APIRoute = ({ request, params }) => respond(request, params)
