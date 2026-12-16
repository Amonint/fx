import { deleteSchedule, getSchedule, updateSchedule } from '../../../lib/reports.mjs'

export const prerender = false

const fail = (e: unknown) => Response.json({ error: (e as Error).message }, { status: (e as { status?: number }).status ?? 500 })

export function GET({ params }: { params: { id: string } }) {
  const schedule = getSchedule(params.id)
  return schedule ? Response.json({ schedule }) : Response.json({ error: 'Envío no encontrado.' }, { status: 404 })
}

export async function PUT({ params, request }: { params: { id: string }; request: Request }) {
  const body = await request.json().catch(() => ({}))
  try { return Response.json({ schedule: updateSchedule(params.id, body ?? {}) }) } catch (e) { return fail(e) }
}

export function DELETE({ params }: { params: { id: string } }) {
  return deleteSchedule(params.id) ? Response.json({ ok: true }) : Response.json({ error: 'Envío no encontrado.' }, { status: 404 })
}
