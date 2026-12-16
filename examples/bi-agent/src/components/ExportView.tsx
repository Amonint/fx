import { useEffect, useState } from 'react'
import { ChevronDown, ChevronRight, Search, X } from 'lucide-react'
import NetworkExportPanel from './NetworkExportPanel'
import BrandLogo from './BrandLogo'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { downloadExport } from '@/lib/downloadExport'
import { useUser } from './session'
import { navigate } from '@/lib/useHashRoute'
import { resolvePeriod } from '@/lib/period.mjs'
import type { Query } from '@/lib/model.mjs'
import { cn } from '@/lib/utils'
import type { ExportParams } from '@/lib/downloadExport'

type Option = { value: string; label: string }
type Field = { key: string; label: string; description: string }
type Catalog = { levels: Option[]; fields: Field[]; breakdowns: Option[]; datePresets: Option[]; breakdownFields: Record<string, string[]> }
type Spec = Omit<ExportParams, 'format'>

const groups: { title: string; keys: string[] }[] = [
  { title: 'Métricas de costo', keys: ['spend', 'cpc', 'cpm', 'target_cpl'] },
  { title: 'Métricas de rendimiento', keys: ['impressions', 'reach', 'clicks', 'ctr', 'frequency'] },
  { title: 'Conversiones', keys: ['leads', 'conversions'] },
  { title: 'Mensajería', keys: ['conversations_started', 'first_replies', 'conversations_replied'] },
  { title: 'Engagement', keys: ['inline_link_clicks', 'post_engagement', 'video_views'] },
]

