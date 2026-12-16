import { useEffect, useState, type FormEvent } from 'react'
import { BarChart3 } from 'lucide-react'
import AppShell from './AppShell'
import { Field, UserContext, type User } from './session'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

function AccessForm({ setup, onDone }: { setup: boolean; onDone: (user: User) => void }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    if (setup && data.password !== data.repeat) return setError('Las contraseñas no coinciden.')
    setBusy(true); setError('')
    const res = await fetch(`/api/auth/${setup ? 'setup' : 'login'}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }).catch(() => null)
    const body = await res?.json().catch(() => null)
    setBusy(false)
    if (!res?.ok) return setError(body?.error ?? 'No se pudo conectar con el servidor.')
    onDone(body.user)
  }

  return (
    <main className="bg-app-bg flex min-h-screen items-center justify-center p-6">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <span className="bg-primary text-primary-foreground mb-2 flex size-9 items-center justify-center rounded-lg"><BarChart3 className="size-5" /></span>
          <CardTitle className="text-xl">{setup ? 'Crea el primer administrador' : 'Inicia sesión'}</CardTitle>
          <CardDescription>{setup ? 'Todavía no hay usuarios. Esta cuenta podrá crear las demás y decidir qué redes ve cada una.' : 'Accede con tu correo y contraseña de BI Agent.'}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="flex flex-col gap-3">
            {setup && <Field label="Nombre" name="name" required maxLength={80} autoComplete="name" />}
            <Field label="Correo" name="email" type="email" required autoComplete="username" />
            <Field label="Contraseña" name="password" type="password" required minLength={setup ? 8 : undefined} maxLength={200} autoComplete={setup ? 'new-password' : 'current-password'} />
            {setup && <Field label="Repite la contraseña" name="repeat" type="password" required autoComplete="new-password" />}
            {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
            <Button type="submit" disabled={busy}>{busy ? 'Un momento…' : setup ? 'Crear administrador' : 'Entrar'}</Button>
          </form>
        </CardContent>
      </Card>
    </main>
  )
}

export default function AuthGate() {
  const [state, setState] = useState<{ authEnabled: boolean; needsSetup: boolean; user: User | null } | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => { fetch('/api/auth/status').then((r) => r.json()).then(setState).catch(() => setFailed(true)) }, [])
  if (failed) return <p className="text-destructive p-6 text-sm">No se pudo comprobar la sesión. Recarga la página.</p>
  if (!state) return null
  if (!state.authEnabled) return <AppShell />
  if (!state.user) return <AccessForm setup={state.needsSetup} onDone={(user) => setState({ authEnabled: true, needsSetup: false, user })} />
  return (
    <UserContext.Provider value={state.user}>
      <AppShell />
    </UserContext.Provider>
  )
}
