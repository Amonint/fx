import type { APIRoute } from 'astro'
import { login } from '../../../lib/auth.mjs'
import { fail, startSession } from './_session'

export const POST: APIRoute = async ({ request, cookies, url }) => {
  const body = await request.json().catch(() => ({}))
  try {
    const user = await login(body?.email, body?.password)
    startSession(cookies, url, user.id)
    return Response.json({ user })
  } catch (e) { return fail(e) }
}
