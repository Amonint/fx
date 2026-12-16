import { createSchedule, listSchedules } from '../../../lib/reports.mjs'

export const prerender = false

const fail = (e: unknown) => Response.json({ error: (e as Error).message }, { status: (e as { status?: number }).status ?? 500 })

export function GET() {
  return Response.json({ schedules: listSchedules() })
}

export async function POST({ request }: { request: Request }) {
  const body = await request.json().catch(() => ({}))
  try { return Response.json({ schedule: createSchedule(body ?? {}) }, { status: 201 }) } catch (e) { return fail(e) }
}
