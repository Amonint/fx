import { publicAgentConfig, updateAgentConfig, DOMAINS } from '../../../lib/agentConfig.mjs'

export async function GET() {
  return Response.json({ ...publicAgentConfig(), allDomains: DOMAINS.map(([value, label]) => ({ value, label })) })
}

export async function PUT({ request }: { request: Request }) {
  const body = await request.json().catch(() => ({}))
  try { return Response.json(updateAgentConfig(body ?? {})) } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: (e as { status?: number }).status ?? 500 })
  }
}
