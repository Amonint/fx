const defaultModel = 'gemini-3.5-flash-lite'

export function geminiModel() {
  return import.meta.env?.GEMINI_MODEL || process.env.GEMINI_MODEL || defaultModel
}

export const geminiBaseUrl = 'https://generativelanguage.googleapis.com/v1beta/openai'

export function geminiProvider(model = geminiModel()) {
  return {
    name: 'gemini',
    baseUrl: geminiBaseUrl,
    models: {
      [model]: { contextWindow: 1_000_000, maxOutputTokens: 1200, supportsToolUse: true },
    },
  }
}

export function geminiCredentials() {
  const apiKey = import.meta.env?.GEMINI_API_KEY || process.env.GEMINI_API_KEY
  if (!apiKey) throw Object.assign(new Error('Set GEMINI_API_KEY before starting the BI example.'), { status: 503 })
  return { apiKey }
}

export function normalizeGeminiChunk(chunk) {
  if (!chunk || typeof chunk !== 'object' || !Array.isArray(chunk.choices)) return chunk
  const choices = chunk.choices.map((choice) => {
    const normalized = { ...choice, index: Number.isInteger(choice.index) ? choice.index : 0 }
    if (typeof normalized.finish_reason === 'string') {
      normalized.finish_reason = ({ STOP: 'stop', TOOL_CALLS: 'tool_calls', MAX_TOKENS: 'length' })[normalized.finish_reason] || normalized.finish_reason.toLowerCase()
    }
    if (normalized.delta && typeof normalized.delta === 'object') {
      const delta = { ...normalized.delta }
      if (Array.isArray(delta.tool_calls)) {
        delta.tool_calls = delta.tool_calls.map((call, index) => ({
          ...call,
          index: Number.isInteger(call.index) ? call.index : index,
          id: call.id || `gemini-call-${Number.isInteger(call.index) ? call.index : index}`,
          type: call.type || 'function',
          ...(call.function ? { function: { ...call.function, ...(typeof call.function.arguments === 'string' ? {} : { arguments: JSON.stringify(call.function.arguments ?? {}) }) } } : {}),
        }))
      }
      normalized.delta = delta
    }
    return normalized
  })
  return { ...chunk, id: chunk.id || 'gemini-response', model: chunk.model || geminiModel(), choices }
}

export function rememberThoughtSignatures(chunk, signatures) {
  for (const choice of chunk?.choices || []) {
    for (const call of choice.delta?.tool_calls || []) {
      const signature = call.extra_content?.google?.thought_signature
      if (typeof signature !== 'string' || !signature) continue
      if (call.id) signatures.set(call.id, signature)
      if (call.function?.name) signatures.set(`name:${call.function.name}`, signature)
    }
  }
}

export function injectThoughtSignatures(body, signatures) {
  for (const message of body.messages || []) {
    if (message.role !== 'assistant') continue
    for (const call of message.tool_calls || []) {
      const name = call.function?.name
      const signature = signatures.get(call.id) || (name && signatures.get(`name:${name}`))
      if (!signature || call.extra_content?.google?.thought_signature) continue
      call.extra_content = {
        ...(call.extra_content || {}),
        google: { ...(call.extra_content?.google || {}), thought_signature: signature },
      }
    }
  }
  return body
}

export function normalizeGeminiStream(source, signatures = null) {
  const lines = source.split(/\r?\n/)
  const chunks = []
  const parsed = new Map()
  for (const [index, line] of lines.entries()) {
    if (!line.startsWith('data:') || line.trim() === 'data: [DONE]') continue
    try {
      const chunk = normalizeGeminiChunk(JSON.parse(line.slice(5).trim()))
      chunks.push(chunk)
      parsed.set(index, chunk)
      if (signatures) rememberThoughtSignatures(chunk, signatures)
    } catch {}
  }
  const hasToolCalls = chunks.some((chunk) => chunk.choices?.some((choice) => choice.delta?.tool_calls?.length))
  const terminalReason = hasToolCalls
    ? 'tool_calls'
    : chunks.flatMap((chunk) => chunk.choices || []).map((choice) => choice.finish_reason).find(Boolean) || 'stop'
  let terminalSeen = false
  return lines.flatMap((line, index) => {
    if (!line.startsWith('data:') || line.trim() === 'data: [DONE]') return [line]
    const chunk = parsed.get(index)
    if (!chunk) return [line]
    if (!chunk.choices?.length) return [line]
    const choice = chunk.choices[0]
    if (terminalSeen && !chunk.usage) return []
    if (terminalSeen) choice.delta = {}
    if (choice.finish_reason || terminalSeen) {
      choice.finish_reason = terminalReason
      terminalSeen = true
    }
    return [`data: ${JSON.stringify(chunk)}`]
  }).join('\n')
}

export function createGeminiFetch() {
  const signatures = new Map()
  return async function geminiFetch(input, init) {
    let request = new Request(input, init)
    if (request.method === 'POST' && request.url.includes('/chat/completions') && request.body) {
      const body = injectThoughtSignatures(await request.json(), signatures)
      request = new Request(request, { body: JSON.stringify(body) })
    }
    const response = await globalThis.fetch(request)
    if (!response.ok || !response.body) return response
    const contentType = response.headers.get('content-type') || ''
    if (!contentType.includes('text/event-stream')) return response
    const source = await response.text()
    const body = normalizeGeminiStream(source, signatures)
    const headers = new Headers(response.headers)
    headers.delete('content-length')
    headers.delete('content-encoding')
    return new Response(body, { status: response.status, headers })
  }
}
