import { powerbiSet, powerbiStatus } from '../../../lib/feeds.mjs'

export async function GET() {
  return Response.json(powerbiStatus())
}

export async function POST({ request }: { request: Request }) {
  const { action } = await request.json().catch(() => ({}))
  try { return Response.json(powerbiSet(action)) } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: (e as { status?: number }).status ?? 500 })
  }
}
