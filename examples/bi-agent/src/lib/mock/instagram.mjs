// Mock determinista de Instagram Graph API orgánica (Instagram API con Facebook Login), Graph API v27.0.
// Fecha de referencia del contrato: 2026-11-22. Fuente primaria: developers.facebook.com/docs/instagram-platform
//   (IG User, IG User Insights, IG User Media, IG Media, IG Media Insights). Ver docs/api-contracts/instagram.md.
// Endpoints que representa:
//   GET /{ig-user-id}                 -> campos del nodo IG User
//   GET /{ig-user-id}/insights        -> métricas de cuenta (reach time_series o total_value; resto total_value; demografía lifetime)
//   GET /{ig-user-id}/media           -> lista paginada de medios
//   GET /{ig-media-id}                -> nodo IG Media
//   GET /{ig-media-id}/insights       -> métricas de medio (period lifetime)
// Datos originales (campos de la API): todo lo que devuelve el handler.
// Datos derivados: ninguno aquí; tasas y rankings los calcula la app (src/lib/graph/instagramDashboard.mjs) y se marcan `derived` en docs.
// Limitaciones: sin stories ni lives; sin `profile_activity`/`navigation`; demografía solo con `breakdown` simple (age|gender|country|city)
//   y timeframe this_week|this_month (la lista completa de timeframes no pudo confirmarse); sin token ni permisos; sin límite de 30 días en since/until.
import { ecuadorToday } from '../today.mjs'
import { mulberry32, allocate } from './prng.mjs'
import { GraphError } from '../graph/errors.mjs'

export const IG_USER_ID = '17841400000000000'
const USERNAME = 'oder_demo'
const FOLLOWERS = 5120
const FOLLOWS = 310

const AGES = ['13-17', '18-24', '25-34', '35-44', '45-54', '55-64', '65+']
const AGE_W = [0.02, 0.22, 0.34, 0.2, 0.12, 0.07, 0.03]
const GENDERS = ['F', 'M', 'U'] // valores reales de gender en demografía de IG
const GENDER_W = [0.52, 0.45, 0.03]
const COUNTRIES = ['EC', 'CO', 'PE', 'MX', 'US']
const COUNTRY_W = [0.45, 0.2, 0.15, 0.12, 0.08]
const CITIES = ['Quito, Pichincha', 'Guayaquil, Guayas', 'Bogotá, Bogotá D.C.', 'Medellín, Antioquia', 'Lima, Lima', 'Ciudad de México, Ciudad de México', 'Miami, Florida']
const CITY_W = [0.22, 0.2, 0.14, 0.08, 0.14, 0.12, 0.1]
const DEMOGRAPHICS = { age: [AGES, AGE_W], gender: [GENDERS, GENDER_W], country: [COUNTRIES, COUNTRY_W], city: [CITIES, CITY_W] }

const CAPTIONS = ['Nuevo programa de posgrado', 'Testimonios de egresados', 'Tips para tu admisión', 'Vida en el campus', 'Webinar gratuito esta semana', 'Resultados de nuestros estudiantes']
// media_type real: IMAGE | VIDEO | CAROUSEL_ALBUM. Los reels son media_type VIDEO + media_product_type REELS.
const KINDS = [
  { media_type: 'IMAGE', media_product_type: 'FEED' },
  { media_type: 'CAROUSEL_ALBUM', media_product_type: 'FEED' },
  { media_type: 'VIDEO', media_product_type: 'FEED' },
  { media_type: 'VIDEO', media_product_type: 'REELS' },
]

const ACCOUNT_METRICS = {
  reach: { title: 'Accounts reached', description: 'The number of unique accounts that have seen your content, at least once, including in ads. Content includes posts, stories, reels, videos and live videos. Reach is different from impressions, which may include multiple views of your content by the same accounts. This metric is estimated and in development.' },
  views: { title: 'Views', description: 'The number of times your content was played or displayed. Content includes reels, posts, stories.' },
  accounts_engaged: { title: 'Accounts engaged', description: 'The number of accounts that have interacted with your content, including in ads. Interactions can include actions such as likes, saves, comments, shares or replies.' },
  likes: { title: 'Likes', description: 'The number of likes on your posts, reels and videos.' },
  comments: { title: 'Comments', description: 'The number of comments on your posts, reels, videos and live videos.' },
  shares: { title: 'Shares', description: 'The number of shares of your posts, stories, reels, videos and live videos.' },
  saves: { title: 'Saves', description: 'The number of saves of your posts, reels and videos.' },
  total_interactions: { title: 'Total interactions', description: 'The total number of post interactions, story interactions, reels interactions, video interactions and live video interactions.' },
  profile_links_taps: { title: 'Profile links taps', description: 'The number of taps on your business address, call button, email button and text button.' },
}
const DEMOGRAPHIC_METRICS = { follower_demographics: { title: 'Follower demographics', description: 'The demographic characteristics of followers, including countries, cities and gender distribution.' } }
const MEDIA_METRICS = {
  reach: 'Reach', views: 'Views', likes: 'Likes', comments: 'Comments', shares: 'Shares', saved: 'Saved', total_interactions: 'Total Interactions',
}
// Métricas retiradas: la API responde error (#100) en lugar de ignorarlas.
const RETIRED = new Set(['impressions', 'plays', 'ig_reels_aggregated_all_plays_count', 'clips_replays_count', 'profile_views', 'website_clicks', 'email_contacts', 'follower_count', 'online_followers', 'reached_audience_demographics'])
const USER_FIELDS = ['id', 'username', 'name', 'followers_count', 'follows_count', 'media_count']
const MEDIA_FIELDS = ['id', 'caption', 'media_type', 'media_product_type', 'timestamp', 'permalink', 'like_count', 'comments_count']
const TIMEFRAMES = new Set(['this_week', 'this_month'])

