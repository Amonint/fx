import { useEffect, useState, type FormEvent } from 'react'
import { Pencil, Trash2, UserPlus } from 'lucide-react'
import { Field, inputClass, useUser, type User } from './session'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { NETWORK_NAMES } from '@/lib/model.mjs'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

type Account = { network: string; account: string }
const NETWORKS: Record<string, string> = NETWORK_NAMES
const key = (a: Account) => `${a.network}|${a.account}`
export const scopeLabel = (s: Account) => (s.account === '*' ? NETWORKS[s.network] : `${NETWORKS[s.network]}: ${s.account}`)

function UserForm({ user, accounts, onSaved }: { user: User | null; accounts: Account[]; onSaved: () => void }) {
  const [role, setRole] = useState(user?.role ?? 'viewer')
  const [scopes, setScopes] = useState(() => new Set(user?.scopes.map(key) ?? []))
  const [error, setError] = useState('')
  const networks = [...new Set(accounts.map((a) => a.network))]
  const toggle = (id: string) => setScopes((current) => { const next = new Set(current); next.delete(id) || next.add(id); return next })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    const body = { ...data, role, scopes: [...scopes].map((id) => { const [network, account] = id.split('|'); return { network, account } }) }
    const res = await fetch(user ? `/api/users/${user.id}` : '/api/users', { method: user ? 'PUT' : 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    if (!res.ok) return setError((await res.json()).error)
    onSaved()
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <Field label="Nombre" name="name" required maxLength={80} defaultValue={user?.name} />
      <Field label="Correo" name="email" type="email" required defaultValue={user?.email} />
      <Field label={user ? 'Nueva contraseña (vacío para conservarla)' : 'Contraseña'} name="password" type="password" required={!user} placeholder={user?.demo ? 'Usuario de ejemplo: ponle una para que pueda entrar' : undefined} minLength={8} maxLength={200} autoComplete="new-password" />
      <label className="text-foreground flex flex-col gap-1 text-sm font-medium">
        Rol
        <select className={inputClass} value={role} onChange={(e) => setRole(e.target.value as User['role'])}>
          <option value="viewer">Lector: solo ve lo que le asignes</option>
          <option value="admin">Administrador: ve y configura todo</option>
        </select>
      </label>
      {role === 'viewer' && (
        <fieldset className="border-border flex flex-col gap-3 rounded-lg border p-3">
          <legend className="text-foreground px-1 text-sm font-medium">Redes y cuentas que puede ver</legend>
          {networks.map((network) => {
            const all = scopes.has(`${network}|*`)
            return (
              <div key={network} className="flex flex-col gap-1 text-sm">
                <label className="flex items-center gap-2 font-medium"><input type="checkbox" checked={all} onChange={() => toggle(`${network}|*`)} />{NETWORKS[network]}: toda la red</label>
                {accounts.filter((a) => a.network === network && a.account !== '*').map((a) => (
                  <label key={a.account} className="text-muted-foreground flex items-center gap-2 pl-6"><input type="checkbox" disabled={all} checked={all || scopes.has(key(a))} onChange={() => toggle(key(a))} />{a.account}</label>
                ))}
              </div>
            )
          })}
          {!scopes.size && <p className="text-muted-foreground text-xs">Sin ninguna marcada no verá datos.</p>}
        </fieldset>
      )}
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      <Button type="submit">{user ? 'Guardar cambios' : 'Crear usuario'}</Button>
    </form>
  )
}

export default function UsersView() {
  const me = useUser()
  const [data, setData] = useState<{ users: User[]; accounts: Account[] } | null>(null)
  const [editing, setEditing] = useState<User | 'new' | null>(null)
  const [error, setError] = useState('')
  const load = () => fetch('/api/users').then(async (r) => { const body = await r.json(); r.ok ? setData(body) : setError(body.error) })
  useEffect(() => { load() }, [])

  async function remove(user: User) {
    if (!window.confirm(`¿Borrar a ${user.name}? Se cerrará su sesión.`)) return
    const res = await fetch(`/api/users/${user.id}`, { method: 'DELETE' })
    if (!res.ok) return setError((await res.json()).error)
    load()
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-foreground flex items-center gap-2 text-2xl font-semibold tracking-tight">Usuarios {data?.users.some((u) => u.demo) && <Badge variant="outline">Incluye datos de demostración</Badge>}</h1>
          <p className="text-muted-foreground mt-1 text-sm">Quién entra y qué redes y cuentas ve. El servidor aplica el recorte en los tableros, la exportación, el CRM y el agente.</p>
        </div>
        <Button onClick={() => setEditing('new')} disabled={!data}><UserPlus className="size-4" />Nuevo usuario</Button>
      </div>
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      {data && (
        <Card>
          <CardHeader className="pb-0"><CardTitle className="text-base">{data.users.length} {data.users.length === 1 ? 'usuario' : 'usuarios'}</CardTitle><CardDescription>El feed de Power BI no usa estas cuentas: tiene su propio token.</CardDescription></CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader className="max-md:hidden"><TableRow><TableHead>Nombre</TableHead><TableHead>Correo</TableHead><TableHead>Rol</TableHead><TableHead>Puede ver</TableHead><TableHead className="text-right">Acciones</TableHead></TableRow></TableHeader>
              <TableBody>{data.users.map((u) => (
                <TableRow key={u.id} className="max-md:flex max-md:flex-col max-md:py-2 max-md:[&>td]:px-0 max-md:[&>td]:py-1 max-md:[&>td]:text-left max-md:[&>td]:whitespace-normal">
                  <TableCell className="font-medium">{u.name} {u.demo && <Badge variant="outline">Demo, sin acceso</Badge>}</TableCell>
                  <TableCell className="break-all">{u.email}</TableCell>
                  <TableCell><Badge variant={u.role === 'admin' ? 'default' : 'outline'}>{u.role === 'admin' ? 'Administrador' : 'Lector'}</Badge></TableCell>
                  <TableCell><div className="flex flex-wrap gap-1">{u.role === 'admin' ? <span className="text-muted-foreground">Todo</span> : u.scopes.length ? u.scopes.map((s) => <Badge key={key(s)} variant="secondary">{scopeLabel(s)}</Badge>) : <span className="text-muted-foreground">Nada</span>}</div></TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <Button variant="ghost" size="icon" aria-label={`Editar a ${u.name}`} onClick={() => setEditing(u)}><Pencil className="size-4" /></Button>
                    <Button variant="ghost" size="icon" aria-label={`Borrar a ${u.name}`} disabled={u.id === me?.id} onClick={() => remove(u)}><Trash2 className="size-4" /></Button>
                  </TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
      <Dialog open={editing !== null} onOpenChange={(open: boolean) => !open && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{editing === 'new' ? 'Nuevo usuario' : 'Editar usuario'}</DialogTitle><DialogDescription>Entrega la contraseña por un canal seguro.</DialogDescription></DialogHeader>
          {editing !== null && data && <UserForm user={editing === 'new' ? null : editing} accounts={data.accounts} onSaved={() => { setEditing(null); load() }} />}
        </DialogContent>
      </Dialog>
    </section>
  )
}
