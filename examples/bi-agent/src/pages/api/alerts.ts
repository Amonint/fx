import { currentAccess } from '../../lib/access.mjs'
import { evaluateAlerts, getThresholds, listAlerts, saveThresholds } from '../../lib/alerts.mjs'

export const prerender = false

export function GET() {
  evaluateAlerts()
  return Response.json({ ...listAlerts({ access: currentAccess() }), thresholds: getThresholds() })
}

// Solo administradores (el middleware no abre PUT a otros roles).
export async function PUT({ request }: { request: Request }) {
  try {
    saveThresholds(await request.json())
    return GET()
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
}
