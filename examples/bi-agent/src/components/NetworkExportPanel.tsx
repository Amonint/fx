import { useEffect, useState } from 'react'
import { Search, X } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { ExportParams } from '@/lib/downloadExport'

export type ExportTable = { table: string; domain: string; description: string; columns: { key: string; description: string; type: string }[] }

export function useNetworkTables(network: string) {
  const [tables, setTables] = useState<ExportTable[] | null>(null)
  useEffect(() => {
    let current = true
    setTables(null)
    fetch(`/api/export?network=${network}`).then((r) => r.json()).then((d) => current && setTables(d.tables ?? [])).catch(() => current && setTables([]))
    return () => { current = false }
  }, [network])
  return tables
}

const derived = (d: string) => /derived|calculad/i.test(d)

// Elige tabla y columnas de una red (todas las del catálogo BI, con su origen api/calculado) y reporta el spec al padre.
export default function NetworkExportPanel({ network, onSpec }: { network: string; onSpec: (spec: Omit<ExportParams, 'format'> | null) => void }) {
  const tables = useNetworkTables(network)
  const [table, setTable] = useState('')
  const [selected, setSelected] = useState<string[]>([])
  const [query, setQuery] = useState('')

  const current = tables?.find((t) => t.table === table)
  useEffect(() => { if (tables?.length) setTable(tables[0].table) }, [tables])
  useEffect(() => { setSelected(current?.columns.map((c) => c.key) ?? []) }, [current])
  useEffect(() => { onSpec(table && selected.length ? { network, dataset: table, columns: selected } : null) }, [network, table, selected])

  const q = query.trim().toLowerCase()
  const cols = (current?.columns ?? []).filter((c) => !q || c.key.toLowerCase().includes(q) || c.description.toLowerCase().includes(q))
  const toggle = (k: string) => setSelected((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]))

  if (!tables) return <p className="text-muted-foreground text-sm">Cargando opciones…</p>
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_20rem]">
      <Card><CardContent className="space-y-3">
        <Select value={table} onValueChange={setTable}>
          <SelectTrigger aria-label="Tabla" className="w-full"><SelectValue /></SelectTrigger>
          <SelectContent>{tables.map((t) => <SelectItem key={t.table} value={t.table}>{t.table}</SelectItem>)}</SelectContent>
        </Select>
        {current && <p className="text-muted-foreground text-xs">{current.description}</p>}
        <label className="border-input flex items-center gap-2 rounded-lg border px-2.5 py-1.5"><Search className="text-muted-foreground size-4" /><input aria-label="Buscar campo" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar campo…" className="flex-1 bg-transparent text-sm outline-none" /></label>
        <div className="divide-border divide-y rounded-lg border">
          {cols.map((c) => (
            <label key={c.key} className="hover:bg-subtle flex cursor-pointer items-start gap-3 px-3 py-2 text-sm">
              <input type="checkbox" className="mt-0.5" checked={selected.includes(c.key)} onChange={() => toggle(c.key)} />
              <span><span className="font-medium">{c.key}</span>{derived(c.description) && <span className="bg-amber-soft ml-2 rounded-full px-1.5 text-[10px]">calculado</span>}<span className="text-muted-foreground block text-xs">{c.description}</span></span>
            </label>
          ))}
          {!cols.length && <p className="text-muted-foreground p-3 text-sm">Sin resultados.</p>}
        </div>
      </CardContent></Card>
      <div className="space-y-4">
        <Card><CardContent className="space-y-2">
          <div className="flex items-center justify-between"><h2 className="text-sm font-semibold">Columnas elegidas <span className="bg-brand-soft text-primary ml-1 rounded-full px-2 text-xs">{selected.length}</span></h2>{!!selected.length && <button className="text-primary text-xs" onClick={() => setSelected([])}>Quitar todas</button>}</div>
          <ul className="max-h-64 space-y-1 overflow-auto">{selected.map((k) => <li key={k} className="bg-subtle flex items-center justify-between rounded-lg px-2.5 py-1.5 text-sm">{k}<button aria-label={`Quitar ${k}`} onClick={() => toggle(k)}><X className="text-muted-foreground size-3.5" /></button></li>)}</ul>
        </CardContent></Card>
      </div>
    </div>
  )
}
