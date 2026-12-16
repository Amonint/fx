export type ExportParams = {
  level?: string; fields?: string[]; breakdown?: string; datePreset?: string; since?: string; until?: string
  format: string; campaignName?: string; adsetName?: string; adName?: string
  network?: string; dataset?: string; columns?: string[]; structure?: string
}

// Returns an error message, or null when the file was downloaded.
export async function downloadExport(params: ExportParams): Promise<string | null> {
  if (!params.dataset && !params.fields?.length) return 'Selecciona al menos un campo.'
  const response = await fetch('/api/export', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(params) })
  if (!response.ok) return (await response.json().catch(() => ({}))).error ?? 'No se pudo generar el export.'
  const blob = await response.blob()
  const filename = /filename="(.+)"/.exec(response.headers.get('content-disposition') ?? '')?.[1] ?? `export.${params.format}`
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
  return null
}
