// Sesión en el cliente. Módulo aparte para no crear un ciclo AuthGate -> AppShell -> AuthGate.
import { createContext, useContext } from 'react'

export type User = { id: string; email: string; name: string; role: 'admin' | 'viewer'; demo: boolean; scopes: { network: string; account: string }[] }
export const UserContext = createContext<User | null>(null)
export const useUser = () => useContext(UserContext)

export async function logout() {
  await fetch('/api/auth/logout', { method: 'POST' })
  window.location.reload()
}

export const inputClass = 'border-input bg-surface text-foreground focus-visible:ring-ring h-9 w-full rounded-lg border px-3 text-sm outline-none focus-visible:ring-2'

export function Field({ label, ...props }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className="text-foreground flex flex-col gap-1 text-sm font-medium">
      {label}
      <input className={inputClass} {...props} />
    </label>
  )
}
