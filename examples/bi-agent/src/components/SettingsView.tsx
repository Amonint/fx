import { useEffect, useState } from 'react'
import BrandLogo from './BrandLogo'
import { statusUi } from './ConnectionsView'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useConnections } from '@/lib/connectionsStore'
import { navigate } from '@/lib/useHashRoute'
import { readStored, writeStored } from '@/lib/useStored'
import { cn } from '@/lib/utils'

const tabs = [['perfil', 'Perfil y región'], ['exportacion', 'Exportación'], ['notificaciones', 'Notificaciones'], ['conexiones', 'Conexiones y credenciales'], ['apariencia', 'Apariencia']] as const
const events = ['Exportación lista', 'Envío programado enviado', 'Envío programado falló', 'Conexión requiere atención', 'Sincronización completada', 'Resumen semanal de cuentas']
const defaults = {
  name: 'Andrea Andrade', email: 'andrea@empresa.com', company: 'Oderbiz S.A.', language: 'es', timezone: 'America/Guayaquil', currency: 'USD', dateFormat: 'DD/MM/AAAA',
  exportFormat: 'csv', csvSeparator: ',', csvEncoding: 'utf8-bom', headers: 'friendly', filename: '{plataforma}_{cuenta}_{desde}_{hasta}',
  notify: Object.fromEntries(events.map((e, i) => [e, { app: true, mail: i % 2 === 0 }])) as Record<string, { app: boolean; mail: boolean }>, notifyEmail: 'andrea@empresa.com', quiet: true,
  theme: 'light', density: 'comfortable',
}
type Settings = typeof defaults

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-1 text-xs font-semibold text-muted-foreground">{label}{children}</label>
}
const input = 'border-input rounded-lg border bg-transparent px-2.5 py-1.5 text-sm font-normal text-foreground'

function Choice({ value, current, onPick, title, text }: { value: string; current: string; onPick: (v: string) => void; title: string; text: string }) {
  return <button type="button" onClick={() => onPick(value)} className={cn('flex-1 rounded-lg border p-3 text-left', current === value ? 'border-primary bg-brand-soft' : 'border-border')}><span className="text-foreground block text-sm font-medium">{title}</span><span className="text-muted-foreground block text-xs">{text}</span></button>
}

