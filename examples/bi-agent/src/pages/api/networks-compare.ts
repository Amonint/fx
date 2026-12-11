import { allows, currentAccess } from '../../lib/access.mjs'
import { dashboards } from '../../lib/graph/networkDashboards.mjs'
import { getInstagramDashboard } from '../../lib/graph/instagramDashboard.mjs'
import { openDatabase } from '../../lib/database.mjs'

// Comparativa: solo métricas que cada API entrega. null = la red no la ofrece (nunca 0).
// Ads y orgánico van separados (Instagram es orgánico: Instagram Graph API).
export async function GET() {
  const db = openDatabase()
  try {
    const m = db.prepare('SELECT SUM(spend) AS spend, SUM(impressions) AS impressions, SUM(clicks) AS clicks, SUM(reach) AS reach FROM meta_ad_insights').get() as Record<string, number>
    const access = currentAccess()
    const ig = allows(access, 'instagram') ? getInstagramDashboard(db) : null
    const all = [
      { network: 'meta', name: 'Meta Ads', currency: 'USD', period: 'demo completo', totals: { spend: m.spend, impressions: m.impressions, clicks: m.clicks, reach: m.reach, engagements: null } },
      ...Object.entries(dashboards).map(([network, build]) => {
        const d = (build as () => any)()
        if (!allows(access, network, d.account)) return null
        return { network, name: d.account, currency: d.currency, period: `${d.period.from} a ${d.period.to}`, totals: d.totals }
      }),
    ]
    // Meta se suma desde meta_ad_insights (ya recortada); sin ninguna fila permitida, no se muestra.
    const ads = all.filter((a) => a && a.totals.spend !== null)
    return Response.json({ ads, organic: !ig ? [] : [{ network: 'instagram', name: 'Instagram (orgánico)', totals: { reach: ig.kpis.totalReach, views: ig.kpis.totalViews, interactions: ig.interactions.reduce((s: number, i: any) => s + i.value, 0), followers: ig.kpis.followerCount } }] })
  } finally {
    db.close()
  }
}
