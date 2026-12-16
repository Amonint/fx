import { powerbiSet, powerbiStatus } from '../../../lib/feeds.mjs'
import { seedPowerbiDemo } from '../../../lib/demoC.mjs'

export async function GET() {
  seedPowerbiDemo()
  return Response.json(powerbiStatus())
}

export async function POST({ request }: { request: Request }) {
  const { action } = await request.json().catch(() => ({}))
  try { return Response.json(powerbiSet(action)) } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: (e as { status?: number }).status ?? 500 })
  }
}
