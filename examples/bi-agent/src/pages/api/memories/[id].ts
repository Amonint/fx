import { deleteConversation, deleteMemory, updateMemory } from '../../../lib/memory.mjs'

const userId = (locals: any): string | null => locals?.user?.id ?? null
const fail = (e: unknown) => Response.json({ error: (e as Error).message }, { status: (e as { status?: number }).status ?? 500 })

export async function PUT({ params, request, locals }: { params: { id: string }; request: Request; locals: unknown }) {
  const body = await request.json().catch(() => ({}))
  try { updateMemory(userId(locals), params.id, body?.content); return Response.json({ ok: true }) } catch (e) { return fail(e) }
}

export function DELETE({ params, locals, url }: { params: { id: string }; locals: unknown; url: URL }) {
  const remove = url.searchParams.get('tipo') === 'conversacion' ? deleteConversation : deleteMemory
  try { remove(userId(locals), params.id); return Response.json({ ok: true }) } catch (e) { return fail(e) }
}
