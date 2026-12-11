import AccountDashboardView from './AccountDashboardView'
import NetworksCompareView from './NetworksCompareView'
import { useUser } from './session'
import { PeriodPending, SectionNav } from './ui/panel'
import { accounts } from '@/lib/accounts'
import type { Route } from '@/lib/model.mjs'
import { networkNames } from '@/lib/useHashRoute'

// La red es un filtro (?red=meta). Sin red, o con varias, se muestra la comparativa.
export default function CampaignsView({ route }: { route: Route }) {
  const user = useUser()
  const account = accounts.find((a) => a.network === route.query.red)
  const visible = accounts.filter((a) => user?.role !== 'viewer' || user.scopes.some((s) => s.network === a.network))
  return (
    <>
      <PeriodPending />
      <SectionNav label="Filtro de red" items={[
        { href: '#/campanas', label: 'Todas las redes', active: !account },
        ...visible.map((a) => ({ href: `#/campanas?red=${a.network}`, label: networkNames[a.network], active: account === a })),
      ]} />
      {account ? <AccountDashboardView key={account.network} account={account} /> : <NetworksCompareView />}
    </>
  )
}
