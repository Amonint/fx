import { deleteFeed, pullFeed, verifyToken } from '../../../lib/feeds.mjs'
import { toCsv } from '../../../lib/exportRunner.mjs'

// GET: lo consume Power BI (Obtener datos > Web). Exige el token de la integración, por ?token= o Authorization: Bearer.
export async function GET({ params, request, url }: { params: { id: string }; request: Request; url: URL }) {
  const token = url.searchParams.get('token') ?? /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? ''
  if (!verifyToken(token)) return Response.json({ error: 'Token inválido o integración desactivada.' }, { status: 401 })
  try {
    const { headers, rows } = pullFeed(params.id)
    return new Response('﻿' + toCsv(headers, rows), { headers: { 'content-type': 'text/csv; charset=utf-8', 'cache-control': 'no-store' } })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: (e as { status?: number }).status ?? 500 })
  }
}

export async function DELETE({ params }: { params: { id: string } }) {
  return deleteFeed(params.id) ? Response.json({ ok: true }) : Response.json({ error: 'Feed no encontrado.' }, { status: 404 })
}