export function buildInstagramMock({ days = 243, today = new Date() } = {}) {
  const day0 = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - (days - 1) * 86400000
  const rand = mulberry32(7)
  const account = []
  for (let d = 0; d < days; d++) {
    const date = new Date(day0 + d * 86400000).toISOString().slice(0, 10)
    const reach = Math.round(600 + rand() * 2500)
    const views = Math.round(reach * (1.1 + rand() * 0.6))
    const accountsEngaged = Math.round(reach * (0.05 + rand() * 0.05))
    const likes = Math.round(accountsEngaged * (0.6 + rand() * 0.3))
    const comments = Math.round(accountsEngaged * (0.03 + rand() * 0.04))
    const shares = Math.round(accountsEngaged * (0.02 + rand() * 0.03))
    const saves = Math.round(accountsEngaged * (0.04 + rand() * 0.05))
    const profileLinksTaps = Math.round(reach * (0.01 + rand() * 0.02))
    account.push([date, IG_USER_ID, reach, views, accountsEngaged, likes, comments, shares, saves, likes + comments + shares + saves, profileLinksTaps])
  }

  const mrand = mulberry32(13)
  const media = []
  for (let i = 0; i < 24; i++) {
    const kind = KINDS[Math.floor(mrand() * KINDS.length)]
    const ts = new Date(day0 + Math.floor(mrand() * days) * 86400000 + 15 * 3600000).toISOString().slice(0, 19) + '+0000'
    const reach = Math.round(500 + mrand() * 6000)
    const views = Math.round(reach * (1.1 + mrand() * 0.5))
    const likes = Math.round(reach * (0.03 + mrand() * 0.08))
    const comments = Math.round(likes * (0.02 + mrand() * 0.05))
    const shares = Math.round(likes * (0.01 + mrand() * 0.04))
    const saved = Math.round(likes * (0.02 + mrand() * 0.06))
    const id = `1790000000000${String(i).padStart(4, '0')}`
    media.push([id, IG_USER_ID, kind.media_type, kind.media_product_type, CAPTIONS[i % CAPTIONS.length], ts, `https://www.instagram.com/${kind.media_product_type === 'REELS' ? 'reel' : 'p'}/mock${i}/`, likes, comments, reach, views, likes, comments, shares, saved, likes + comments + shares + saved])
  }

  // Cada dimensión reparte exactamente FOLLOWERS (misma población vista por separado: la API no cruza age×gender×country×city).
  const demographics = []
  for (const [dimension, [values, weights]] of Object.entries(DEMOGRAPHICS)) {
    allocate(FOLLOWERS, weights).forEach((n, i) => demographics.push([IG_USER_ID, dimension, values[i], n]))
  }
  return { account, media, demographics }
}

