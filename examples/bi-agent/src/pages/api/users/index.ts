import type { APIRoute } from 'astro'
import { createUser, listAccounts, listUsers } from '../../../lib/auth.mjs'
import { fail } from '../auth/_session'

// Solo administradores (lo impone el middleware).
export const GET: APIRoute = () => Response.json({ users: listUsers(), accounts: listAccounts() })

export const POST: APIRoute = async ({ request }) => {
  const body = await request.json().catch(() => ({}))
  try { return Response.json({ user: await createUser(body ?? {}) }, { status: 201 }) } catch (e) { return fail(e) }
}
