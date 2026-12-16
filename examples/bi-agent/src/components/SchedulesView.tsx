import { useState } from 'react'
import { Plus } from 'lucide-react'
import BrandLogo from './BrandLogo'
import { InformesNav } from './InformesView'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, useApi, when } from '@/lib/useApi'
import { useHashRoute, navigate } from '@/lib/useHashRoute'
import { cn } from '@/lib/utils'

type Template = { id: string; name: string; network: string; spec?: { format?: string } }
type Schedule = {
  id: string; name: string; templateId?: string | null; templateName?: string | null
  network?: string | null; format: string; frequency: string; weekdays: number[]; monthDay?: number | null
  time: string; timezone: string; recipients: string[]; active: boolean
  lastRunAt: string | null; lastRunStatus: string | null; nextRunAt: string | null; when: string
}

const freqLabel: Record<string, string> = { daily: 'Diaria', weekly: 'Semanal', monthly: 'Mensual' }
const days = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const nets: Record<string, string> = { meta: 'Meta Ads', google: 'Google Ads', instagram: 'Instagram', tiktok: 'TikTok Ads', linkedin: 'LinkedIn Ads', x: 'X Ads', whatsapp: 'WhatsApp' }
const steps = ['Qué enviar', 'Cuándo', 'A quién', 'Revisar']
const statusClass = (s?: string | null) => s === 'Fallido' ? 'text-destructive' : s === 'Pausado' ? 'text-muted-foreground' : ''

