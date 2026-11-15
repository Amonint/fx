import { getAdvancedData, getAudienceBreakdown, getCreativeRanking, getDashboardData, getFilterOptions, getFunnelData } from '../../lib/database.mjs'

export async function GET() {
  return Response.json(getFilterOptions())
}

export async function POST({ request }) {
  const body = await request.json().catch(() => ({}))
  const filters = {
    zone: typeof body?.zone === 'string' ? body.zone : undefined,
    city: typeof body?.city === 'string' ? body.city : undefined,
    program: typeof body?.program === 'string' ? body.program : undefined,
    channel: typeof body?.channel === 'string' ? body.channel : undefined,
  }
  return Response.json({
    ...getDashboardData(filters),
    creativeRanking: getCreativeRanking(filters),
    audienceBreakdown: getAudienceBreakdown(filters),
    funnel: getFunnelData(filters),
    advanced: getAdvancedData(filters),
  })
}
