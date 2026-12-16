import { addDoc, deleteDoc, listDocs } from '../../../lib/agentConfig.mjs'

const fail = (e: unknown) => Response.json({ error: (e as Error).message }, { status: (e as { status?: number }).status ?? 500 })

export async function GET() {
  return Response.json({ docs: listDocs() })
}

export async function POST({ request }: { request: Request }) {
  const body = await request.json().catch(() => ({}))
  try { return Response.json({ docs: addDoc(body ?? {}) }, { status: 201 }) } catch (e) { return fail(e) }
}

export async function DELETE({ url }: { url: URL }) {
  return Response.json({ docs: deleteDoc(url.searchParams.get('id') ?? '') })
}
