import { useEffect, useState } from 'react'
import { Plus } from 'lucide-react'
import BrandLogo from './BrandLogo'
import { InformesNav } from './InformesView'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { DATE_PRESETS, EXPORT_BREAKDOWNS, EXPORT_FIELDS, EXPORT_LEVELS } from '@/lib/export-catalog.mjs'
import { api, useApi, useJson } from '@/lib/useApi'
import { navigate } from '@/lib/useHashRoute'
import type { Route } from '@/lib/model.mjs'
import { cn } from '@/lib/utils'

type Spec = { format?: string; datePreset?: string; level?: string; breakdown?: string; fields?: string[]; dataset?: string; columns?: string[] }
type Template = { id: string; name: string; description: string; network: string; spec: Spec; recommended: boolean; usedCount: number; updatedAt: string }

const NETS = [['meta', 'Meta Ads'], ['instagram', 'Instagram'], ['whatsapp', 'WhatsApp'], ['google', 'Google Ads'], ['tiktok', 'TikTok Ads'], ['linkedin', 'LinkedIn Ads'], ['x', 'X Ads']] as const
const netLabel = (id: string) => NETS.find(([k]) => k === id)?.[1] ?? id
const formatLabel = (f?: string) => (f === 'csv' ? 'CSV' : f === 'pdf' ? 'PDF' : 'Excel')
const presetLabel = (v?: string) => DATE_PRESETS.find((p) => p.value === v)?.label ?? v ?? ''
const levelLabel = (v?: string) => EXPORT_LEVELS.find((p) => p.value === v)?.label ?? v ?? ''
const whenAgo = (iso?: string) => {
  if (!iso) return ''
  const days = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 86400000))
  if (days <= 0) return 'hoy'
  if (days === 1) return 'hace 1 día'
  if (days < 14) return `hace ${days} días`
  return `hace ${Math.round(days / 7)} sem`
}

function chips(t: Template) {
  const n = t.spec.fields?.length || t.spec.columns?.length || 0
  return [`${n} campos`, levelLabel(t.spec.level), formatLabel(t.spec.format)].filter(Boolean)
}

