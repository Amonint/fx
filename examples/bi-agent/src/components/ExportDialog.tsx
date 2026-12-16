import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { downloadExport } from '@/lib/downloadExport'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

type Option = { value: string; label: string }
type Field = { key: string; label: string; description: string }
type Catalog = { levels: Option[]; fields: Field[]; breakdowns: Option[]; datePresets: Option[] }

export default function ExportDialog({ campaignName, adsetName, adName }: { campaignName?: string; adsetName?: string; adName?: string }) {
  const [open, setOpen] = useState(false)
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [level, setLevel] = useState('campaign')
  const [breakdown, setBreakdown] = useState('none')
  const [datePreset, setDatePreset] = useState('last_30d')
  const [since, setSince] = useState('')
  const [until, setUntil] = useState('')
  const [format, setFormat] = useState('csv')
  const [selectedFields, setSelectedFields] = useState<string[]>(['impressions', 'spend', 'leads'])
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)

  useEffect(() => {
    if (open && !catalog) fetch('/api/export').then((r) => r.json()).then(setCatalog)
  }, [open, catalog])

  function toggleField(key: string) {
    setSelectedFields((prev) => (prev.includes(key) ? prev.filter((f) => f !== key) : [...prev, key]))
  }

  async function handleDownload() {
    setError(null)
    setDownloading(true)
    const message = await downloadExport({ level, fields: selectedFields, breakdown, datePreset, since, until, campaignName, adsetName, adName, format })
    setDownloading(false)
    if (message) setError(message)
    else setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">Exportar</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Exportar reporte de Meta Ads</DialogTitle>
          <DialogDescription>Elige qué traer, en qué rango de fechas, y descarga el archivo.</DialogDescription>
        </DialogHeader>

        {!catalog ? (
          <p className="text-sm text-muted-foreground">Cargando opciones…</p>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-sm font-medium">Nivel</label>
                <Select value={level} onValueChange={setLevel}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{catalog.levels.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-sm font-medium">Desagregar por</label>
                <Select value={breakdown} onValueChange={setBreakdown}>
                  <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>{catalog.breakdowns.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium">Rango de fechas</label>
              <Select value={datePreset} onValueChange={setDatePreset}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{catalog.datePresets.map((o) => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
              </Select>
              {datePreset === 'custom' && (
                <div className="flex gap-2 pt-1">
                  <input type="date" value={since} onChange={(e) => setSince(e.target.value)} className="rounded-md border border-input bg-transparent px-2 py-1 text-sm" />
                  <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} className="rounded-md border border-input bg-transparent px-2 py-1 text-sm" />
                </div>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium">Campos a exportar</label>
              <div className="grid grid-cols-2 gap-2 rounded-md border border-border p-2 max-h-48 overflow-y-auto">
                {catalog.fields.map((field) => (
                  <label key={field.key} className="flex items-start gap-2 text-sm">
                    <input type="checkbox" className="mt-0.5" checked={selectedFields.includes(field.key)} onChange={() => toggleField(field.key)} />
                    <span>
                      {field.label}
                      <span className="block text-xs text-muted-foreground">{field.description}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium">Formato</label>
              <Select value={format} onValueChange={setFormat}>
                <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="csv">CSV</SelectItem>
                  <SelectItem value="xlsx">XLSX</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {error && <p className="text-sm text-destructive">{error}</p>}
          </div>
        )}

        <DialogFooter>
          <Button onClick={handleDownload} disabled={downloading || !catalog}>{downloading ? 'Generando…' : 'Descargar'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
