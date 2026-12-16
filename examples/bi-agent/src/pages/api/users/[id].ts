import type { APIRoute } from 'astro'
import { deleteUser, updateUser } from '../../../lib/auth.mjs'
import { fail } from '../auth/_session'

export const PUT: APIRoute = async ({ params, request }) => {
  const body = await request.json().catch(() => ({}))
  try { return Response.json({ user: await updateUser(params.id!, body ?? {}) }) } catch (e) { return fail(e) }
}

export const DELETE: APIRoute = ({ params, locals }) => {
  if ((locals as { user?: { id: string } }).user?.id === params.id) return Response.json({ error: 'No puedes borrar tu propio usuario.' }, { status: 400 })
  try { deleteUser(params.id!); return Response.json({ ok: true }) } catch (e) { return fail(e) }
}
