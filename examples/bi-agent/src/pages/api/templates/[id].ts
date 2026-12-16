import { deleteTemplate, getTemplate, updateTemplate } from '../../../lib/reports.mjs'

export const prerender = false

const fail = (e: unknown) => Response.json({ error: (e as Error).message }, { status: (e as { status?: number }).status ?? 500 })

export function GET({ params }: { params: { id: string } }) {
  const template = getTemplate(params.id)
  return template ? Response.json({ template }) : Response.json({ error: 'Plantilla no encontrada.' }, { status: 404 })
}

export async function PUT({ params, request }: { params: { id: string }; request: Request }) {
  const body = await request.json().catch(() => ({}))
  try { return Response.json({ template: updateTemplate(params.id, body ?? {}) }) } catch (e) { return fail(e) }
}

export function DELETE({ params }: { params: { id: string } }) {
  return deleteTemplate(params.id) ? Response.json({ ok: true }) : Response.json({ error: 'Plantilla no encontrada.' }, { status: 404 })
}
