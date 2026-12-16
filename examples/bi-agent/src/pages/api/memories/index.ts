import { listConversations, listMemories, saveMemory } from '../../../lib/memory.mjs'
import { seedMemoryDemo } from '../../../lib/demoC.mjs'

const userId = (locals: any): string | null => locals?.user?.id ?? null
const fail = (e: unknown) => Response.json({ error: (e as Error).message }, { status: (e as { status?: number }).status ?? 500 })

export function GET({ locals }: { locals: unknown }) {
  seedMemoryDemo(userId(locals))
  return Response.json({ memories: listMemories(userId(locals)), conversations: listConversations(userId(locals)) })
}

export async function POST({ request, locals }: { request: Request; locals: unknown }) {
  const body = await request.json().catch(() => ({}))
  try { return Response.json({ memory: saveMemory(userId(locals), body?.content) }, { status: 201 }) } catch (e) { return fail(e) }
}
