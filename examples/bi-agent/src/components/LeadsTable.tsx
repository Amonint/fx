// Lista de leads del nodo elegido: solo seudónimo, programa, centro, etapa y fechas.
import { useState } from 'react'
import { inputClass } from './session'
import Provisional from './Provisional'
import { count, shortDate } from '@/lib/format.mjs'
import { paramsOf, PATH_KEYS, type Leads } from '@/lib/desglose'
import { CENTERS } from '@/lib/universidad.mjs'
import { useJson } from '@/lib/useApi'
import { networkNames, setQuery } from '@/lib/useHashRoute'
import { cn } from '@/lib/utils'

const STAGES = ['Nuevo', 'Contactado', 'Calificado', 'Postulante', 'Admitido', 'Matriculado', 'Perdido']
const METHOD: Record<string, string> = { ad_id: 'ID de anuncio', campaign_id: 'ID de campaña', utm_id: 'utm_id', nombre: 'nombre (débil)' }

export default function LeadsTable({ q }: { q: Record<string, string | undefined> }) {
  const [text, setText] = useState('')
  const params = paramsOf(q, ['periodo', 'since', 'until', ...PATH_KEYS, 'nivel', 'programa', 'etapa', 'centro', 'madurez', 'atribucion', 'pagina'])
  if (text) params.set('q', text)
  const { data, error } = useJson<Leads>(`/api/leads?${params}`)
  const control = cn(inputClass, 'h-8 w-auto')
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1
  const page = data?.page ?? 1
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Etapa" className={control} value={q.etapa ?? ''} onChange={(e) => setQuery({ etapa: e.target.value || undefined, pagina: undefined })}><option value="">Etapa: todas</option>{STAGES.map((s) => <option key={s}>{s}</option>)}</select>
        <select aria-label="Centro" className={control} value={q.centro ?? ''} onChange={(e) => setQuery({ centro: e.target.value || undefined, pagina: undefined })}><option value="">Centro: todos</option>{CENTERS.map((c: { centro: string }) => <option key={c.centro}>{c.centro}</option>)}</select>
        <select aria-label="Madurez" className={control} value={q.madurez ?? ''} onChange={(e) => setQuery({ madurez: e.target.value || undefined, pagina: undefined })}><option value="">Madurez: todas</option><option value="madura">Cohorte madura</option><option value="provisional">Provisional</option></select>
        <select aria-label="Atribución" className={control} value={q.atribucion ?? ''} onChange={(e) => setQuery({ atribucion: e.target.value || undefined, pagina: undefined })}><option value="">Atribución: todas</option>{Object.entries(METHOD).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        <input type="search" aria-label="Buscar lead" placeholder="Código, programa o centro" className={cn(inputClass, 'h-8 w-52')} value={text} onChange={(e) => { setText(e.target.value); setQuery({ pagina: undefined }) }} />
      </div>
      {error && <p role="alert" className="text-destructive text-sm">No se pudieron cargar los leads: {error}</p>}
      {!data && !error && <p className="text-muted-foreground text-sm">Cargando…</p>}
      {data && <>
        <p className="text-muted-foreground text-xs">{count(data.total)} leads. Ficha con seudónimo: sin nombre, correo ni teléfono. La exportación de personas no está disponible en la demo.</p>
        <div className="border-border bg-surface overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead className="text-muted-foreground border-border border-b text-xs"><tr>{['Lead', 'Ingreso', 'Red', 'Programa', 'Centro', 'Etapa', 'Días en etapa', '1.er contacto', 'Atribución'].map((h) => <th key={h} scope="col" className="px-3 py-2 text-left font-medium whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>
              {data.rows.map((l) => (
                <tr key={l.id} className="border-border hover:bg-subtle border-b last:border-0">
                  <th scope="row" className="px-3 py-2 text-left font-medium"><button type="button" className="text-primary underline" onClick={() => setQuery({ lead: l.code })}>{l.code}</button></th>
                  <td className="px-3 py-2 whitespace-nowrap tabular-nums">{shortDate(l.date)}</td><td className="px-3 py-2">{networkNames[l.network]}</td><td className="px-3 py-2">{l.program ?? '—'}</td><td className="px-3 py-2">{l.center ?? '—'}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{l.stage}{l.stage === 'Matriculado' && !l.mature && <Provisional />}</td>
                  <td className="px-3 py-2 tabular-nums">{l.daysInStage}</td><td className="px-3 py-2 tabular-nums">{l.firstContactDays == null ? 'sin contacto' : `${l.firstContactDays} d`}</td><td className="px-3 py-2 whitespace-nowrap">{METHOD[l.method]}</td>
                </tr>
              ))}
              {!data.rows.length && <tr><td colSpan={9} className="text-muted-foreground px-3 py-6 text-center">Ningún lead con estos filtros.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <button type="button" disabled={page <= 1} className="border-border rounded-md border px-3 py-1 disabled:opacity-40" onClick={() => setQuery({ pagina: String(page - 1) })}>Anterior</button>
          <span className="text-muted-foreground tabular-nums">Página {page} de {pages}</span>
          <button type="button" disabled={page >= pages} className="border-border rounded-md border px-3 py-1 disabled:opacity-40" onClick={() => setQuery({ pagina: String(page + 1) })}>Siguiente</button>
        </div>
      </>}
    </div>
  )
}
