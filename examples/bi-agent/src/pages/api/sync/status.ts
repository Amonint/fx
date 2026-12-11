import { getFreshness } from '../../../lib/syncState.mjs'

export function GET() {
  return Response.json(getFreshness())
}
