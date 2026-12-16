import { openDatabase } from '../../lib/database.mjs'
import { createGoal, deleteGoal, listGoalsWithPacing } from '../../lib/pacing.mjs'

export const prerender = false

const state = () => {
  const db = openDatabase()
  try {
    return { goals: listGoalsWithPacing(), campaigns: db.prepare('SELECT DISTINCT network, campaign_name FROM pauta_diaria ORDER BY network, campaign_name').all() }
  } finally {
    db.close()
  }
}

export function GET() {
  return Response.json(state())
}

export async function POST({ request }: { request: Request }) {
  try {
    createGoal(await request.json())
    return Response.json(state())
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
}

export function DELETE({ url }: { url: URL }) {
  if (!deleteGoal(url.searchParams.get('id'))) return Response.json({ error: 'Meta no encontrada.' }, { status: 404 })
  return Response.json(state())
}
