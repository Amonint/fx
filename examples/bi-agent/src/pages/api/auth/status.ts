import type { APIRoute } from 'astro'
import { authEnabled, COOKIE, hasUsers, sessionUser } from '../../../lib/auth.mjs'

export const GET: APIRoute = ({ cookies }) => Response.json(authEnabled()
  ? { authEnabled: true, needsSetup: !hasUsers(), user: sessionUser(cookies.get(COOKIE)?.value) }
  : { authEnabled: false, needsSetup: false, user: null })
