import type { AstroCookies } from 'astro'
import { COOKIE, createSession, SESSION_SECONDS } from '../../../lib/auth.mjs'

export const startSession = (cookies: AstroCookies, url: URL, userId: string) =>
  cookies.set(COOKIE, createSession(userId), { path: '/', httpOnly: true, sameSite: 'strict', secure: url.protocol === 'https:', maxAge: SESSION_SECONDS })

export const fail = (e: unknown) => Response.json({ error: (e as Error).message }, { status: (e as { status?: number }).status ?? 500 })