export function loadInstagram(db, mock) {
  db.exec(`
    CREATE TABLE instagram_account_insights (
      id INTEGER PRIMARY KEY, date TEXT NOT NULL, ig_user_id TEXT NOT NULL,
      reach INTEGER NOT NULL, views INTEGER NOT NULL, accounts_engaged INTEGER NOT NULL, likes INTEGER NOT NULL,
      comments INTEGER NOT NULL, shares INTEGER NOT NULL, saves INTEGER NOT NULL, total_interactions INTEGER NOT NULL, profile_links_taps INTEGER NOT NULL
    );
    CREATE TABLE instagram_media_insights (
      id INTEGER PRIMARY KEY, media_id TEXT NOT NULL UNIQUE, ig_user_id TEXT NOT NULL, media_type TEXT NOT NULL, media_product_type TEXT NOT NULL,
      caption TEXT NOT NULL, timestamp TEXT NOT NULL, permalink TEXT NOT NULL, like_count INTEGER NOT NULL, comments_count INTEGER NOT NULL,
      reach INTEGER NOT NULL, views INTEGER NOT NULL, likes INTEGER NOT NULL, comments INTEGER NOT NULL, shares INTEGER NOT NULL, saved INTEGER NOT NULL, total_interactions INTEGER NOT NULL
    );
    CREATE TABLE instagram_audience_demographics (
      id INTEGER PRIMARY KEY, ig_user_id TEXT NOT NULL, dimension TEXT NOT NULL, value TEXT NOT NULL, followers INTEGER NOT NULL
    );
  `)
  const ins = (table, n) => db.prepare(`INSERT INTO ${table} (${{
    instagram_account_insights: 'date, ig_user_id, reach, views, accounts_engaged, likes, comments, shares, saves, total_interactions, profile_links_taps',
    instagram_media_insights: 'media_id, ig_user_id, media_type, media_product_type, caption, timestamp, permalink, like_count, comments_count, reach, views, likes, comments, shares, saved, total_interactions',
    instagram_audience_demographics: 'ig_user_id, dimension, value, followers',
  }[table]}) VALUES (${Array(n).fill('?').join(', ')})`)
  const a = ins('instagram_account_insights', 11); for (const r of mock.account) a.run(...r)
  const m = ins('instagram_media_insights', 16); for (const r of mock.media) m.run(...r)
  const d = ins('instagram_audience_demographics', 4); for (const r of mock.demographics) d.run(...r)
}

export const isInstagramId = (id) => id === IG_USER_ID || /^179\d{14}$/.test(id)

const list = (v) => (v === undefined || v === '' ? [] : String(v).split(',').map((s) => s.trim()).filter(Boolean))
const bad = (msg, extra) => new GraphError(`(#100) ${msg}`, { code: 100, type: 'OAuthException', ...extra })
const unixToDate = (s, name) => {
  const n = Number(s)
  if (!Number.isFinite(n) || n <= 0) throw bad(`Invalid ${name} parameter: expected a UNIX timestamp`)
  return new Date(n * 1000).toISOString().slice(0, 10)
}

function checkFields(fields, allowed, type) {
  for (const f of fields) if (!allowed.includes(f)) throw new GraphError(`(#100) Tried accessing nonexisting field (${f}) on node type (${type})`, { code: 100, type: 'GraphMethodException' })
}

function pick(row, fields, allowed) {
  const out = {}
  for (const f of fields.length ? fields : ['id']) if (f in row) out[f] = row[f]
  return out
}

function mediaNode(r) {
  return { id: r.media_id, caption: r.caption, media_type: r.media_type, media_product_type: r.media_product_type, timestamp: r.timestamp, permalink: r.permalink, like_count: r.like_count, comments_count: r.comments_count }
}

function paginate(items, params, baseUrl) {
  const limit = Math.min(Math.max(Number(params.limit) || 25, 1), 100)
  const offset = params.after ? Number(Buffer.from(String(params.after), 'base64').toString()) || 0 : 0
  const data = items.slice(offset, offset + limit)
  const body = { data }
  if (!items.length) return body
  const enc = (n) => Buffer.from(String(n)).toString('base64')
  body.paging = { cursors: { before: enc(offset), after: enc(Math.min(offset + limit, items.length)) } }
  const link = (n) => { const u = new URL(baseUrl, 'http://mock.local'); u.searchParams.set('after', enc(n)); return `${u.pathname}${u.search}` }
  if (offset + limit < items.length) body.paging.next = link(offset + limit)
  if (offset > 0) body.paging.previous = link(Math.max(0, offset - limit))
  return body
}

