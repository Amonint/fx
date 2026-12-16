import { cleanSpec, DATASETS, getUnifiedSpec, NETWORKS, PRESETS, runUnified, saveUnifiedSpec, unifiedPulls } from '../../../lib/powerbiUnified.mjs'
import { seedPowerbiDemo } from '../../../lib/demoC.mjs'

// Solo administradores: lo impone el middleware.
const fail = (e: unknown) => Response.json({ error: (e as Error).message }, { status: (e as { status?: number }).status ?? 500 })

export function GET() {
  seedPowerbiDemo()
  return Response.json({ spec: getUnifiedSpec(), datasets: DATASETS, networks: NETWORKS, presets: PRESETS, pulls: unifiedPulls() })
}

// POST { spec, save }: vista previa (por defecto) o guardar.
export async function POST({ request }: { request: Request }) {
  const body = await request.json().catch(() => ({}))
  try {
    if (body?.save) return Response.json({ spec: saveUnifiedSpec(body.spec) })
    const { headers, rows, since, until } = runUnified(cleanSpec(body?.spec))
    return Response.json({ headers, rows: rows.slice(0, 8), total: rows.length, since, until })
  } catch (e) { return fail(e) }
}
