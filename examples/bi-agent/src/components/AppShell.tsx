import { useState } from 'react'
import AccountDashboardView from './AccountDashboardView'
import AccountsView from './AccountsView'
import ConnectionsView from './ConnectionsView'
import { Button } from '@/components/ui/button'

type Screen = { level: 'connections' } | { level: 'accounts' } | { level: 'account'; channel: string }

export default function AppShell() {
  const [screen, setScreen] = useState<Screen>({ level: 'connections' })

  const handleBack = () => {
    if (screen.level === 'account') setScreen({ level: 'accounts' })
    else if (screen.level === 'accounts') setScreen({ level: 'connections' })
  }

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-50 flex w-full shrink-0 items-center justify-between border-b border-border bg-background/95 px-6 py-2.5 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <p className="m-0 text-sm font-extrabold tracking-[0.12em] text-[var(--chart-2)]">FX · BI AGENT</p>
        {screen.level !== 'connections' && (
          <Button variant="ghost" size="sm" onClick={handleBack}>
            ← Atrás
          </Button>
        )}
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-6">
        {screen.level === 'connections' && <ConnectionsView onContinue={() => setScreen({ level: 'accounts' })} />}
        {screen.level === 'accounts' && <AccountsView onSelect={(channel) => setScreen({ level: 'account', channel })} />}
        {screen.level === 'account' && <AccountDashboardView channel={screen.channel} />}
      </main>
    </div>
  )
}