function Gallery({ tab, setTab }: { tab: 'mine' | 'recommended'; setTab: (t: 'mine' | 'recommended') => void }) {
  const { data, error, reload } = useApi<{ templates: Template[] }>('/api/templates')
  const [q, setQ] = useState('')
  const [net, setNet] = useState('todas')
  const all = data?.templates ?? []
  const list = all.filter((t) => (tab === 'recommended' ? t.recommended : true))
    .filter((t) => net === 'todas' || t.network === net)
    .filter((t) => !q.trim() || `${t.name} ${t.description}`.toLowerCase().includes(q.trim().toLowerCase()))

  async function remove(id: string) {
    if (!confirm('¿Eliminar esta plantilla? Los envíos que la usan quedan sin plantilla.')) return
    await api(`/api/templates/${id}`, 'DELETE')
    reload()
  }

  return (
    <section className="w-full space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Informes</p>
          <h1 className="text-foreground mt-1 text-2xl font-semibold tracking-tight">Plantillas</h1>
          <p className="text-muted-foreground mt-1 text-sm">Combinaciones de campos y parámetros para exportar o programar.</p>
        </div>
        <Button onClick={() => navigate('/informes/plantillas/nueva')}><Plus className="size-4" />Nueva plantilla</Button>
      </div>
      <InformesNav current="plantillas" />
      <div className="flex flex-wrap items-center gap-2">
        <div className="border-border flex rounded-lg border text-sm">
          {([['mine', 'Mis plantillas'], ['recommended', 'Recomendadas']] as const).map(([k, label]) => (
            <button key={k} type="button" onClick={() => setTab(k)} className={cn('px-3 py-1.5', tab === k ? 'bg-subtle text-foreground font-medium' : 'text-muted-foreground')}>{label}</button>
          ))}
        </div>
        <input aria-label="Buscar plantilla" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar plantilla…" className="border-input min-w-40 flex-1 rounded-lg border bg-transparent px-2.5 py-1.5 text-sm" />
        <select aria-label="Red" value={net} onChange={(e) => setNet(e.target.value)} className="border-input rounded-lg border bg-transparent px-2.5 py-1.5 text-sm">
          <option value="todas">Todas</option>
          {NETS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      {!data && !error && <p className="text-muted-foreground text-sm">Cargando plantillas…</p>}
      {data && !list.length && <p className="text-muted-foreground py-10 text-center text-sm">{tab === 'recommended' ? 'No hay plantillas recomendadas con este filtro.' : 'Aún no hay plantillas. Crea una o parte de una recomendada.'}</p>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((t) => (
          <Card key={t.id}><CardContent className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-medium"><BrandLogo brand={t.network as 'meta'} />{t.name}</div>
              {t.recommended && <span className="bg-subtle text-muted-foreground rounded-full px-2 py-0.5 text-[11px]">Recomendada</span>}
            </div>
            <p className="text-muted-foreground text-xs">{netLabel(t.network)} · {t.description}</p>
            <div className="flex flex-wrap gap-1">{chips(t).map((c) => <span key={c} className="bg-subtle rounded-full px-2 py-0.5 text-[11px]">{c}</span>)}</div>
            <p className="text-muted-foreground text-xs">Usada {t.usedCount} veces · Editada {whenAgo(t.updatedAt)}</p>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => navigate(`/informes/plantillas/${t.id}`)}>Editar</Button>
              <Button size="sm" variant="outline" onClick={() => navigate(`/informes/programados/nuevo?plantilla=${t.id}`)}>Programar</Button>
              {!t.recommended && <button type="button" className="text-destructive text-xs" onClick={() => remove(t.id)}>Eliminar</button>}
            </div>
          </CardContent></Card>
        ))}
      </div>
      <p className="text-muted-foreground text-xs">Puedes programar cualquier plantilla como envío por correo. <a href="#/informes/programados" className="text-primary underline">Ir a Envíos programados</a></p>
    </section>
  )
}

const emptyForm = { name: '', description: '', network: 'meta', format: 'xlsx', datePreset: 'last_7d', level: 'campaign', breakdown: 'none', fields: ['spend', 'leads'] as string[] }

