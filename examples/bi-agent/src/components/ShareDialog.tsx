import { useState } from 'react'
import { Link2, Share2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useStored } from '@/lib/useStored'
import { cn } from '@/lib/utils'

type ShareLink = { id: string; createdAt: string; days: string; download: boolean; views: number }

// ponytail: links are simulated (no backend share endpoint yet); stored per browser.
export default function ShareDialog({ label }: { label: string }) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'link' | 'mail'>('link')
  const [days, setDays] = useState('7')
  const [download, setDownload] = useState(false)
  const [links, setLinks] = useStored<ShareLink[]>('bi-share-links', [])
  const [current, setCurrent] = useState<string | null>(null)
  const [emails, setEmails] = useState('')
  const [note, setNote] = useState<string | null>(null)
  const url = (id: string) => `app.bi-agent.com/s/${id}`

  function create() {
    const id = Math.random().toString(36).slice(2, 10)
    setLinks((l) => [{ id, createdAt: new Date().toISOString(), days, download, views: 0 }, ...l])
    setCurrent(id)
  }
  async function copy() {
    if (!current) return
    try { await navigator.clipboard.writeText(`https://${url(current)}`); setNote('Enlace copiado.') } catch { setNote('No se pudo copiar; selecciónalo a mano.') }
  }
  function send() {
    const list = emails.split(/[,\s]+/).filter((e) => /^\S+@\S+\.\S+$/.test(e))
    setNote(list.length ? `Simulado: se enviaría a ${list.join(', ')}.` : 'Escribe al menos un correo válido.')
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); setNote(null) }}>
      <DialogTrigger asChild><Button variant="outline"><Share2 className="size-4" />Compartir</Button></DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Compartir reporte</DialogTitle>
          <DialogDescription>Cualquier persona con el enlace verá esta vista en solo lectura.</DialogDescription>
        </DialogHeader>
        <div className="border-border flex gap-4 border-b text-sm">
          {([['link', 'Enlace'], ['mail', 'Enviar por correo']] as const).map(([k, l]) => <button key={k} onClick={() => { setTab(k); setNote(null) }} className={cn('-mb-px border-b-2 pb-2 font-medium', tab === k ? 'border-primary text-primary' : 'text-muted-foreground border-transparent')}>{l}</button>)}
        </div>
        <p className="bg-subtle text-muted-foreground rounded-lg px-3 py-2 text-xs">{label}</p>

        {tab === 'link' ? (
          <div className="space-y-4 text-sm">
            <div className="space-y-1"><label className="font-medium">El enlace caduca en</label>
              <Select value={days} onValueChange={setDays}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>{[['1', '1 día'], ['7', '7 días'], ['30', '30 días'], ['0', 'Nunca']].map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select></div>
            <label className="flex items-center justify-between gap-3"><span><span className="font-medium">Permitir descargar datos</span><span className="text-muted-foreground block text-xs">Si lo desactivas, solo se pueden ver los gráficos y las tablas.</span></span><input type="checkbox" checked={download} onChange={(e) => setDownload(e.target.checked)} /></label>
            <Button onClick={create}><Link2 className="size-4" />Crear enlace</Button>
            {current && <div className="space-y-1"><p className="text-muted-foreground text-xs">Enlace de solo lectura</p><div className="flex items-center gap-2"><code className="bg-subtle flex-1 truncate rounded-lg px-3 py-2 text-xs">{url(current)}</code><Button variant="outline" size="sm" onClick={copy}>Copiar enlace</Button></div></div>}
            <div className="space-y-2"><p className="flex items-center justify-between font-medium">Enlaces activos<span className="bg-brand-soft text-primary rounded-full px-2 text-xs">{links.length} activos</span></p>
              {links.map((l) => <div key={l.id} className="border-border flex items-center justify-between rounded-lg border px-3 py-2"><span><span className="font-medium">Creado {new Date(l.createdAt).toLocaleString()}</span><span className="text-muted-foreground block text-xs">{l.days === '0' ? 'No caduca' : `Caduca en ${l.days} días`} · {l.download ? 'Con descarga' : 'Solo lectura'}</span></span><button className="text-destructive text-xs" onClick={() => setLinks((x) => x.filter((y) => y.id !== l.id))}>Revocar</button></div>)}
              {!links.length && <p className="text-muted-foreground text-xs">Todavía no hay enlaces.</p>}</div>
          </div>
        ) : (
          <div className="space-y-3 text-sm">
            <label className="flex flex-col gap-1 font-medium">Destinatarios<input value={emails} onChange={(e) => setEmails(e.target.value)} placeholder="ana@empresa.com, luis@empresa.com" className="border-input rounded-lg border bg-transparent px-2.5 py-1.5 font-normal" /></label>
            <Button onClick={send}>Enviar</Button>
          </div>
        )}
        {note && <p role="status" className="text-muted-foreground text-xs">{note}</p>}
        <DialogFooter><p className="text-muted-foreground mr-auto self-center text-xs">El enlace respeta filtros, período y pestaña.</p><Button onClick={() => setOpen(false)}>Listo</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
