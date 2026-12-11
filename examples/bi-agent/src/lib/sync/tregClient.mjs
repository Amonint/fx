/** Cliente HTTP mínimo para el proxy Treg (secretos solo en servidor). */

export function tregConfig() {
  const baseUrl = (process.env.TREG_BASE_URL || 'https://treg.to').replace(/\/+$/, '')
  const token = process.env.TREG_TOKEN?.trim() || ''
  const actId = process.env.TREG_META_ACT_ID?.trim() || ''
  return { baseUrl, token, actId }
}

export function requireTregConfig({ needAct = false } = {}) {
  const cfg = tregConfig()
  if (!cfg.token) throw new Error('Falta TREG_TOKEN en el entorno del servidor.')
  if (needAct && !cfg.actId) throw new Error('Falta TREG_META_ACT_ID en el entorno del servidor.')
  return cfg
}

/**
 * @param {string} upstreamUrl URL absoluta de la API (p. ej. Graph), o ruta relativa bajo /call/
 * @param {{ method?: string, body?: unknown, headers?: Record<string,string>, signal?: AbortSignal }} [opts]
 */
export async function tregCall(upstreamUrl, opts = {}) {
  const { baseUrl, token } = requireTregConfig()
  const method = opts.method || 'GET'
  const target = upstreamUrl.startsWith('http')
    ? `${baseUrl}/call/${upstreamUrl}`
    : `${baseUrl}/call/${upstreamUrl.replace(/^\//, '')}`
  const res = await fetch(target, {
    method,
    headers: {
      'X-Treg-Token': token,
      ...(opts.body ? { 'content-type': 'application/json' } : {}),
      ...opts.headers,
    },
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
    signal: opts.signal,
  })
  const text = await res.text()
  if (res.status === 402) {
    throw Object.assign(new Error('Saldo Treg insuficiente (402). Recarga o usa BYOK.'), { status: 402, detail: text })
  }
  if (!res.ok) {
    throw Object.assign(new Error(`Treg upstream respondió ${res.status}`), { status: res.status, detail: text.slice(0, 2000) })
  }
  try {
    return text ? JSON.parse(text) : null
  } catch {
    return text
  }
}