function Editor({ id }: { id: string }) {
  const isNew = id === 'nueva'
  const loaded = useJson<{ template: Template }>(isNew ? null : `/api/templates/${id}`)
  const [form, setForm] = useState(emptyForm)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const set = (patch: Partial<typeof emptyForm>) => setForm((f) => ({ ...f, ...patch }))

  useEffect(() => {
    const t = loaded.data?.template
    if (!t) return
    setForm({
      name: t.name, description: t.description, network: t.network,
      format: t.spec.format ?? 'xlsx', datePreset: t.spec.datePreset ?? 'last_7d',
      level: t.spec.level ?? 'campaign', breakdown: t.spec.breakdown ?? 'none',
      fields: t.spec.fields?.length ? t.spec.fields : t.spec.columns ?? ['spend', 'leads'],
    })
  }, [loaded.data])

  async function save() {
    setSaving(true); setError(null)
    const spec = { format: form.format, datePreset: form.datePreset, level: form.level, breakdown: form.breakdown, fields: form.fields }
    try {
      if (isNew) await api('/api/templates', 'POST', { name: form.name, description: form.description, network: form.network, spec })
      else await api(`/api/templates/${id}`, 'PUT', { name: form.name, description: form.description, network: form.network, spec })
      navigate('/informes/plantillas')
    } catch (e) { setError((e as Error).message) }
    finally { setSaving(false) }
  }

  const toggle = (key: string) => set({ fields: form.fields.includes(key) ? form.fields.filter((k) => k !== key) : [...form.fields, key] })
  const relative = DATE_PRESETS.filter((p) => p.value !== 'custom' && p.value !== 'today' && p.value !== 'maximum')

  return (
    <section className="w-full space-y-4">
      <div>
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Informes</p>
        <h1 className="text-foreground mt-1 text-2xl font-semibold tracking-tight">{isNew ? 'Nueva plantilla' : 'Editar plantilla'}</h1>
        <p className="text-muted-foreground mt-1 text-sm">Elige los campos y el rango relativo. Quedarán para reutilizarlos en exportaciones y envíos.</p>
      </div>
      {loaded.error && <p role="alert" className="text-destructive text-sm">{loaded.error}</p>}
      <Card><CardContent className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2"><label className="text-sm font-medium">Nombre</label><input aria-label="Nombre" value={form.name} onChange={(e) => set({ name: e.target.value })} className="border-input w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-sm" /></div>
        <div className="space-y-1 sm:col-span-2"><label className="text-sm font-medium">Descripción (opcional)</label><textarea aria-label="Descripción" value={form.description} onChange={(e) => set({ description: e.target.value })} rows={2} className="border-input w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-sm" /></div>
        <div className="space-y-1"><label className="text-sm font-medium">Red</label><select aria-label="Red" value={form.network} onChange={(e) => set({ network: e.target.value })} className="border-input w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-sm">{NETS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
        <div className="space-y-1"><label className="text-sm font-medium">Rango de fechas relativo</label><select aria-label="Rango de fechas relativo" value={form.datePreset} onChange={(e) => set({ datePreset: e.target.value })} className="border-input w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-sm">{relative.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select></div>
        <div className="space-y-1"><label className="text-sm font-medium">Nivel</label><select aria-label="Nivel" value={form.level} onChange={(e) => set({ level: e.target.value })} className="border-input w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-sm">{EXPORT_LEVELS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select></div>
        <div className="space-y-1"><label className="text-sm font-medium">Desglose</label><select aria-label="Desglose" value={form.breakdown} onChange={(e) => set({ breakdown: e.target.value })} className="border-input w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-sm">{EXPORT_BREAKDOWNS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select></div>
        <div className="space-y-1"><label className="text-sm font-medium">Formato</label><select aria-label="Formato" value={form.format} onChange={(e) => set({ format: e.target.value })} className="border-input w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-sm"><option value="xlsx">Excel (.xlsx)</option><option value="csv">CSV</option></select></div>
      </CardContent></Card>
      <Card><CardContent className="space-y-2">
        <h2 className="text-sm font-semibold">Campos a exportar</h2>
        <div className="divide-border divide-y rounded-lg border">
          {EXPORT_FIELDS.map((f) => (
            <label key={f.key} className="hover:bg-subtle flex cursor-pointer items-start gap-3 px-3 py-2 text-sm">
              <input type="checkbox" className="mt-0.5" checked={form.fields.includes(f.key)} onChange={() => toggle(f.key)} />
              <span><span className="font-medium">{f.label}</span><span className="text-muted-foreground block text-xs">{f.description}</span></span>
            </label>
          ))}
        </div>
        <p className="text-muted-foreground text-xs">{form.fields.length} campos · {levelLabel(form.level)} · {presetLabel(form.datePreset)} · {formatLabel(form.format)}</p>
      </CardContent></Card>
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      <div className="flex justify-between">
        <Button variant="ghost" onClick={() => navigate('/informes/plantillas')}>Cancelar</Button>
        <Button disabled={saving || !form.name.trim() || !form.fields.length} onClick={save}>{saving ? 'Guardando…' : 'Guardar plantilla'}</Button>
      </div>
    </section>
  )
}

export default function TemplatesView({ route }: { route: Route }) {
  const [tab, setTab] = useState<'mine' | 'recommended'>('mine')
  if (route.sub) return <Editor id={route.sub} />
  return <Gallery tab={tab} setTab={setTab} />
}
