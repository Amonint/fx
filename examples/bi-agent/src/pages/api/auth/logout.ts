import type { APIRoute } from 'astro'
import { COOKIE, deleteSession } from '../../../lib/auth.mjs'

export const POST: APIRoute = ({ cookies }) => {
  deleteSession(cookies.get(COOKIE)?.value)
  cookies.delete(COOKIE, { path: '/' })
  return Response.json({ ok: true })
}
