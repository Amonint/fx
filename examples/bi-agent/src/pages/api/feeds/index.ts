import { createFeed, listFeeds } from '../../../lib/feeds.mjs'
import { seedPowerbiDemo } from '../../../lib/demoC.mjs'

export async function GET() {
  seedPowerbiDemo()
  return Response.json({ feeds: listFeeds() })
}

export async function POST({ request }: { request: Request }) {
  const body = await request.json().catch(() => ({}))
  try { return Response.json({ feed: createFeed(body) }, { status: 201 }) } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: (e as { status?: number }).status ?? 500 })
  }
}
