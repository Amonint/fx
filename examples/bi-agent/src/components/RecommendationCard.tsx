import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'

export type RecommendationOption = {
  key: string
  body: string
  label: string
  cta: string
  /** reemplaza el botón principal (p. ej. un diálogo de compartir) */
  action?: ReactNode
}

export default function RecommendationCard({
  title = '¿Qué hacemos con este resultado?',
  options,
  onAccept,
}: {
  title?: string
  options: RecommendationOption[]
  onAccept: (key: string) => void
}) {
  const [selected, setSelected] = useState(0)
  const [open, setOpen] = useState(false)
  const [accepted, setAccepted] = useState(false)
  if (!options.length) return null

  const active = options[selected] ?? options[0]
  const others = options.map((option, index) => ({ option, index })).filter(({ index }) => index !== selected)

  return (
    <div className="agent-fade-up w-full max-w-sm overflow-hidden rounded-xl bg-card text-card-foreground ring-1 ring-foreground/10">
      <div className="px-4 pt-4 pb-3">
        <p className="text-[14px] font-medium text-foreground">{title}</p>
        <p key={active.key} className="agent-fade-up mt-1.5 text-[13px] leading-relaxed text-muted-foreground">{active.body}</p>
      </div>

      <div className="grid transition-[grid-template-rows,opacity] duration-300" style={{ gridTemplateRows: open ? '1fr' : '0fr', opacity: open ? 1 : 0 }}>
        <div className="overflow-hidden">
          <div className="border-t border-border px-2 py-2">
            <p className="px-1.5 pb-1 text-[11px] font-medium text-muted-foreground">Otras opciones</p>
            {others.map(({ option, index }) => (
              <button
                key={option.key}
                type="button"
                tabIndex={open ? 0 : -1}
                onClick={() => { setSelected(index); setAccepted(false) }}
                className="flex w-full items-center gap-2.5 rounded-md px-1.5 py-1.5 text-left transition-colors hover:bg-muted"
              >
                <span className="min-w-0 flex-1 truncate text-[12.5px] text-foreground">{option.label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border bg-muted/40 px-3 py-2">
        <span className="text-[12.5px] font-medium text-muted-foreground">{active.label}</span>
        <span className="flex items-center gap-1.5">
          {others.length > 0 && (
            <Button variant="outline" size="sm" aria-expanded={open} onClick={() => setOpen((current) => !current)}>Alternativas</Button>
          )}
          {active.action ?? (
            <Button size="sm" disabled={accepted} onClick={() => { setAccepted(true); onAccept(active.key) }}>
              {accepted ? 'Listo' : active.cta}
            </Button>
          )}
        </span>
      </div>
    </div>
  )
}