function accountInsights(db, params) {
  const metrics = list(params.metric)
  if (!metrics.length) throw bad('The metric parameter is required')
  if (!params.period) throw bad('The period parameter is required')
  for (const m of metrics) {
    if (RETIRED.has(m)) throw bad(`The metric ${m} is no longer supported for this API version; see the Instagram Platform changelog`)
    if (!ACCOUNT_METRICS[m] && !DEMOGRAPHIC_METRICS[m]) throw bad(`The value must be a valid insights metric: ${m}`)
  }
  const demo = metrics.filter((m) => DEMOGRAPHIC_METRICS[m])
  if (demo.length && demo.length !== metrics.length) throw bad('Demographics metrics cannot be combined with other metrics')
  const id = (m, period) => `${IG_USER_ID}/insights/${m}/${period}`

  if (demo.length) {
    if (params.period !== 'lifetime') throw bad('Demographics metrics require period=lifetime')
    if (!TIMEFRAMES.has(params.timeframe)) throw bad(`The timeframe parameter is required and must be one of: ${[...TIMEFRAMES].join(', ')}`)
    if (params.metric_type && params.metric_type !== 'total_value') throw bad('Demographics metrics only support metric_type=total_value')
    if (!DEMOGRAPHICS[params.breakdown]) throw bad('The breakdown parameter is required and must be one of: age, city, country, gender')
    const [values] = DEMOGRAPHICS[params.breakdown]
    const rows = db.prepare('SELECT value, followers FROM instagram_audience_demographics WHERE ig_user_id = ? AND dimension = ?').all(IG_USER_ID, params.breakdown)
    const byValue = new Map(rows.map((r) => [r.value, r.followers]))
    const results = values.filter((v) => byValue.get(v)).map((v) => ({ dimension_values: [v], value: byValue.get(v) })).sort((x, y) => y.value - x.value)
    return { data: [{ name: 'follower_demographics', period: 'lifetime', total_value: { breakdowns: [{ dimension_keys: [params.breakdown], results }] }, ...DEMOGRAPHIC_METRICS.follower_demographics, id: id('follower_demographics', 'lifetime') }] }
  }

  if (params.period !== 'day') throw bad('period must be day for this metric')
  if (params.breakdown) throw bad('breakdown is not supported by this mock for account metrics')
  const type = params.metric_type || 'time_series'
  if (!['time_series', 'total_value'].includes(type)) throw bad('metric_type must be time_series or total_value')
  if (type === 'time_series' && metrics.some((m) => m !== 'reach')) throw bad('metric_type=time_series is only supported for reach; use metric_type=total_value')
  const today = ecuadorToday()
  const until = params.until ? unixToDate(params.until, 'until') : today
  const since = params.since ? unixToDate(params.since, 'since') : new Date(Date.parse(until) - 86400000).toISOString().slice(0, 10)
  if (since > until) throw bad('since must be earlier than until')
  const rows = db.prepare('SELECT * FROM instagram_account_insights WHERE ig_user_id = ? AND date >= ? AND date <= ? ORDER BY date').all(IG_USER_ID, since, until)
  const data = metrics.map((m) => type === 'time_series'
    ? { name: m, period: 'day', values: rows.map((r) => ({ value: r[m], end_time: `${r.date}T07:00:00+0000` })), ...ACCOUNT_METRICS[m], id: id(m, 'day') }
    : { name: m, period: 'day', total_value: { value: rows.reduce((s, r) => s + r[m], 0) }, ...ACCOUNT_METRICS[m], id: id(m, 'day') })
  return { data }
}

function mediaInsights(db, node, params) {
  const metrics = list(params.metric)
  if (!metrics.length) throw bad('The metric parameter is required')
  for (const m of metrics) {
    if (RETIRED.has(m)) throw bad(`The metric ${m} is no longer supported for this API version; use views`)
    if (!MEDIA_METRICS[m]) throw bad(`The value must be a valid insights metric: ${m}`)
  }
  return { data: metrics.map((m) => ({ name: m, period: 'lifetime', values: [{ value: node[m] }], title: MEDIA_METRICS[m], description: `${MEDIA_METRICS[m]} of the media (mock).`, id: `${node.media_id}/insights/${m}/lifetime` })) }
}

// Devuelve el cuerpo Graph, o lanza GraphError. Solo se invoca si isInstagramId(id).
export function handleInstagram(db, id, edge, params, baseUrl) {
  if (id === IG_USER_ID) {
    if (!edge) {
      const fields = list(params.fields)
      checkFields(fields, USER_FIELDS, 'IGUser')
      const mediaCount = db.prepare('SELECT COUNT(*) AS n FROM instagram_media_insights WHERE ig_user_id = ?').get(IG_USER_ID).n
      return pick({ id: IG_USER_ID, username: USERNAME, name: 'Oder Demo', followers_count: FOLLOWERS, follows_count: FOLLOWS, media_count: mediaCount }, fields)
    }
    if (edge === 'insights') return accountInsights(db, params)
    if (edge === 'media') {
      const fields = list(params.fields)
      checkFields(fields, MEDIA_FIELDS, 'IGMedia')
      const rows = db.prepare('SELECT * FROM instagram_media_insights WHERE ig_user_id = ? ORDER BY timestamp DESC, media_id').all(IG_USER_ID)
      return paginate(rows.map((r) => pick(mediaNode(r), fields)), params, baseUrl)
    }
    throw new GraphError(`(#100) Unknown path components: /${edge}`, { code: 2500, type: 'GraphMethodException' })
  }
  const node = db.prepare('SELECT * FROM instagram_media_insights WHERE media_id = ?').get(id)
  if (!node) throw new GraphError(`(#803) Some of the aliases you requested do not exist: ${id}`, { code: 803, type: 'OAuthException' })
  if (!edge) {
    const fields = list(params.fields)
    checkFields(fields, MEDIA_FIELDS, 'IGMedia')
    return pick(mediaNode(node), fields)
  }
  if (edge === 'insights') return mediaInsights(db, node, params)
  throw new GraphError(`(#100) Unknown path components: /${edge}`, { code: 2500, type: 'GraphMethodException' })
}
