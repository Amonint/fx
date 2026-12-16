import {
  getMetaAdAudienceBreakdown,
  getMetaAdGeoBreakdown,
  getMetaAdPlatformBreakdown,
  getMetaAdTargeting,
  getMetaAdTimeseries,
  getMetaAudienceBreakdown,
  getMetaCommercial,
  getMetaCreativeRanking,
  getMetaFilterOptions,
  getMetaGeoBreakdown,
  getMetaOptimizationPerformance,
  getMetaOverview,
  getMetaPeriodComparison,
  getMetaPlatformBreakdown,
} from '../../lib/database.mjs'

export async function GET() {
  return Response.json(getMetaFilterOptions())
}

export async function POST({ request }) {
  const body = await request.json().catch(() => ({}))
  const filters = {
    campaignName: typeof body?.campaignName === 'string' ? body.campaignName : undefined,
    adsetName: typeof body?.adsetName === 'string' ? body.adsetName : undefined,
    adName: typeof body?.adName === 'string' ? body.adName : undefined,
  }
  const adId = typeof body?.adId === 'string' ? body.adId : undefined
  return Response.json({
    ...getMetaOverview(filters),
    creativeRanking: getMetaCreativeRanking(filters),
    audienceBreakdown: getMetaAudienceBreakdown(filters),
    geoBreakdown: getMetaGeoBreakdown(filters),
    platformBreakdown: getMetaPlatformBreakdown(filters),
    optimizationPerformance: getMetaOptimizationPerformance(filters),
    commercial: getMetaCommercial(filters),
    periodComparison: getMetaPeriodComparison(filters),
    adTargeting: adId ? getMetaAdTargeting(adId) : null,
    adAudience: adId ? getMetaAdAudienceBreakdown(adId) : [],
    adGeo: adId ? getMetaAdGeoBreakdown(adId) : [],
    adPlatform: adId ? getMetaAdPlatformBreakdown(adId) : [],
    adTimeseries: adId ? getMetaAdTimeseries(adId) : [],
  })
}
