// Adaptador del dashboard de Instagram: consume el contrato Graph (handleInstagram) y arma el shape que pintan las vistas.
// Origen `api`: reach, views, total_interactions, profile_links_taps, followers_count, follower_demographics, campos de media.
// Origen `derived` (calculado aquí): engagementRate = total_interactions / reach.
import { handleInstagram, IG_USER_ID } from '../mock/instagram.mjs'

const unix = (iso) => String(Math.floor(Date.parse(`${iso}T00:00:00Z`) / 1000))

// Sin periodo usa toda la historia. Seguidores y demografía son la foto actual: la API no los da por fechas.
export function getInstagramDashboard(db, { since, until } = {}) {
  const all = db.prepare('SELECT MIN(date) AS min, MAX(date) AS max FROM instagram_account_insights').get()
  const range = { since: unix(since ?? all.min), until: unix(until ?? all.max), period: 'day' }
  const totals = Object.fromEntries(
    handleInstagram(db, IG_USER_ID, 'insights', { ...range, metric: 'reach,views,total_interactions,profile_links_taps,likes,comments,shares,saves', metric_type: 'total_value' }).data.map((m) => [m.name, m.total_value.value]),
  )
  const reach = handleInstagram(db, IG_USER_ID, 'insights', { ...range, metric: 'reach', metric_type: 'time_series' }).data[0]
  const user = handleInstagram(db, IG_USER_ID, undefined, { fields: 'followers_count' })
  const medias = handleInstagram(db, IG_USER_ID, 'media', { fields: 'id,caption,media_type,media_product_type,timestamp,permalink', limit: '100' }).data
    .filter((m) => (!since || m.timestamp.slice(0, 10) >= since) && (!until || m.timestamp.slice(0, 10) <= until))
  const mediaRanking = medias.map((m) => {
    const v = Object.fromEntries(handleInstagram(db, m.id, 'insights', { metric: 'reach,views,likes,comments,shares,saved,total_interactions' }).data.map((x) => [x.name, x.values[0].value]))
    return { mediaId: m.id, mediaType: m.media_type, mediaProductType: m.media_product_type, caption: m.caption, timestamp: m.timestamp, reach: v.reach, views: v.views, likes: v.likes, comments: v.comments, shares: v.shares, saved: v.saved, totalInteractions: v.total_interactions }
  }).sort((a, b) => b.totalInteractions - a.totalInteractions)
  const demographics = {}
  for (const breakdown of ['age', 'gender', 'country', 'city']) {
    const res = handleInstagram(db, IG_USER_ID, 'insights', { metric: 'follower_demographics', period: 'lifetime', timeframe: 'this_month', breakdown, metric_type: 'total_value' })
    demographics[breakdown] = res.data[0].total_value.breakdowns[0].results.map((r) => ({ value: r.dimension_values[0], followers: r.value }))
  }
  return {
    kpis: {
      totalReach: totals.reach, totalViews: totals.views, profileLinksTaps: totals.profile_links_taps, followerCount: user.followers_count,
      engagementRate: totals.reach ? totals.total_interactions / totals.reach : 0, // derived
    },
    // total_value por métrica: la API solo admite time_series para reach, por eso la composición no es diaria.
    interactions: [['Likes', totals.likes], ['Comentarios', totals.comments], ['Compartidos', totals.shares], ['Guardados', totals.saves]].map(([name, value]) => ({ name, value })),
    timeseries: reach.values.map((v) => ({ date: v.end_time.slice(0, 10), reach: v.value })),
    mediaRanking,
    audienceDemographics: demographics,
  }
}
