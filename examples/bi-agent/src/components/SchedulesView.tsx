import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import BrandLogo from './BrandLogo'
import DemoBadge from './DemoBadge'
import { useNetworkTables } from './NetworkExportPanel'
import { navigate } from '@/lib/useHashRoute'
import { useStored } from '@/lib/useStored'
import { cn } from '@/lib/utils'

type Schedule = { id: string; templateName?: string; network?: string; dataset?: string; format?: string; frequency: string; weekdays: number[]; time: string; recipients: string[]; active: boolean }

// ponytail: schedules are saved but nothing sends them yet; needs a server-side job runner.
const freqLabel: Record<string, string> = { daily: 'Diaria', weekly: 'Semanal', monthly: 'Mensual' }
const days = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const nets = [['meta', 'Meta Ads'], ['google', 'Google Ads'], ['instagram', 'Instagram'], ['tiktok', 'TikTok Ads'], ['linkedin', 'LinkedIn Ads'], ['x', 'X Ads']] as const
const what = (i: Schedule) => i.dataset ?? i.templateName ?? 'Plantilla (legado)'
const steps = ['Qué enviar', 'Cuándo', 'A quién', 'Revisar']

function NewSchedule() {
  const [, setItems] = useStored<Schedule[]>('bi-schedules', [])
  const [step, setStep] = useState(0)
  const [network, setNetwork] = useState<string>('meta')
  const [dataset, setDataset] = useState('')
  const [format, setFormat] = useState('csv')
  const tables = useNetworkTables(network)
  const target = dataset || tables?.[0]?.table || ''
  const [frequency, setFrequency] = useState('weekly')
  const [weekdays, setWeekdays] = useState<number[]>([0])
  const [time, setTime] = useState('08:00')
  const [emails, setEmails] = useState('')
  const recipients = emails.split(/[,\s]+/).filter((e) => /^\S+@\S+\.\S+$/.test(e))
  const canNext = (step !== 0 || !!target) && (step !== 1 || (!!time && (frequency !== 'weekly' || weekdays.length > 0))) && (step !== 2 || recipients.length > 0)

  function finish() {
    setItems((l) => [...l, { id: `s-${Date.now()}`, network, dataset: target, format, frequency, weekdays, time, recipients, active: true }])
    navigate('/datos/envios')
  }

  return (
    <section className="w-full space-y-6">
      <div><h1 className="text-foreground flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">Nuevo envío programado <DemoBadge label="Simulado" /></h1><p className="text-muted-foreground mt-1 text-sm">Define qué reporte llegaría por correo. En esta demo se guarda, pero no se envía nada. El periodo de la barra no se aplica: el envío llevaría la tabla completa.</p></div>
      <ol className="flex flex-wrap gap-3 text-sm">{steps.map((s, i) => <li key={s} className={cn('flex items-center gap-2', i === step ? 'text-foreground font-medium' : 'text-muted-foreground')}><span className={cn('flex size-6 items-center justify-center rounded-full text-xs font-semibold', i <= step ? 'bg-primary text-primary-foreground' : 'bg-subtle')}>{i + 1}</span>{s}</li>)}</ol>
      <Card><CardContent className="space-y-4 text-sm">
        {step === 0 && <>
          <div className="space-y-1"><label className="font-medium">Red</label><select aria-label="Red" value={network} onChange={(e) => { setNetwork(e.target.value); setDataset('') }} className="border-input w-full rounded-lg border bg-transparent px-2.5 py-1.5">{nets.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          <div className="space-y-1"><label className="font-medium">Tabla a enviar</label><select aria-label="Tabla a enviar" value={target} onChange={(e) => setDataset(e.target.value)} className="border-input w-full rounded-lg border bg-transparent px-2.5 py-1.5">{(tables ?? []).map((t) => <option key={t.table} value={t.table}>{t.table}</option>)}</select></div>
          <div className="space-y-1"><label className="font-medium">Formato</label><select aria-label="Formato" value={format} onChange={(e) => setFormat(e.target.value)} className="border-input w-full rounded-lg border bg-transparent px-2.5 py-1.5"><option value="csv">CSV</option><option value="xlsx">XLSX (Excel)</option></select></div>
        </>}
        {step === 1 && <>
          <div className="space-y-1"><label className="font-medium">Frecuencia</label><select aria-label="Frecuencia" value={frequency} onChange={(e) => setFrequency(e.target.value)} className="border-input w-full rounded-lg border bg-transparent px-2.5 py-1.5">{Object.entries(freqLabel).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
          {frequency === 'weekly' && <div className="flex gap-1.5">{days.map((d, i) => <button key={d} onClick={() => setWeekdays((w) => (w.includes(i) ? w.filter((x) => x !== i) : [...w, i]))} className={cn('size-8 rounded-full border text-xs font-semibold', weekdays.includes(i) ? 'bg-primary text-primary-foreground border-primary' : 'border-border text-muted-foreground')}>{d}</button>)}</div>}
          <div className="space-y-1"><label className="font-medium">Hora</label><input aria-label="Hora" type="time" value={time} onChange={(e) => setTime(e.target.value)} className="border-input rounded-lg border bg-transparent px-2.5 py-1.5" /></div>
        </>}
        {step === 2 && <div className="space-y-1"><label className="font-medium">Destinatarios (separados por coma)</label><input aria-label="Destinatarios (separados por coma)" value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="ana@empresa.com, luis@empresa.com" className="border-input w-full rounded-lg border bg-transparent px-2.5 py-1.5" /><p className="text-muted-foreground text-xs">{recipients.length} correo(s) válido(s).</p></div>}
        {step === 3 && <ul className="space-y-1"><li><b>Qué:</b> {nets.find((n) => n[0] === network)?.[1]} · {target} ({format.toUpperCase()})</li><li><b>Cuándo:</b> {freqLabel[frequency]}{frequency === 'weekly' ? ` (${weekdays.map((d) => days[d]).join(' ')})` : ''} a las {time}</li><li><b>Para:</b> {recipients.join(', ')}</li></ul>}
      </CardContent></Card>
      <div className="flex justify-between"><Button variant="ghost" onClick={() => (step ? setStep(step - 1) : navigate('/datos/envios'))}>{step ? 'Atrás' : 'Cancelar'}</Button>{step < 3 ? <Button disabled={!canNext} onClick={() => setStep(step + 1)}>Siguiente</Button> : <Button onClick={finish}>Guardar envío simulado</Button>}</div>
    </section>
  )
}

export default function SchedulesView({ isNew }: { isNew?: boolean }) {
  const [items, setItems] = useStored<Schedule[]>('bi-schedules', [])
  if (isNew) return <NewSchedule />
  const activeCount = items.filter((i) => i.active).length

  return (
    <section className="w-full space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div><h1 className="text-foreground flex flex-wrap items-center gap-2 text-2xl font-semibold tracking-tight">Envíos programados <DemoBadge label="Simulado" /></h1><p className="text-muted-foreground mt-1 text-sm">Reportes que quieres recibir por correo, con su frecuencia y destinatarios.</p></div>
        <Button onClick={() => navigate('/datos/envios/nuevo')}><Plus className="size-4" />Nuevo envío</Button>
      </div>
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        {[['Envíos activos', activeCount], ['Envíos totales', items.length], ['Destinatarios', new Set(items.flatMap((i) => i.recipients)).size]].map(([k, v]) => <Card key={k}><CardContent><p className="text-muted-foreground text-xs">{k}</p><p className="text-foreground mt-1 text-2xl font-semibold">{v}</p></CardContent></Card>)}
      </div>
      <Card><CardContent className="p-0">
        {!items.length ? <p className="text-muted-foreground py-10 text-center text-sm">Aún no hay envíos programados.</p> : (
          <Table>
            <TableHeader><TableRow><TableHead>Red</TableHead>{['Tabla', 'Frecuencia', 'Hora', 'Destinatarios'].map((h) => <TableHead key={h} className="hidden sm:table-cell">{h}</TableHead>)}<TableHead>Activo</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>{items.map((i) => (
              <TableRow key={i.id}><TableCell className="whitespace-normal">{i.network ? <span className="flex items-center gap-2"><BrandLogo brand={i.network as 'meta'} />{nets.find((n) => n[0] === i.network)?.[1]}</span> : '—'}<span className="text-muted-foreground block text-xs break-words sm:hidden">{what(i)} · {freqLabel[i.frequency]} {i.time} · {i.recipients.length} dest.</span></TableCell><TableCell className="hidden font-medium sm:table-cell">{what(i)}</TableCell><TableCell className="hidden sm:table-cell">{freqLabel[i.frequency]}</TableCell><TableCell className="hidden sm:table-cell">{i.time}</TableCell><TableCell className="hidden sm:table-cell">{i.recipients.length}</TableCell>
                <TableCell><input type="checkbox" aria-label={`Activar ${what(i)}`} checked={i.active} onChange={(e) => setItems((l) => l.map((x) => (x.id === i.id ? { ...x, active: e.target.checked } : x)))} /></TableCell>
                <TableCell><button className="text-destructive text-xs" onClick={() => setItems((l) => l.filter((x) => x.id !== i.id))}>Eliminar</button></TableCell></TableRow>
            ))}</TableBody>
          </Table>
        )}
      </CardContent></Card>
      <p className="bg-subtle text-muted-foreground rounded-lg px-3 py-2 text-xs">En esta demo los envíos se guardan pero todavía no se envían: falta el servicio que los ejecuta. El periodo no se aplica a los envíos: llevarían cada tabla completa.</p>
    </section>
  )
}
