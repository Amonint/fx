import { pullFeed } from '../../../../lib/feeds.mjs'

// Vista previa para la interfaz: primeras filas, sin contar como consulta de Power BI.
export async function GET({ params }: { params: { id: string } }) {
  try {
    const { headers, rows } = pullFeed(params.id, { record: false })
    return Response.json({ headers, rows: rows.slice(0, 8), total: rows.length })
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: (e as { status?: number }).status ?? 500 })
  }
}
