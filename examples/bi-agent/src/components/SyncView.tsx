import { useState } from 'react'
import { Plus, RefreshCw, X } from 'lucide-react'
import BrandLogo, { type Brand } from './BrandLogo'
import DemoBadge from './DemoBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { api, count, useApi, when } from '@/lib/useApi'
import { cn } from '@/lib/utils'

type Source = { source: string; syncedAt: string | null; demo: boolean; status: string; error: string | null }
type Run = { id: number; source: string; started_at: string; status: string; rows: number | null; error: string | null; demo: number; trigger_kind: string }
type State = { schedule: { enabled: boolean; times: string[] }; next: string | null; history: Run[] }

const NAMES: Record<string, string> = { meta: 'Meta Ads', tiktok: 'TikTok Ads', linkedin: 'LinkedIn Ads', x: 'X Ads', crm: 'CRM' }
const input = 'border-border bg-background text-foreground rounded-lg border px-2 py-1 text-sm'
const dot = (status: string) => <span className={cn('inline-block size-2 shrink-0 rounded-full', status === 'ok' ? 'bg-emerald-500' : 'bg-destructive')} />

export default function SyncView() {
  const sources = useApi<{ sources: Source[] }>('/api/sync/status')
  const state = useApi<State>('/api/sync/schedule')
  const [draft, setDraft] = useState<State['schedule'] | null>(null)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const error = state.error ?? sources.error
  const schedule = draft ?? state.data?.schedule

  async function syncNow() {
    setBusy(true)
    setNotice(null)
    try {
      const { results } = await api<{ results: { status: string }[] }>('/api/sync/run', 'POST', {})
      const failed = results.filter((r) => r.status !== 'ok').length
      setNotice(failed ? `Terminó con ${failed} fuente(s) con error.` : 'Todas las fuentes se sincronizaron.')
      await Promise.all([sources.reload(), state.reload()])
      window.dispatchEvent(new Event('bi:alerts'))
    } catch (e) {
      setNotice((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    try {
      state.setData(await api<State>('/api/sync/schedule', 'PUT', schedule))
      setDraft(null)
      setNotice('Horario guardado.')
    } catch (e) {
      setNotice((e as Error).message)
    }
  }

  return (
    <section className="w-full space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">Sincronización</h1>
          <p className="text-muted-foreground mt-1 text-sm">Los datos se actualizan solos a las horas programadas (hora de Ecuador).</p>
        </div>
        <div className="flex items-center gap-3">
          {sources.data?.sources.some((s) => s.demo) && <DemoBadge />}
          <Button onClick={syncNow} disabled={busy || Boolean(error)}><RefreshCw className={cn('size-4', busy && 'animate-spin')} />{busy ? 'Sincronizando…' : 'Sincronizar ahora'}</Button>
        </div>
      </div>
      {error && <p className="text-destructive text-sm">{error}</p>}
      {notice && <p role="status" className="bg-brand-soft text-foreground rounded-lg px-3 py-2 text-sm">{notice}</p>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {sources.data?.sources.map((s) => (
          <Card key={s.source}>
            <CardContent className="space-y-2">
              <div className="text-foreground flex items-center gap-2 font-semibold">{s.source !== 'crm' && <BrandLogo brand={s.source as Brand} className="size-4" />}{NAMES[s.source]}<span className="ml-auto">{dot(s.status)}</span></div>
              <p className="text-foreground text-sm">{when(s.syncedAt)}</p>
              <p className="text-muted-foreground text-xs">{s.status !== 'ok' ? s.error : s.demo ? 'Datos de demostración' : 'Datos de la plataforma'}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {schedule && (
        <Card>
          <CardHeader>
            <CardTitle>Horario</CardTitle>
            <CardDescription>{state.data?.next ? `Próxima sincronización: ${when(state.data.next)}` : 'La sincronización programada está desactivada.'}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            <label className="text-foreground flex items-center gap-2 text-sm"><input type="checkbox" checked={schedule.enabled} onChange={(e) => setDraft({ ...schedule, enabled: e.target.checked })} />Activa</label>
            {schedule.times.map((time, i) => (
              <span key={i} className="flex items-center gap-1">
                <input type="time" aria-label={`Hora ${i + 1}`} className={input} value={time} onChange={(e) => setDraft({ ...schedule, times: schedule.times.map((t, j) => (j === i ? e.target.value : t)) })} />
                {schedule.times.length > 1 && <Button variant="ghost" size="icon-xs" aria-label={`Quitar ${time}`} onClick={() => setDraft({ ...schedule, times: schedule.times.filter((_, j) => j !== i) })}><X /></Button>}
              </span>
            ))}
            <Button variant="ghost" size="sm" onClick={() => setDraft({ ...schedule, times: [...schedule.times, '21:00'] })}><Plus />Añadir hora</Button>
            <Button size="sm" onClick={save} disabled={!draft}>Guardar horario</Button>
          </CardContent>
        </Card>
      )}

      {state.data && (
        <Card>
          <CardHeader><CardTitle>Historial</CardTitle><CardDescription>Últimas corridas por fuente.</CardDescription></CardHeader>
          <CardContent className="max-h-112 overflow-auto">
            <Table>
              <TableHeader><TableRow>{['Fecha', 'Fuente', 'Estado', 'Registros', 'Origen', 'Detalle'].map((h) => <TableHead key={h}>{h}</TableHead>)}</TableRow></TableHeader>
              <TableBody>
                {state.data.history.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="whitespace-nowrap">{when(r.started_at)}</TableCell>
                    <TableCell>{NAMES[r.source]}</TableCell>
                    <TableCell><span className="flex items-center gap-1.5">{dot(r.status)}{r.status === 'ok' ? 'Correcta' : 'Fallida'}</span></TableCell>
                    <TableCell className="tabular-nums">{count(r.rows)}</TableCell>
                    <TableCell>{r.trigger_kind === 'programada' ? 'Programada' : 'Manual'}{r.demo ? ' · demostración' : ''}</TableCell>
                    <TableCell className="text-muted-foreground">{r.error ?? ''}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </section>
  )
}