export default function SettingsView({ tab = 'perfil' }: { tab?: string }) {
  const [saved, setSaved] = useState<Settings>(defaults)
  const [draft, setDraft] = useState<Settings>(defaults)
  const [flash, setFlash] = useState(false)
  const connections = useConnections()
  const active = tabs.some(([k]) => k === tab) ? tab : 'perfil'

  useEffect(() => { const s = { ...defaults, ...readStored<Partial<Settings>>('bi-settings', {}) }; setSaved(s); setDraft(s) }, [])
  const dirty = JSON.stringify(saved) !== JSON.stringify(draft)
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setDraft((d) => ({ ...d, [k]: v }))
  const save = () => { writeStored('bi-settings', draft); setSaved(draft); setFlash(true); setTimeout(() => setFlash(false), 2000) }

  return (
    <section className="w-full space-y-6 pb-20">
      <div><h1 className="text-foreground text-2xl font-semibold tracking-tight">Configuración</h1><p className="text-muted-foreground mt-1 text-sm">Define cómo se ven tus datos, tus informes y los avisos de tu cuenta.</p></div>
      <div className="grid grid-cols-1 gap-6 md:grid-cols-[14rem_1fr]">
        <nav className="flex flex-col gap-1">
          {tabs.map(([k, l]) => <a key={k} href={`#/configuracion/${k}`} className={cn('rounded-lg px-3 py-2 text-sm font-medium', active === k ? 'bg-brand-soft text-primary' : 'text-muted-foreground hover:bg-subtle')}>{l}</a>)}
        </nav>
        <div className="space-y-4">
          {active === 'perfil' && <>
            <Card><CardContent className="space-y-4"><h2 className="font-semibold">Perfil</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Nombre"><input className={input} value={draft.name} onChange={(e) => set('name', e.target.value)} /></Field>
                <Field label="Correo"><input className={cn(input, 'bg-subtle')} value={draft.email} readOnly /></Field>
                <Field label="Empresa"><input className={input} value={draft.company} onChange={(e) => set('company', e.target.value)} /></Field>
              </div></CardContent></Card>
            <Card><CardContent className="space-y-4"><h2 className="font-semibold">Idioma y región</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Idioma de la interfaz"><select className={input} value={draft.language} onChange={(e) => set('language', e.target.value)}><option value="es">Español (Ecuador)</option><option value="en">English</option></select></Field>
                <Field label="Zona horaria"><select className={input} value={draft.timezone} onChange={(e) => set('timezone', e.target.value)}>{['America/Guayaquil', 'America/Bogota', 'America/Mexico_City', 'Europe/Madrid'].map((z) => <option key={z}>{z}</option>)}</select></Field>
                <Field label="Moneda de visualización"><select className={input} value={draft.currency} onChange={(e) => set('currency', e.target.value)}><option>USD</option><option>EUR</option><option>COP</option></select></Field>
                <Field label="Formato de fecha"><select className={input} value={draft.dateFormat} onChange={(e) => set('dateFormat', e.target.value)}><option>DD/MM/AAAA</option><option>MM/DD/AAAA</option><option>AAAA-MM-DD</option></select></Field>
              </div></CardContent></Card>
          </>}

          {active === 'exportacion' && <>
            <Card><CardContent className="space-y-3"><h2 className="font-semibold">Formato predeterminado</h2>
              <div className="flex gap-3"><Choice value="csv" current={draft.exportFormat} onPick={(v) => set('exportFormat', v)} title="CSV" text="Ligero, abre en cualquier herramienta." /><Choice value="xlsx" current={draft.exportFormat} onPick={(v) => set('exportFormat', v)} title="XLSX" text="Excel con formato." /></div></CardContent></Card>
            <Card><CardContent className="space-y-3"><h2 className="font-semibold">Opciones de CSV</h2>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Separador"><select className={input} value={draft.csvSeparator} onChange={(e) => set('csvSeparator', e.target.value)}><option value=",">Coma (,)</option><option value=";">Punto y coma (;)</option></select></Field>
                <Field label="Codificación"><select className={input} value={draft.csvEncoding} onChange={(e) => set('csvEncoding', e.target.value)}><option value="utf8-bom">UTF-8 con BOM (recomendado)</option><option value="utf8">UTF-8 sin BOM</option></select></Field>
                <Field label="Encabezados"><select className={input} value={draft.headers} onChange={(e) => set('headers', e.target.value)}><option value="friendly">Nombre amigable (Gasto)</option><option value="api">Nombre de la API (spend)</option></select></Field>
              </div></CardContent></Card>
            <Card><CardContent className="space-y-2"><h2 className="font-semibold">Nombre del archivo</h2><input className={cn(input, 'w-full font-mono')} value={draft.filename} onChange={(e) => set('filename', e.target.value)} /><p className="text-muted-foreground text-xs">Variables: {'{plataforma} {cuenta} {desde} {hasta}'}</p></CardContent></Card>
          </>}

          {active === 'notificaciones' && <>
            <Card><CardContent className="space-y-3"><h2 className="font-semibold">Eventos y canales</h2>
              <table className="w-full text-sm"><thead><tr className="text-muted-foreground text-left text-xs"><th className="py-1">Evento</th><th>En la app</th><th>Correo</th></tr></thead>
                <tbody>{events.map((e) => <tr key={e} className="border-border border-t"><td className="py-2">{e}</td>{(['app', 'mail'] as const).map((ch) => <td key={ch}><input type="checkbox" aria-label={`${e} ${ch}`} checked={draft.notify[e]?.[ch] ?? false} onChange={(ev) => set('notify', { ...draft.notify, [e]: { ...draft.notify[e], [ch]: ev.target.checked } })} /></td>)}</tr>)}</tbody></table></CardContent></Card>
            <Card><CardContent className="space-y-3"><h2 className="font-semibold">Correo y silencio</h2>
              <Field label="Correo para avisos"><input className={input} value={draft.notifyEmail} onChange={(e) => set('notifyEmail', e.target.value)} /></Field>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.quiet} onChange={(e) => set('quiet', e.target.checked)} />No molestar de 22:00 a 07:00</label></CardContent></Card>
          </>}

          {active === 'conexiones' && <Card><CardContent className="space-y-3"><div className="flex items-center justify-between"><h2 className="font-semibold">Fuentes de datos</h2><Button size="sm" variant="outline" onClick={() => navigate('/conexiones')}>Agregar fuente</Button></div>
            <ul className="divide-border divide-y text-sm">{connections.map((c) => <li key={c.id} className="flex items-center gap-3 py-2"><BrandLogo brand={c.brand} className="size-5" /><span className="flex-1 font-medium">{c.name}<span className="text-muted-foreground block text-xs font-normal">{c.subtitle}</span></span><span className={cn('rounded-full px-2 py-0.5 text-xs', statusUi[c.status].cls)}>{statusUi[c.status].label}</span><button className="text-primary text-xs" onClick={() => navigate(`/conexiones/${c.id}`)}>Configurar</button></li>)}</ul>
            <p className="bg-subtle text-muted-foreground rounded-lg px-3 py-2 text-xs">Las credenciales se guardan cifradas del lado del servidor. En esta demo las conexiones son simuladas.</p></CardContent></Card>}

          {active === 'apariencia' && <>
            <Card><CardContent className="space-y-3"><h2 className="font-semibold">Tema</h2><div className="flex gap-3">{[['light', 'Claro'], ['dark', 'Oscuro'], ['system', 'Seguir al sistema']].map(([v, l]) => <Choice key={v} value={v} current={draft.theme} onPick={(x) => set('theme', x)} title={l} text="" />)}</div></CardContent></Card>
            <Card><CardContent className="space-y-3"><h2 className="font-semibold">Densidad y movimiento</h2><div className="flex gap-3"><Choice value="comfortable" current={draft.density} onPick={(v) => set('density', v)} title="Cómoda" text="Más espacio entre filas." /><Choice value="compact" current={draft.density} onPick={(v) => set('density', v)} title="Compacta" text="Más datos por pantalla." /></div>
              <p className="bg-subtle text-muted-foreground rounded-lg px-3 py-2 text-xs">Estas preferencias se guardan, pero la demo todavía no las aplica a la interfaz.</p></CardContent></Card>
          </>}
        </div>
      </div>
      <div className="border-border bg-surface/95 fixed right-0 bottom-0 left-60 z-30 flex items-center justify-between border-t px-6 py-3 backdrop-blur">
        <p className="text-muted-foreground text-sm" role="status">{flash ? 'Cambios guardados.' : dirty ? 'Tienes cambios sin guardar.' : 'Sin cambios pendientes.'}</p>
        <div className="flex gap-2"><Button variant="outline" disabled={!dirty} onClick={() => setDraft(saved)}>Descartar</Button><Button disabled={!dirty} onClick={save}>Guardar cambios</Button></div>
      </div>
    </section>
  )
}
