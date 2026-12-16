import { currentAccess } from '../../lib/access.mjs'
import { listSources } from '../../lib/syncState.mjs'

export function GET() {
  return Response.json(listSources({ access: currentAccess() }))
}
