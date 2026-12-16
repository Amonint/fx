import type { APIRoute } from 'astro'
import { createFirstAdmin } from '../../../lib/auth.mjs'
import { fail, startSession } from './_session'

// Solo funciona mientras no haya ningún usuario.
export const POST: APIRoute = async ({ request, cookies, url }) => {
  const body = await request.json().catch(() => ({}))
  try {
    const user = await createFirstAdmin(body ?? {})
    startSession(cookies, url, user.id)
    return Response.json({ user }, { status: 201 })
  } catch (e) { return fail(e) }
}
