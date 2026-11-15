import { useEffect, useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

function formatCurrency(value: number) {
  return `$${Number(value || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })}`
}

type AccountSummary = { channel: string; totalSpend: number; totalLeads: number; cpl: number }

export default function AccountsView({ onSelect }: { onSelect: (channel: string) => void }) {
  const [accounts, setAccounts] = useState<AccountSummary[] | null>(null)

  useEffect(() => {
    let cancelled = false
    fetch('/api/dashboard')
      .then((response) => response.json())
      .then(async ({ channels }: { channels: string[] }) => {
        const summaries = await Promise.all(
          channels.map(async (channel) => {
            const data = await fetch('/api/dashboard', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ channel }) }).then((response) => response.json())
            return { channel, totalSpend: data.kpis.totalSpend, totalLeads: data.kpis.totalLeads, cpl: data.kpis.cpl }
          }),
        )
        if (!cancelled) setAccounts(summaries)
      })
    return () => { cancelled = true }
  }, [])

  return (
    <section className="w-full space-y-6">
      <div>
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">Selecciona una cuenta</h1>
        <p className="text-muted-foreground mt-1 text-sm">Cada cuenta conectada tiene su propio dashboard y agente BI dedicado.</p>
      </div>
      <Card>
        <CardContent className="p-0">
          <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Cuenta</TableHead>
            <TableHead>Inversión</TableHead>
            <TableHead>Leads</TableHead>
            <TableHead>CPL</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {accounts?.map((account) => (
            <TableRow key={account.channel} className="cursor-pointer" onClick={() => onSelect(account.channel)}>
              <TableCell><Badge variant="secondary">{account.channel}</Badge></TableCell>
              <TableCell>{formatCurrency(account.totalSpend)}</TableCell>
              <TableCell>{Math.round(account.totalLeads).toLocaleString()}</TableCell>
              <TableCell>{formatCurrency(account.cpl)}</TableCell>
            </TableRow>
          ))}
          {!accounts && Array.from({ length: 3 }).map((_, i) => (
            <TableRow key={i}><TableCell colSpan={4}><Skeleton className="h-6 w-full" /></TableCell></TableRow>
          ))}
        </TableBody>
          </Table>
        </CardContent>
      </Card>
    </section>
  )
}
