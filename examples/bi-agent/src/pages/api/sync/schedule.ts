import { getSchedule, nextSlot, saveSchedule, syncHistory } from '../../../lib/syncEngine.mjs'

export const prerender = false

const state = () => {
  const schedule = getSchedule()
  return { schedule, next: schedule.enabled ? nextSlot(schedule.times)?.toISOString() : null, history: syncHistory() }
}

export function GET() {
  return Response.json(state())
}

export async function PUT({ request }: { request: Request }) {
  try {
    saveSchedule(await request.json())
    return Response.json(state())
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
}