function Param({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1"><label className="text-sm font-medium">{label}</label>{children}</div>
}

function Pick({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: Option[] }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger aria-label={label} className="w-full"><SelectValue /></SelectTrigger>
      <SelectContent>{options.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
    </Select>
  )
}

const networks = [['meta', 'Meta Ads'], ['instagram', 'Instagram'], ['tiktok', 'TikTok Ads'], ['linkedin', 'LinkedIn Ads'], ['x', 'X Ads'], ['google', 'Google Ads'], ['crm', 'CRM (agregado, sin personas)']] as const
type NetworkKey = (typeof networks)[number][0]

// El periodo común (?periodo=) fija el rango inicial. Los relativos que el export entiende igual se conservan
// (sirven para feeds); el resto pasa a fechas exactas, siempre días cerrados.
function initialRange({ periodo, since, until }: Query) {
  try {
    const p = resolvePeriod(periodo, { since, until })
    return ['last_7d', 'last_30d', 'last_90d', 'last_6m'].includes(p.preset) ? { preset: p.preset, since: '', until: '' } : { preset: 'custom', since: p.since, until: p.until }
  } catch {
    return { preset: 'last_30d', since: '', until: '' }
  }
}

// Campos de Meta Ads con nivel, desglose y fechas. Reporta el spec al padre.
function MetaPicker({ range, onSpec, onFeedBlocked }: { range: ReturnType<typeof initialRange>; onSpec: (spec: Spec | null) => void; onFeedBlocked: (why: string | null) => void }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [selected, setSelected] = useState<string[]>(['impressions', 'spend', 'leads'])
  const [open, setOpen] = useState<string[]>(['Métricas de costo', 'Métricas de rendimiento'])
  const [query, setQuery] = useState('')
  const [level, setLevel] = useState('campaign')
  const [breakdown, setBreakdown] = useState('none')
  const [datePreset, setDatePreset] = useState(range.preset)
  const [since, setSince] = useState(range.since)
  const [until, setUntil] = useState(range.until)

  useEffect(() => { fetch('/api/export').then((r) => r.json()).then(setCatalog) }, [])
  const allowed = breakdown === 'none' ? null : catalog?.breakdownFields[breakdown] ?? null
  const usable = (key: string) => !allowed || allowed.includes(key)
  const chosen = selected.filter(usable)
  useEffect(() => {
    onSpec(chosen.length ? { network: 'meta', level, fields: chosen, breakdown, datePreset, since, until } : null)
    onFeedBlocked(datePreset === 'custom' ? 'Para un feed usa un rango relativo (ej. Último mes), así se actualiza solo.' : null)
  }, [selected, level, breakdown, datePreset, since, until, catalog])

  const byKey = Object.fromEntries((catalog?.fields ?? []).map((f) => [f.key, f]))
  const toggle = (key: string) => setSelected((s) => (s.includes(key) ? s.filter((k) => k !== key) : [...s, key]))
  const q = query.trim().toLowerCase()
  const visible = groups.map((g) => ({ ...g, fields: g.keys.map((k) => byKey[k]).filter((f): f is Field => !!f && (!q || f.label.toLowerCase().includes(q) || f.key.includes(q))) })).filter((g) => g.fields.length)

  if (!catalog) return <p className="text-muted-foreground text-sm">Cargando opciones…</p>
  return (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_20rem]">
          <Card><CardContent className="space-y-3">
            <label className="border-input flex items-center gap-2 rounded-lg border px-2.5 py-1.5"><Search className="text-muted-foreground size-4" /><input aria-label="Buscar campo" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar campo (ej. CPL, impresiones, alcance)…" className="flex-1 bg-transparent text-sm outline-none" /></label>
            <div className="divide-border divide-y rounded-lg border">
              {visible.map((g) => {
                const isOpen = !!q || open.includes(g.title)
                const count = g.fields.filter((f) => chosen.includes(f.key)).length
                return (
                  <div key={g.title}>
                    <button className="hover:bg-subtle flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-semibold" onClick={() => setOpen((o) => (o.includes(g.title) ? o.filter((t) => t !== g.title) : [...o, g.title]))}>
                      {isOpen ? <ChevronDown className="size-4" /> : <ChevronRight className="size-4" />}{g.title}
                      <span className="text-muted-foreground ml-auto text-xs font-normal">{count}/{g.fields.length} seleccionados</span>
                    </button>
                    {isOpen && g.fields.map((f) => (
                      <label key={f.key} className={cn('hover:bg-subtle flex items-start gap-3 px-3 py-2 pl-9 text-sm', usable(f.key) ? 'cursor-pointer' : 'opacity-40')}>
                        <input type="checkbox" className="mt-0.5" disabled={!usable(f.key)} checked={chosen.includes(f.key)} onChange={() => toggle(f.key)} />
                        <span><span className="font-medium">{f.label}</span><span className="text-muted-foreground block text-xs">{usable(f.key) ? f.description : 'No disponible con este desglose'}</span></span>
                      </label>
                    ))}
                  </div>
                )
              })}
              {!visible.length && <p className="text-muted-foreground p-3 text-sm">Sin resultados.</p>}
            </div>
          </CardContent></Card>

          <div className="space-y-4">
            <Card><CardContent className="space-y-2">
              <div className="flex items-center justify-between"><h2 className="text-sm font-semibold">Columnas elegidas <span className="bg-brand-soft text-primary ml-1 rounded-full px-2 text-xs">{selected.length}</span></h2>{!!selected.length && <button className="text-primary text-xs" onClick={() => setSelected([])}>Quitar todas</button>}</div>
              <ul className="space-y-1">
                {chosen.map((k) => <li key={k} className="bg-subtle flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm">{byKey[k]?.label ?? k}<button aria-label={`Quitar ${byKey[k]?.label ?? k}`} onClick={() => toggle(k)}><X className="text-muted-foreground size-3.5" /></button></li>)}
                {!chosen.length && <li className="text-muted-foreground text-sm">Ninguna columna elegida.</li>}
              </ul>
            </CardContent></Card>
            <Card><CardContent className="space-y-3">
              <h2 className="text-sm font-semibold">Parámetros</h2>
              <Param label="Rango de fechas"><Pick label="Rango de fechas" value={datePreset} onChange={setDatePreset} options={catalog.datePresets} /></Param>
              {datePreset === 'custom' && <div className="flex gap-2">{[[since, setSince], [until, setUntil]].map(([v, set], i) => <input key={i} aria-label={i ? 'Hasta' : 'Desde'} type="date" value={v as string} onChange={(e) => (set as (s: string) => void)(e.target.value)} className="border-input flex-1 rounded-md border bg-transparent px-2 py-1 text-sm" />)}</div>}
              <Param label="Nivel"><Pick label="Nivel" value={level} onChange={setLevel} options={catalog.levels} /></Param>
              <Param label="Desagregar por"><Pick label="Desagregar por" value={breakdown} onChange={setBreakdown} options={catalog.breakdowns} /></Param>
            </CardContent></Card>
          </div>
        </div>
  )
}

