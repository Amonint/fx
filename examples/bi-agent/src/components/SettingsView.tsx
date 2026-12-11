import AgentSettingsView from './AgentSettingsView'
import MemoryView from './MemoryView'
import UsersView, { scopeLabel } from './UsersView'
import { logout, useUser } from './session'
import { SectionNav } from './ui/panel'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { blockedReason, parseHash } from '@/lib/model.mjs'

// Solo lo que existe de verdad: la cuenta de la sesión. No hay preferencias que la app no aplique.
function Profile() {
  const user = useUser()
  return (
    <section className="mx-auto w-full max-w-3xl space-y-6">
      <h1 className="text-foreground text-2xl font-semibold tracking-tight">Perfil</h1>
      <Card><CardContent className="space-y-3 text-sm">
        {user ? <>
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[10rem_1fr]">
            {[['Nombre', user.name], ['Correo', user.email], ['Rol', user.role === 'admin' ? 'Administrador' : 'Lector'],
              ['Puede ver', user.role === 'admin' ? 'Todo' : user.scopes.map(scopeLabel).join(', ') || 'Nada']].map(([term, value]) => (
              <div key={term} className="contents"><dt className="text-muted-foreground">{term}</dt><dd className="break-words">{value}</dd></div>
            ))}
          </dl>
          <Button variant="outline" onClick={logout}>Cerrar sesión</Button>
        </> : <p className="text-muted-foreground">El inicio de sesión está desactivado en esta instalación: no hay un perfil personal.</p>}
      </CardContent></Card>
    </section>
  )
}

export default function SettingsView({ tab, sub }: { tab?: string; sub?: string }) {
  const user = useUser()
  const current = tab === 'agente' || tab === 'memorias' || tab === 'usuarios' ? tab : 'perfil'
  const items = [['perfil', 'Perfil'], ['agente', 'Agente'], ['memorias', 'Memorias'], ...(user ? [['usuarios', 'Usuarios']] : [])]
    .map(([key, label]) => ({ href: `#/ajustes/${key}`, label, active: current === key }))
    .filter((item) => !blockedReason(user, parseHash(item.href)))
  return (
    <>
      <SectionNav label="Secciones de Ajustes" items={items} />
      {current === 'agente' ? <AgentSettingsView tab={sub} /> : current === 'memorias' ? <MemoryView /> : current === 'usuarios' ? <UsersView /> : <Profile />}
    </>
  )
}
