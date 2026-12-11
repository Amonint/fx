import { testAgentConfig } from '../../../lib/agentConfig.mjs'

export async function POST() {
  return Response.json(await testAgentConfig())
}