export default function ExportView({ query }: { query: Query }) {
  // El feed se administra en Power BI, que es solo de administrador.
  const viewer = useUser()?.role === 'viewer'
  const range = initialRange(query)
  const [network, setNetwork] = useState<NetworkKey>(() => networks.find(([k]) => k === query.red)?.[0] ?? 'meta')
  const [spec, setSpec] = useState<Spec | null>(null)
  const [blocked, setBlocked] = useState<string | null>(null)
  const [format, setFormat] = useState('csv')
  const [structure, setStructure] = useState('flat')
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null)
  const [busy, setBusy] = useState(false)
  const [naming, setNaming] = useState(false)
  const [feedName, setFeedName] = useState('')

  useEffect(() => { setSpec(null); setBlocked(null); setMsg(null) }, [network])

  async function download() {
    if (!spec) return
    setBusy(true)
    const error = await downloadExport({ ...spec, format, structure })
    setMsg(error ? { text: error, error: true } : null)
    setBusy(false)
  }

  async function saveFeed() {
    if (!spec || !feedName.trim()) return
    setBusy(true)
    const res = await fetch('/api/feeds', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: feedName.trim(), spec: { ...spec, structure } }) })
    const data = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) return setMsg({ text: data.error ?? 'No se pudo guardar el feed.', error: true })
    setNaming(false); setFeedName('')
    navigate('/datos/exportar/integraciones')
  }

  return (
    <section className="w-full space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">Exportar datos</h1>
          <p className="text-muted-foreground mt-1 text-sm">Elige la red, los campos y la estructura. Descarga el archivo o guárdalo como feed para que Power BI lo consulte solo.</p>
        </div>
        <div className="w-56 space-y-1">
          <label className="text-sm font-medium">Red social</label>
          <Select value={network} onValueChange={(v) => setNetwork(v as NetworkKey)}>
            <SelectTrigger aria-label="Red social" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {networks.map(([k, l]) => <SelectItem key={k} value={k}><span className="flex items-center gap-2"><BrandLogo brand={k} />{l}</span></SelectItem>)}
              <SelectItem value="whatsapp" disabled><span className="flex items-center gap-2"><BrandLogo brand="whatsapp" />WhatsApp (próximamente)</span></SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {network !== 'meta' && <p role="note" className="bg-amber-soft text-foreground rounded-lg px-3 py-2 text-sm">El periodo de la barra <b>no se aplica</b> a las tablas de {networks.find(([k]) => k === network)?.[1]}: se descargan completas, {['instagram', 'google', 'crm'].includes(network) ? 'con todo el historial de la demo' : 'con los últimos 7 días cerrados que guarda la demo'}. Solo Meta Ads filtra por fechas.</p>}

      {network === 'meta' ? <MetaPicker key={`${query.periodo}${query.since}${query.until}`} range={range} onSpec={setSpec} onFeedBlocked={setBlocked} /> : <NetworkExportPanel key={network} network={network} onSpec={setSpec} />}

      <div className="border-border bg-surface/95 sticky bottom-0 z-30 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 backdrop-blur md:px-4 md:py-3">
        <p className={cn('text-sm', msg?.error ? 'text-destructive' : 'text-muted-foreground')}>{msg?.text ?? blocked ?? (spec ? `${networks.find(([k]) => k === network)?.[1]} · ${format.toUpperCase()} · ${structure === 'long' ? 'tabla larga' : 'tabla plana'}` : 'Elige al menos un campo.')}</p>
        <div className="flex flex-wrap items-center gap-2">
          <div className="w-36"><Pick label="Estructura" value={structure} onChange={setStructure} options={[{ value: 'flat', label: 'Tabla plana' }, { value: 'long', label: 'Tabla larga' }]} /></div>
          <div className="w-28"><Pick label="Formato" value={format} onChange={setFormat} options={[{ value: 'csv', label: 'CSV' }, { value: 'xlsx', label: 'XLSX' }]} /></div>
          {naming ? (
            <>
              <input autoFocus aria-label="Nombre del feed" value={feedName} onChange={(e) => setFeedName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && saveFeed()} placeholder="Nombre del feed" className="border-input w-44 rounded-md border bg-transparent px-2 py-1.5 text-sm" />
              <Button onClick={saveFeed} disabled={busy || !feedName.trim()}>Guardar</Button>
              <Button variant="ghost" onClick={() => setNaming(false)}>Cancelar</Button>
            </>
          ) : (
            <>
              {!viewer && <Button variant="outline" onClick={() => setNaming(true)} disabled={!spec || !!blocked}>Guardar feed para Power BI</Button>}
              <Button onClick={download} disabled={busy || !spec}>{busy ? 'Generando…' : 'Descargar'}</Button>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
