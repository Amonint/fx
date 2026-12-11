import { useState } from 'react'
import { UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useStored } from '@/lib/useStored'

const roles = [
  ['admin', 'Administrador', 'Puede cambiar la configuración e invitar a más miembros'],
  ['editor', 'Editor', 'Puede crear y editar reportes y envíos programados'],
  ['lector', 'Lector', 'Solo puede ver los reportes'],
] as const

type Invite = { email: string; role: string; note: string; at: string }

// ponytail: invitaciones simuladas (no hay backend de miembros todavía); se guardan por navegador.
export default function InviteMembersDialog() {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [role, setRole] = useState('editor')
  const [note, setNote] = useState('')
  const [, setInvites] = useStored<Invite[]>('bi-invites', [])
  const emails = text.split(/[,;\s]+/).filter((e) => /^\S+@\S+\.\S+$/.test(e))

  function send() {
    const at = new Date().toISOString()
    setInvites((l) => [...emails.map((email) => ({ email, role, note, at })), ...l])
    setText(''); setNote(''); setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button className="text-muted-foreground hover:bg-subtle hover:text-foreground flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors">
          <UserPlus className="size-4 shrink-0" />Añadir miembros
        </button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader className="items-center text-center">
          <UserPlus className="text-muted-foreground size-6" />
          <DialogTitle>Añadir miembros</DialogTitle>
          <DialogDescription>Escribe o pega correos electrónicos separados por comas.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 text-sm">
          <input autoFocus value={text} onChange={(e) => setText(e.target.value)} placeholder="Busca nombres o correos"
            className="border-input focus-visible:border-ring focus-visible:ring-ring/50 w-full rounded-lg border bg-transparent px-3 py-2 outline-none focus-visible:ring-3" />
          <div className="space-y-1"><label className="font-medium">Rol</label>
            <Select value={role} onValueChange={setRole}><SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
              <SelectContent>{roles.map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}</SelectContent></Select>
            <p className="text-muted-foreground text-xs">{roles.find((r) => r[0] === role)?.[2]}</p></div>
          <div className="space-y-1"><label className="font-medium">Mensaje</label>
            <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Añade una nota a tu invitación..."
              className="border-input focus-visible:border-ring focus-visible:ring-ring/50 w-full resize-none rounded-lg border bg-transparent px-3 py-2 outline-none focus-visible:ring-3" /></div>
        </div>
        <DialogFooter className="flex-col gap-2 sm:flex-col">
          <Button disabled={!emails.length} onClick={send} className="w-full">Enviar invitación{emails.length > 1 ? ` (${emails.length})` : ''}</Button>
          <Button variant="outline" onClick={() => setOpen(false)} className="w-full">Cancelar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