function NewSchedule() {
  const route = useHashRoute()
  const templates = useApi<{ templates: Template[] }>('/api/templates')
  const list = templates.data?.templates ?? []
  const [step, setStep] = useState(0)
  const [templateId, setTemplateId] = useState(route.query.plantilla ?? '')
  const [name, setName] = useState('')
  const [format, setFormat] = useState('xlsx')
  const [frequency, setFrequency] = useState('weekly')
  const [weekdays, setWeekdays] = useState<number[]>([0])
  const [monthDay, setMonthDay] = useState(1)
  const [time, setTime] = useState('08:00')
  const [emails, setEmails] = useState('andrea@oderbiz.com')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const template = list.find((t) => t.id === templateId)
  const recipients = emails.split(/[,\s]+/).filter((e) => /^\S+@\S+\.\S+$/.test(e))
  const title = name.trim() || template?.name || 'Nuevo envío'
  const canNext = (step !== 0 || !!templateId) && (step !== 1 || (!!time && (frequency !== 'weekly' || weekdays.length > 0))) && (step !== 2 || recipients.length > 0)

  async function finish() {
    setSaving(true); setError(null)
    try {
      await api('/api/schedules', 'POST', {
        name: title, templateId, network: template?.network, format, frequency, weekdays, monthDay, time,
        timezone: 'America/Guayaquil', recipients, active: true,
      })
      navigate('/informes/programados')
    } catch (e) { setError((e as Error).message) }
    finally { setSaving(false) }
  }

  return (
    <section className="w-full space-y-6">
      <div>
        <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Informes</p>
        <h1 className="text-foreground mt-1 text-2xl font-semibold tracking-tight">Nuevo envío programado</h1>
        <p className="text-muted-foreground mt-1 text-sm">Programa un reporte para el equipo. En esta demo se guarda; el correo no sale. Zona horaria America/Guayaquil (UTC-5).</p>
      </div>
      <ol className="flex flex-wrap gap-3 text-sm">{steps.map((s, i) => <li key={s} className={cn('flex items-center gap-2', i === step ? 'text-foreground font-medium' : 'text-muted-foreground')}><span className={cn('flex size-6 items-center justify-center rounded-full text-xs font-semibold', i <= step ? 'bg-primary text-primary-foreground' : 'bg-subtle')}>{i + 1}</span>{s}</li>)}</ol>
      <Card><CardContent className="space-y-4 text-sm">
        {step === 0 && <>
          <div className="space-y-1"><label className="font-medium">Plantilla</label><select aria-label="Plantilla" value={templateId} onChange={(e) => { setTemplateId(e.target.value); const t = list.find((x) => x.id === e.target.value); if (t?.spec?.format) setFormat(t.spec.format); if (t && !name) setName(t.name) }} className="border-input w-full rounded-lg border bg-transparent px-2.5 py-1.5">
            <option value="">Selecciona una plantilla</option>
            {list.map((t) => <option key={t.id} value={t.id}>{t.name} · {nets[t.network] ?? t.network}</option>)}
          </select></div>
          <div className="space-y-1"><label className="font-medium">Nombre del envío</label><input aria-label="Nombre del envío" value={name} onChange={(e) => setName(e.target.value)} placeholder={template?.name ?? 'CPL semanal para gerencia'} className="border-input w-full rounded-lg border bg-transparent px-2.5 py-1.5" /></div>
          <div className="space-y-1"><label className="font-medium">Formato</label><select aria-label="Formato" value={format} onChange={(e) => setFormat(e.target.value)} className="border-input w-full rounded-lg border bg-transparent px-2.5 py-1.5"><option value="xlsx">Excel (.xlsx)</option><option value="csv">CSV</option></select></div>
        </>}
        {step === 1 && <>
          <p className="text-muted-foreground text-xs">Zona horaria del envío: America/Guayaquil (UTC-5).</p>
          <div className="space-y-1"><label className="font-medium">Frecuencia</label><select aria-label="Frecuencia" value={frequency} onChange={(e) => setFrequency(e.target.value)} className="border-input w-full rounded-lg border bg-transparent px-2.5 py-1.5">{Object.entries(freqLabel).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          {frequency === 'weekly' && <div className="flex gap-1.5">{days.map((d, i) => <button type="button" key={d} onClick={() => setWeekdays((w) => (w.includes(i) ? w.filter((x) => x !== i) : [...w, i]))} className={cn('size-8 rounded-full border text-xs font-semibold', weekdays.includes(i) ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground')}>{d}</button>)}</div>}
          {frequency === 'monthly' && <div className="space-y-1"><label className="font-medium">Día del mes</label><input aria-label="Día del mes" type="number" min={1} max={31} value={monthDay} onChange={(e) => setMonthDay(Number(e.target.value))} className="border-input rounded-lg border bg-transparent px-2.5 py-1.5" /></div>}
          <div className="space-y-1"><label className="font-medium">Hora</label><input aria-label="Hora" type="time" value={time} onChange={(e) => setTime(e.target.value)} className="border-input rounded-lg border bg-transparent px-2.5 py-1.5" /></div>
          <p className="text-muted-foreground text-xs">El periodo del reporte se calcula en cada envío: últimos 7 días hasta el día anterior.</p>
        </>}
        {step === 2 && <div className="space-y-1"><label className="font-medium">Destinatarios (separados por coma)</label><input aria-label="Destinatarios (separados por coma)" value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="andrea@oderbiz.com, equipo@oderbiz.com" className="border-input w-full rounded-lg border bg-transparent px-2.5 py-1.5" /><p className="text-muted-foreground text-xs">{recipients.length} correo(s) válido(s).</p></div>}
        {step === 3 && <ul className="space-y-1">
          <li><b>Qué:</b> {title} · {template ? `${template.name} (${format.toUpperCase()})` : format.toUpperCase()}</li>
          <li><b>Cuándo:</b> {freqLabel[frequency]}{frequency === 'weekly' ? ` (${weekdays.map((d) => days[d]).join(' ')})` : ''} a las {time} · America/Guayaquil</li>
          <li><b>Para:</b> {recipients.join(', ')}</li>
        </ul>}
      </CardContent></Card>
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      <div className="flex justify-between"><Button variant="ghost" onClick={() => (step ? setStep(step - 1) : navigate('/informes/programados'))}>{step ? 'Atrás' : 'Cancelar'}</Button>{step < 3 ? <Button disabled={!canNext} onClick={() => setStep(step + 1)}>Siguiente</Button> : <Button disabled={saving} onClick={finish}>{saving ? 'Guardando…' : 'Guardar envío simulado'}</Button>}</div>
    </section>
  )
}

export default function SchedulesView({ isNew }: { isNew?: boolean }) {
  const { data, error, reload } = useApi<{ schedules: Schedule[] }>('/api/schedules')
  if (isNew) return <NewSchedule />
  const items = data?.schedules ?? []
  const activeCount = items.filter((i) => i.active).length
  const failed = items.filter((i) => i.lastRunStatus === 'Fallido').length
  const next = items.filter((i) => i.nextRunAt).sort((a, b) => (a.nextRunAt ?? '').localeCompare(b.nextRunAt ?? ''))[0]

  async function toggle(id: string, active: boolean) {
    await api(`/api/schedules/${id}`, 'PUT', { active })
    reload()
  }
  async function remove(id: string) {
    await api(`/api/schedules/${id}`, 'DELETE')
    reload()
  }

  return (
    <section className="w-full space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-muted-foreground text-xs font-medium tracking-wide uppercase">Informes</p>
          <h1 className="text-foreground mt-1 text-2xl font-semibold tracking-tight">Envíos programados</h1>
          <p className="text-muted-foreground mt-1 text-sm">Reportes que se generan y se envían en America/Guayaquil (UTC-5).</p>
        </div>
        <Button onClick={() => navigate('/informes/programados/nuevo')}><Plus className="size-4" />Nuevo envío</Button>
      </div>
      <InformesNav current="programados" />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-4">
        {[['Envíos activos', `${activeCount}`, `de ${items.length} configurados`], ['Próximo envío', next ? when(next.nextRunAt) : '—', next?.name ?? ''], ['Fallos recientes', String(failed), 'America/Guayaquil (UTC-5)'], ['Destinatarios', String(new Set(items.flatMap((i) => i.recipients)).size), 'andrea@oderbiz.com y equipo']].map(([k, v, s]) => (
          <Card key={k}><CardContent><p className="text-muted-foreground text-xs">{k}</p><p className="text-foreground mt-1 text-2xl font-semibold">{v}</p><p className="text-muted-foreground mt-1 truncate text-xs">{s}</p></CardContent></Card>
        ))}
      </div>
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      <Card><CardContent className="p-0">
        {!data && !error ? <p className="text-muted-foreground py-10 text-center text-sm">Cargando envíos…</p> : !items.length ? <p className="text-muted-foreground py-10 text-center text-sm">Aún no hay envíos programados.</p> : (
          <Table>
            <TableHeader><TableRow><TableHead>Envío</TableHead><TableHead className="hidden sm:table-cell">Red</TableHead><TableHead className="hidden sm:table-cell">Frecuencia</TableHead><TableHead className="hidden md:table-cell">Próximo</TableHead><TableHead className="hidden sm:table-cell">Destinatarios</TableHead><TableHead>Último envío</TableHead><TableHead>Activo</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>{items.map((i) => (
              <TableRow key={i.id}>
                <TableCell className="whitespace-normal"><span className="font-medium">{i.name}</span><span className="text-muted-foreground block text-xs">{i.templateName ? `Plantilla: ${i.templateName}` : i.when}</span></TableCell>
                <TableCell className="hidden sm:table-cell">{i.network ? <span className="flex items-center gap-2"><BrandLogo brand={i.network as 'meta'} />{nets[i.network] ?? i.network}</span> : '—'}</TableCell>
                <TableCell className="hidden sm:table-cell">{i.when}</TableCell>
                <TableCell className="hidden md:table-cell">{i.active ? when(i.nextRunAt) : 'pausado'}</TableCell>
                <TableCell className="hidden sm:table-cell">{i.recipients.length} correos</TableCell>
                <TableCell className={statusClass(i.lastRunStatus)}>{i.lastRunStatus ?? '—'}{i.lastRunAt ? <span className="text-muted-foreground block text-xs">{when(i.lastRunAt)}</span> : null}</TableCell>
                <TableCell><input type="checkbox" aria-label={`Activar ${i.name}`} checked={i.active} onChange={(e) => toggle(i.id, e.target.checked)} /></TableCell>
                <TableCell><button type="button" className="text-destructive text-xs" onClick={() => remove(i.id)}>Eliminar</button></TableCell>
              </TableRow>
            ))}</TableBody>
          </Table>
        )}
      </CardContent></Card>
      <p className="bg-subtle text-muted-foreground rounded-lg px-3 py-2 text-xs">Los envíos se guardan en America/Guayaquil. El correo real no está cableado: el botón de alta registra un envío simulado. El periodo de la barra no se aplica: cada corrida usa el rango relativo de la plantilla.</p>
    </section>
  )
}
