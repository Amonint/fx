import { useState } from 'react'
import { Plus, RefreshCw, X } from 'lucide-react'
import BrandLogo from './BrandLogo'
import DemoBadge from './DemoBadge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { count, when } from '@/lib/format.mjs'
import { AREAS, type Source } from '@/lib/model.mjs'
import { SOURCE_STATUS } from '@/lib/status'
import { api, useApi } from '@/lib/useApi'
import { cn } from '@/lib/utils'

type Run = { id: number; source: string; started_at: string; status: string; rows: number | null; error: string | null; demo: number; trigger_kind: string }
type State = { schedule: { enabled: boolean; times: string[] }; next: string | null; history: Run[] }

const input = 'border-border bg-background text-foreground rounded-lg border px-2 py-1 text-sm'
const dot = (status: string) => <span aria-hidden className={cn('inline-block size-2 shrink-0 rounded-full', status === 'ok' ? 'bg-emerald-500' : status === 'not_connected' ? 'bg-muted-foreground/40' : 'bg-destructive')} />
const areas = (ids: Source['usedIn']) => ids.map((id) => AREAS.find((a) => a.id === id)?.label).join(', ') || 'Ninguna'

// Fuentes: el estado sale solo de /api/sources; aquí no se conecta ni desconecta nada.
export default function SyncView() {
  const sources = useApi<Source[]>('/api/sources')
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
      // La barra superior y la insignia releen /api/sources con este evento (useSources).
      window.dispatchEvent(new Event('hashchange'))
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
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">Fuentes</h1>
          <p className="text-muted-foreground mt-1 text-sm">Qué datos hay, hasta cuándo llegan y dónde se usan. Se actualizan solos a las horas programadas (hora de Ecuador).</p>
        </div>
        <div className="flex items-center gap-3">
          {sources.data?.some((s) => s.demo) && <DemoBadge />}
          <Button onClick={syncNow} disabled={busy || Boolean(error)}><RefreshCw className={cn('size-4', busy && 'animate-spin')} />{busy ? 'Sincronizando…' : 'Sincronizar ahora'}</Button>
        </div>
      </div>
      {error && <p className="text-destructive text-sm">{error}</p>}
      {notice && <p role="status" className="bg-brand-soft text-foreground rounded-lg px-3 py-2 text-sm">{notice}</p>}

      <Card>
        <CardContent className="overflow-x-auto">
          {!sources.data ? <p className="text-muted-foreground text-sm">{sources.error ? 'No se pudo leer el estado de las fuentes.' : 'Cargando…'}</p> : (
            <Table>
              <TableHeader><TableRow><TableHead>Fuente</TableHead><TableHead>Estado</TableHead><TableHead className="hidden sm:table-cell">Datos al</TableHead><TableHead className="hidden sm:table-cell">Usada en</TableHead></TableRow></TableHeader>
              <TableBody>
                {sources.data.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium whitespace-normal"><span className="flex items-center gap-2"><BrandLogo brand={s.id === 'crm' ? 'db' : s.id} className="size-4" />{s.name}{s.id === 'instagram' && <a href="#/organico" className="text-primary ml-2 text-xs underline">Ver orgánico</a>}</span></TableCell>
                    <TableCell className="whitespace-normal">
                      <span className="flex items-center gap-1.5 whitespace-nowrap">{dot(s.status)}{SOURCE_STATUS[s.status]}{s.demo && ' · demo'}</span>
                      {s.dataThrough && <span className="text-muted-foreground block text-xs whitespace-nowrap sm:hidden">al {when(s.dataThrough)}</span>}
                      {s.error && <span className="text-destructive block text-xs">{s.error}</span>}
                    </TableCell>
                    <TableCell className="hidden whitespace-nowrap tabular-nums sm:table-cell">{when(s.dataThrough)}</TableCell>
                    <TableCell className="text-muted-foreground hidden sm:table-cell">{areas(s.usedIn)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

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
                    <TableCell>{sources.data?.find((s) => s.id === r.source)?.name ?? r.source}</TableCell>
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
