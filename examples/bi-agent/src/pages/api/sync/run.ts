import { syncAll } from '../../../lib/syncEngine.mjs'

export const prerender = false

export async function POST() {
  return Response.json({ results: await syncAll({ trigger: 'manual' }) })
}
