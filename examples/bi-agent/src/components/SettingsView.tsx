import { useEffect, useState, type ReactNode } from 'react'
import AgentSettingsView from './AgentSettingsView'
import MemoryView from './MemoryView'
import UsersView from './UsersView'
import { logout, useUser } from './session'
import { SectionNav } from './ui/panel'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { FUNNEL_STAGES, getStageLabels, PRODUCT_NAME } from '@/lib/tenant.mjs'
import { blockedReason, parseHash, SETTINGS_EXTRA, SETTINGS_TABS } from '@/lib/model.mjs'
import {
  APPEARANCE_STORAGE_KEY, CURRENCIES, DATE_FORMATS, DEMO_PROFILE, LANGUAGES, NOTIFICATION_EVENTS,
  NUMBER_FORMATS, TIME_ZONES, applyAppearance, formatPreview, previewExportFilename,
} from '@/lib/userSettingsDefaults.mjs'
import { api, useJson } from '@/lib/useApi'
import { useSources } from '@/lib/status'
import { cn } from '@/lib/utils'

type Settings = Awaited<ReturnType<typeof import('../lib/userSettings.mjs').getUserSettings>>

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block space-y-1 text-sm"><span className="font-medium">{label}</span>{children}</label>
}

function Select({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; label: string }) {
  return <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className="border-input w-full rounded-[4px] border bg-transparent px-2.5 py-1.5 text-sm">{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
}

function Input({ label, value, onChange, type = 'text' }: { label: string; value: string; onChange: (v: string) => void; type?: string }) {
  return <input aria-label={label} type={type} value={value} onChange={(e) => onChange(e.target.value)} className="border-input w-full rounded-[4px] border bg-transparent px-2.5 py-1.5 text-sm" />
}

function useSettings() {
  const remote = useJson<Settings>('/api/settings')
  const [draft, setDraft] = useState<Settings | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  useEffect(() => { if (remote.data) setDraft(remote.data) }, [remote.data])
  useEffect(() => {
    if (!draft?.appearance) return
    applyAppearance(draft.appearance)
    try { localStorage.setItem(APPEARANCE_STORAGE_KEY, JSON.stringify(draft.appearance)) } catch { /* ignore */ }
  }, [draft?.appearance])
  async function save() {
    if (!draft) return
    setSaving(true); setError(null); setSaved(false)
    try {
      const next = await api<Settings>('/api/settings', 'PUT', draft)
      setDraft(next); setSaved(true)
    } catch (e) { setError((e as Error).message) }
    finally { setSaving(false) }
  }
  return { draft, setDraft, error: error ?? remote.error, saving, saved, save, loading: !draft && !remote.error }
}

function ProfileRegion({ draft, setDraft }: { draft: Settings; setDraft: (s: Settings) => void }) {
  const user = useUser()
  const preview = formatPreview(draft.profile)
  const p = draft.profile
  const set = (patch: Partial<Settings['profile']>) => setDraft({ ...draft, profile: { ...p, ...patch } })
  return (
    <section className="mx-auto w-full max-w-3xl space-y-4">
      <div>
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">Perfil y región</h1>
        <p className="text-muted-foreground mt-1 text-sm">{PRODUCT_NAME} · cuenta de trabajo de {DEMO_PROFILE.company}.</p>
      </div>
      <Card><CardContent className="grid gap-4 sm:grid-cols-2">
        <Field label="Nombre"><Input label="Nombre" value={p.name} onChange={(v) => set({ name: v })} /></Field>
        <Field label="Correo"><Input label="Correo" type="email" value={p.email} onChange={(v) => set({ email: v })} /></Field>
        <Field label="Empresa"><Input label="Empresa" value={p.company} onChange={(v) => set({ company: v })} /></Field>
        <Field label="Cargo"><Input label="Cargo" value={p.title} onChange={(v) => set({ title: v })} /></Field>
        <Field label="Idioma"><Select label="Idioma" value={p.language} onChange={(v) => set({ language: v })} options={LANGUAGES} /></Field>
        <Field label="Zona horaria"><Select label="Zona horaria" value={p.timeZone} onChange={(v) => set({ timeZone: v })} options={TIME_ZONES} /></Field>
        <Field label="Moneda"><Select label="Moneda" value={p.currency} onChange={(v) => set({ currency: v })} options={CURRENCIES} /></Field>
        <Field label="Formato de fecha"><Select label="Formato de fecha" value={p.dateFormat} onChange={(v) => set({ dateFormat: v })} options={DATE_FORMATS} /></Field>
        <Field label="Formato de números"><Select label="Formato de números" value={p.numberFormat} onChange={(v) => set({ numberFormat: v })} options={NUMBER_FORMATS} /></Field>
        <Field label="Primer día de la semana"><Select label="Primer día de la semana" value={p.weekStart} onChange={(v) => set({ weekStart: v })} options={[{ value: 'monday', label: 'Lunes' }, { value: 'sunday', label: 'Domingo' }]} /></Field>
      </CardContent></Card>
      <Card><CardContent className="space-y-1 text-sm">
        <p className="font-medium">Vista previa</p>
        <p className="text-muted-foreground">Fecha {preview.date} · número {preview.number} · {preview.money}</p>
        {user && <Button className="mt-3" variant="outline" onClick={logout}>Cerrar sesión</Button>}
      </CardContent></Card>
    </section>
  )
}

function ExportSettings({ draft, setDraft }: { draft: Settings; setDraft: (s: Settings) => void }) {
  const e = draft.export
  const set = (patch: Partial<Settings['export']>) => setDraft({ ...draft, export: { ...e, ...patch } })
  return (
    <section className="mx-auto w-full max-w-3xl space-y-4">
      <div>
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">Exportación</h1>
        <p className="text-muted-foreground mt-1 text-sm">Valores por defecto al descargar tablas desde Datos.</p>
      </div>
      <Card><CardContent className="grid gap-4 sm:grid-cols-2">
        <Field label="Formato"><Select label="Formato" value={e.format} onChange={(v) => set({ format: v })} options={[{ value: 'xlsx', label: 'Excel (.xlsx)' }, { value: 'csv', label: 'CSV' }]} /></Field>
        <Field label="Separador CSV"><Select label="Separador CSV" value={e.csvSeparator} onChange={(v) => set({ csvSeparator: v })} options={[{ value: ';', label: '; (punto y coma)' }, { value: ',', label: ', (coma)' }, { value: '\t', label: 'Tabulador' }]} /></Field>
        <Field label="Codificación CSV"><Select label="Codificación CSV" value={e.csvEncoding} onChange={(v) => set({ csvEncoding: v })} options={[{ value: 'utf8-bom', label: 'UTF-8 con BOM' }, { value: 'utf8', label: 'UTF-8' }]} /></Field>
        <Field label="Encabezados"><Select label="Encabezados" value={e.headers} onChange={(v) => set({ headers: v })} options={[{ value: 'es', label: 'Español' }, { value: 'tech', label: 'Técnicos' }, { value: 'both', label: 'Ambos' }]} /></Field>
        <Field label="Conservar historial"><Select label="Conservar historial" value={String(e.retainDays)} onChange={(v) => set({ retainDays: Number(v) })} options={[{ value: '7', label: '7 días' }, { value: '30', label: '30 días' }, { value: '90', label: '90 días' }]} /></Field>
        <div className="sm:col-span-2 space-y-2">
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={e.includeParamsSheet} onChange={(ev) => set({ includeParamsSheet: ev.target.checked })} />Incluir hoja de parámetros</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={e.includeTotals} onChange={(ev) => set({ includeTotals: ev.target.checked })} />Incluir fila de totales</label>
        </div>
        <div className="sm:col-span-2"><Field label="Patrón de nombre"><Input label="Patrón de nombre" value={e.filenamePattern} onChange={(v) => set({ filenamePattern: v })} /></Field>
          <p className="text-muted-foreground mt-1 text-xs">Ejemplo: {previewExportFilename(e.filenamePattern, { format: e.format })}</p>
        </div>
      </CardContent></Card>
    </section>
  )
}

function Notifications({ draft, setDraft }: { draft: Settings; setDraft: (s: Settings) => void }) {
  const n = draft.notifications
  const set = (patch: Partial<Settings['notifications']>) => setDraft({ ...draft, notifications: { ...n, ...patch } })
  const setEvent = (id: string, channel: 'app' | 'email', value: boolean) => {
    set({ events: { ...n.events, [id]: { ...n.events[id], [channel]: value } } })
  }
  return (
    <section className="mx-auto w-full max-w-3xl space-y-4">
      <div>
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">Notificaciones</h1>
        <p className="text-muted-foreground mt-1 text-sm">Avisos en la app y por correo. Los errores llegan activos por defecto.</p>
      </div>
      <Card><CardContent className="grid gap-4 sm:grid-cols-3">
        <Field label="Correo"><Input label="Correo de notificaciones" type="email" value={n.email} onChange={(v) => set({ email: v })} /></Field>
        <Field label="No molestar desde"><Input label="No molestar desde" type="time" value={n.dndStart} onChange={(v) => set({ dndStart: v })} /></Field>
        <Field label="No molestar hasta"><Input label="No molestar hasta" type="time" value={n.dndEnd} onChange={(v) => set({ dndEnd: v })} /></Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-3"><input type="checkbox" checked={n.dndEnabled} onChange={(e) => set({ dndEnabled: e.target.checked })} />Activar no molestar (UTC-5)</label>
      </CardContent></Card>
      <Card><CardContent className="p-0">
        <table className="w-full text-sm">
          <thead><tr className="text-muted-foreground text-left text-xs"><th className="px-4 py-2 font-medium">Evento</th><th className="px-4 py-2 font-medium">En la app</th><th className="px-4 py-2 font-medium">Correo</th></tr></thead>
          <tbody>{NOTIFICATION_EVENTS.map((ev) => (
            <tr key={ev.id} className="border-border border-t">
              <td className="px-4 py-2">{ev.label}{ev.error ? <span className="text-muted-foreground"> · error</span> : null}</td>
              <td className="px-4 py-2"><input aria-label={`${ev.label} en la app`} type="checkbox" checked={!!n.events[ev.id]?.app} onChange={(e) => setEvent(ev.id, 'app', e.target.checked)} /></td>
              <td className="px-4 py-2"><input aria-label={`${ev.label} por correo`} type="checkbox" checked={!!n.events[ev.id]?.email} onChange={(e) => setEvent(ev.id, 'email', e.target.checked)} /></td>
            </tr>
          ))}</tbody>
        </table>
      </CardContent></Card>
    </section>
  )
}

function Connections() {
  const sources = useSources()
  return (
    <section className="mx-auto w-full max-w-3xl space-y-4">
      <div>
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">Conexiones y credenciales</h1>
        <p className="text-muted-foreground mt-1 text-sm">Estado de las fuentes usadas por el analista. La gestión detallada está en Datos.</p>
      </div>
      <Card><CardContent className="space-y-2 text-sm">
        {sources.map((s) => (
          <div key={s.id} className="border-border flex items-center justify-between border-b py-2 last:border-0">
            <span className="font-medium">{s.name}</span>
            <span className={cn('text-xs', s.status === 'ok' ? 'text-foreground' : 'text-destructive')}>{s.status}</span>
          </div>
        ))}
        <a className="text-primary inline-block underline" href="#/datos/fuentes">Abrir Datos · Fuentes</a>
      </CardContent></Card>
    </section>
  )
}

function Appearance({ draft, setDraft }: { draft: Settings; setDraft: (s: Settings) => void }) {
  const a = draft.appearance
  const set = (patch: Partial<Settings['appearance']>) => setDraft({ ...draft, appearance: { ...a, ...patch } })
  return (
    <section className="mx-auto w-full max-w-3xl space-y-4">
      <div>
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">Apariencia</h1>
        <p className="text-muted-foreground mt-1 text-sm">Tema y densidad de la consola.</p>
      </div>
      <Card><CardContent className="grid gap-4 sm:grid-cols-2">
        <Field label="Tema"><Select label="Tema" value={a.theme} onChange={(v) => set({ theme: v })} options={[{ value: 'system', label: 'Sistema' }, { value: 'light', label: 'Claro' }, { value: 'dark', label: 'Oscuro' }]} /></Field>
        <Field label="Densidad"><Select label="Densidad" value={a.density} onChange={(v) => set({ density: v })} options={[{ value: 'comfortable', label: 'Cómoda' }, { value: 'compact', label: 'Compacta' }]} /></Field>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={a.reduceMotion} onChange={(e) => set({ reduceMotion: e.target.checked })} />Reducir animaciones</label>
      </CardContent></Card>
    </section>
  )
}

function FunnelSettings() {
  const labels = getStageLabels()
  return (
    <section className="mx-auto w-full max-w-3xl space-y-4">
      <h1 className="text-foreground text-2xl font-semibold tracking-tight">Embudo</h1>
      <p className="text-muted-foreground text-sm">Ids canónicos fijos. Las etiquetas salen de la configuración del cliente.</p>
      <Card><CardContent>
        <table className="w-full text-sm">
          <thead><tr className="text-muted-foreground text-left text-xs">{['Etapa', 'Etiqueta', 'CRM', 'Costo'].map((h) => <th key={h} className="py-2 font-medium">{h}</th>)}</tr></thead>
          <tbody>{FUNNEL_STAGES.map((s) => (
            <tr key={s.id} className="border-border border-t">
              <td className="py-2 font-mono text-xs">{s.id}</td>
              <td>{labels[s.id as keyof typeof labels]}</td>
              <td className="text-muted-foreground">{s.crm}</td>
              <td>{s.cost ? 'sí' : 'no'}</td>
            </tr>
          ))}</tbody>
        </table>
      </CardContent></Card>
    </section>
  )
}

export default function SettingsView({ tab, sub }: { tab?: string; sub?: string }) {
  const user = useUser()
  const { draft, setDraft, error, saving, saved, save, loading } = useSettings()
  const current = [...SETTINGS_TABS, ...SETTINGS_EXTRA].some((t) => t.id === tab) ? tab! : 'perfil'
  const items = [...SETTINGS_TABS, ...SETTINGS_EXTRA]
    .filter((t) => t.id !== 'usuarios' || user)
    .map((t) => ({ href: `#/configuracion/${t.id}`, label: t.label, active: current === t.id }))
    .filter((item) => !blockedReason(user, parseHash(item.href)))
  const editable = ['perfil', 'exportacion', 'notificaciones', 'apariencia'].includes(current)

  return (
    <>
      <SectionNav label="Secciones de Configuración" items={items} />
      {loading && <p className="text-muted-foreground text-sm">Cargando preferencias…</p>}
      {error && <p role="alert" className="text-destructive mb-3 text-sm">{error}</p>}
      {draft && current === 'perfil' && <ProfileRegion draft={draft} setDraft={setDraft} />}
      {draft && current === 'exportacion' && <ExportSettings draft={draft} setDraft={setDraft} />}
      {draft && current === 'notificaciones' && <Notifications draft={draft} setDraft={setDraft} />}
      {current === 'conexiones' && <Connections />}
      {draft && current === 'apariencia' && <Appearance draft={draft} setDraft={setDraft} />}
      {current === 'embudo' && <FunnelSettings />}
      {current === 'agente' && <AgentSettingsView tab={sub} />}
      {current === 'memorias' && <MemoryView />}
      {current === 'usuarios' && <UsersView />}
      {draft && editable && (
        <div className="mx-auto mt-4 flex max-w-3xl items-center gap-3">
          <Button onClick={save} disabled={saving}>{saving ? 'Guardando…' : 'Guardar'}</Button>
          {saved && <span className="text-muted-foreground text-sm">Guardado.</span>}
        </div>
      )}
    </>
  )
}
