// Cliente del Graph API (mock hoy, Meta real mañana: cambia GRAPH_BASE).
export const GRAPH_BASE = '/api/graph/v27.0'

export type GraphRow = Record<string, any>
export class GraphRequestError extends Error {
  code: number
  constructor(message: string, code: number) { super(message); this.code = code }
}

export async function graphGet(path: string, params: Record<string, string | number | undefined> = {}): Promise<{ data: GraphRow[]; summary?: GraphRow } & GraphRow> {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') qs.set(k, String(v))
  const res = await fetch(`${GRAPH_BASE}/${path}?${qs}`)
  const body = await res.json()
  if (body.error) throw new GraphRequestError(body.error.message, body.error.code)
  return body
}

// Sigue paging.next hasta agotar las páginas.
export async function graphAll(path: string, params: Record<string, string | number | undefined> = {}): Promise<GraphRow[]> {
  const out: GraphRow[] = []
  let page = await graphGet(path, { limit: 5000, ...params })
  out.push(...page.data)
  while (page.paging?.next) {
    const res = await fetch(page.paging.next)
    page = await res.json()
    if ((page as any).error) throw new GraphRequestError((page as any).error.message, (page as any).error.code)
    out.push(...page.data)
  }
  return out
}

export const num = (v: unknown) => (v === undefined || v === null || v === '' ? 0 : Number(v))

// Total de una acción de la lista actions[] (valor ya sumado entre ventanas).
export const action = (row: GraphRow, type: string) => num((row.actions as GraphRow[] | undefined)?.find((a) => a.action_type === type)?.value)
