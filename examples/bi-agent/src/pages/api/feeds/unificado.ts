import { verifyToken } from '../../../lib/feeds.mjs'
import { toCsv, toXlsx } from '../../../lib/exportRunner.mjs'
import { getUnifiedSpec, recordUnifiedPull, runUnified } from '../../../lib/powerbiUnified.mjs'

// GET: Power BI. Misma protección que los demás feeds: token de la integración, sin cookie de sesión.
export function GET({ request, url }: { request: Request; url: URL }) {
  const token = url.searchParams.get('token') ?? /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1] ?? ''
  if (!verifyToken(token)) return Response.json({ error: 'Token inválido o integración desactivada.' }, { status: 401 })
  try {
    const spec = getUnifiedSpec()
    const { headers, rows, name } = runUnified(spec)
    recordUnifiedPull(rows.length, spec.format)
    const send = (body: BodyInit, type: string) => new Response(body, { headers: { 'content-type': type, 'cache-control': 'no-store' } })
    if (spec.format === 'json') return send(JSON.stringify(rows), 'application/json; charset=utf-8')
    if (spec.format === 'xlsx') {
      const res = send(toXlsx(headers, rows), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      res.headers.set('content-disposition', `attachment; filename="${name}.xlsx"`)
      return res
    }
    return send('﻿' + toCsv(headers, rows), 'text/csv; charset=utf-8')
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: (e as { status?: number }).status ?? 500 })
  }
}
