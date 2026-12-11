import { getInstagramDashboard } from '../../lib/graph/instagramDashboard.mjs'
import { openDatabase } from '../../lib/database.mjs'

export async function GET() {
  const db = openDatabase()
  try {
    return Response.json(getInstagramDashboard(db))
  } finally {
    db.close()
  }
}
