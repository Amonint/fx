import { useEffect, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import BrandLogo from './BrandLogo'
import { cn } from '@/lib/utils'

type Spec = { dataset: string; fields: string[]; networks: string[]; crm: boolean; datePreset: string; structure: string; format: string }
type Dataset = { value: string; label: string; description: string; fields: { key: string; label: string; metric: boolean }[] }
type Config = { spec: Spec; datasets: Dataset[]; networks: [string, string][]; presets: { value: string; label: string }[]; pulls: { at: string; rows: number; format: string; demo?: boolean }[] }
type Preview = { headers: string[]; rows: Record<string, unknown>[]; total: number; since: string; until: string }

const API = '/api/integrations/powerbi-export'
const post = (body: unknown) => fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} className={cn('inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors', on ? 'border-primary bg-brand-soft text-primary' : 'text-muted-foreground hover:bg-subtle')}>
      {on && <Check className="size-3" />}{children}
    </button>
  )
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1.5"><p className="text-sm font-medium">{label}</p><div className="flex flex-wrap items-center gap-2">{children}</div></div>
}

export default function PowerBiUnifiedPanel({ token }: { token: string | null }) {
  const [config, setConfig] = useState<Config | null>(null)
  const [spec, setSpec] = useState<Spec | null>(null)
  const [saved, setSaved] = useState('')
  const [preview, setPreview] = useState<Preview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    fetch(API).then(async (r) => {
      const data = await r.json()
      if (!r.ok) return setError(data.error ?? 'No se pudo cargar la configuración.')
      setConfig(data); setSpec(data.spec); setSaved(JSON.stringify(data.spec))
    }).catch(() => setError('No se pudo cargar la configuración.'))
  }, [])

  // Vista previa de lo que está en pantalla, aunque aún no se haya guardado.
  useEffect(() => {
    if (!spec) return
    let stale = false
    post({ spec }).then(async (r) => {
      const data = await r.json()
      if (stale) return
      setPreview(r.ok ? data : null)
      setError(r.ok ? null : data.error ?? 'No se pudo generar la vista previa.')
    }).catch(() => !stale && setError('No se pudo generar la vista previa.'))
    return () => { stale = true }
  }, [spec])

  if (!config || !spec) return <Card><CardContent><p className={cn('text-sm', error ? 'text-destructive' : 'text-muted-foreground')}>{error ?? 'Cargando feed unificado…'}</p></CardContent></Card>

  const dataset = config.datasets.find((d) => d.value === spec.dataset)!
  const set = (change: Partial<Spec>) => setSpec({ ...spec, ...change })
  const toggle = (list: string[], key: string) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key])
  const dirty = JSON.stringify(spec) !== saved
  const url = `${window.location.origin}/api/feeds/unificado?token=${token ?? 'TU_TOKEN'}`

  async function save() {
    const res = await post({ spec, save: true })
    const data = await res.json()
    if (!res.ok) return setError(data.error ?? 'No se pudo guardar.')
    setSpec(data.spec); setSaved(JSON.stringify(data.spec)); setError(null)
  }

  const choice = (value: string, onChange: (v: string) => void, options: { value: string; label: string }[], label: string) => (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>{options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
    </Select>
  )

  return (
    <Card><CardContent className="space-y-4">
      <div>
        <h2 className="font-semibold">Feed unificado</h2>
        <p className="text-muted-foreground text-sm">Todas las redes y el cruce con el CRM en una sola URL. Datos de demostración.</p>
      </div>

      <Group label="Dataset">
        {config.datasets.map((d) => <Chip key={d.value} on={d.value === spec.dataset} onClick={() => set({ dataset: d.value, fields: d.fields.map((f) => f.key) })}>{d.label}</Chip>)}
        <p className="text-muted-foreground w-full text-xs">{dataset.description}</p>
      </Group>

      <Group label="Redes y fuentes">
        {config.networks.map(([key, label]) => <Chip key={key} on={spec.networks.includes(key)} onClick={() => set({ networks: toggle(spec.networks, key) })}><BrandLogo brand={key as 'meta'} className="size-3.5" />{label}</Chip>)}
        <Chip on={spec.crm} onClick={() => set({ crm: !spec.crm })}>CRM (leads y matrículas)</Chip>
      </Group>

      <Group label={`Campos (${spec.fields.length} de ${dataset.fields.length})`}>
        {dataset.fields.map((f) => <Chip key={f.key} on={spec.fields.includes(f.key)} onClick={() => set({ fields: toggle(spec.fields, f.key) })}>{f.label}</Chip>)}
      </Group>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="space-y-1"><p className="text-sm font-medium">Periodo</p>{choice(spec.datePreset, (datePreset) => set({ datePreset }), config.presets, 'Periodo')}</div>
        <div className="space-y-1"><p className="text-sm font-medium">Estructura</p>{choice(spec.structure, (structure) => set({ structure }), [{ value: 'flat', label: 'Tabla plana' }, { value: 'long', label: 'Tabla larga (métrica y valor)' }], 'Estructura')}</div>
        <div className="space-y-1"><p className="text-sm font-medium">Formato</p>{choice(spec.format, (format) => set({ format }), [{ value: 'csv', label: 'CSV' }, { value: 'json', label: 'JSON' }, { value: 'xlsx', label: 'Excel (XLSX)' }], 'Formato')}</div>
      </div>

      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      {preview && !error && (
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Vista previa <span className="text-muted-foreground font-normal">· {preview.total.toLocaleString('es-EC')} filas del {preview.since} al {preview.until}</span></p>
          <div className="max-h-72 overflow-auto rounded-lg border">
            <table className="w-full text-xs">
              <thead className="bg-subtle sticky top-0"><tr>{preview.headers.map((h) => <th key={h} className="px-2 py-1.5 text-left font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
              <tbody>{preview.rows.map((r, i) => <tr key={i} className="border-t">{preview.headers.map((h) => <td key={h} className="px-2 py-1.5 whitespace-nowrap">{String(r[h] ?? '')}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={save} disabled={!dirty || !!error}>{dirty ? 'Guardar configuración' : 'Configuración guardada'}</Button>
        {dirty && <p className="text-muted-foreground text-xs">La URL sigue entregando la última configuración guardada.</p>}
      </div>
      <div className="flex items-center gap-2">
        <code className="bg-subtle min-w-0 flex-1 truncate rounded-md px-2.5 py-1.5 text-xs">{url}</code>
        <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500) }}>
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{copied ? 'Copiado' : 'Copiar URL'}
        </Button>
      </div>
      {!token && <p className="text-muted-foreground text-xs">Activa la integración y reemplaza TU_TOKEN por el token (se muestra al activarla o regenerarla).</p>}

      {!!config.pulls.length && (
        <div className="space-y-1.5">
          <p className="text-sm font-medium">Historial de consultas</p>
          <ul className="divide-border max-h-48 divide-y overflow-auto rounded-lg border text-xs">
            {config.pulls.map((p) => (
              <li key={p.at} className="flex items-center justify-between gap-2 px-3 py-1.5">
                <span>{new Date(p.at).toLocaleString('es-EC')}</span>
                <span className="text-muted-foreground">{p.rows.toLocaleString('es-EC')} filas · {p.format.toUpperCase()}{p.demo && ' · demostración'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </CardContent></Card>
  )
}
