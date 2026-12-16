// Formato de error de Graph API: { error: { message, type, code, error_subcode, fbtrace_id } }
export class GraphError extends Error {
  constructor(message, { code = 100, type = 'GraphMethodException', subcode, status = 400 } = {}) {
    super(message)
    this.code = code
    this.type = type
    this.subcode = subcode
    this.status = status
  }
  toBody() {
    const error = { message: this.message, type: this.type, code: this.code, fbtrace_id: 'MOCK' + Math.random().toString(36).slice(2, 12).toUpperCase() }
    if (this.subcode) error.error_subcode = this.subcode
    return { error }
  }
}

export const invalidParam = (msg) => new GraphError(`(#100) ${msg}`, { code: 100, type: 'OAuthException' })
export const rateLimit = () => new GraphError('(#4) Application request limit reached', { code: 4, type: 'OAuthException', status: 429 })
export const unsupported = (msg) => new GraphError(`(#100) ${msg}`, { code: 100, type: 'GraphMethodException', subcode: 33 })
