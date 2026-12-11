import EChartFrame from '../charts/EChartFrame'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './card'
import { cn } from '@/lib/utils'

export function Panel({ title, question, option, height = 320 }: { title: string; question: string; option: object | null; height?: number }) {
  return (
    <Card>
      <CardHeader className="pb-0">
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{question}</CardDescription>
      </CardHeader>
      <CardContent>{option ? <EChartFrame option={option as never} height={height} /> : <p className="text-muted-foreground text-sm">Sin datos para estos filtros.</p>}</CardContent>
    </Card>
  )
}

// Secciones dentro de un área: enlaces con la actual marcada.
export function SectionNav({ label, items }: { label: string; items: { href: string; label: string; active: boolean }[] }) {
  return (
    <nav aria-label={label} className="border-border mb-6 flex flex-wrap gap-x-1 border-b">
      {items.map((item) => (
        <a key={item.href} href={item.href} aria-current={item.active ? 'page' : undefined}
          className={cn('border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap', item.active ? 'border-primary text-foreground' : 'text-muted-foreground hover:text-foreground border-transparent')}>
          {item.label}
        </a>
      ))}
    </nav>
  )
}

// Una cifra lleva a su detalle en la misma pantalla. Es un botón: el hash ya lo usa el enrutado.
export function showDetail(id: string) {
  const el = document.getElementById(id)
  el?.scrollIntoView({ block: 'start' })
  el?.focus({ preventScroll: true })
}
