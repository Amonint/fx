import { useState } from 'react'
import { stepLabel } from '../lib/agentStream.mjs'

export type Step = { id: string; name: string; status: 'running' | 'done' | 'error' }

const fallbackSteps: Step[] = [{ id: 'interpret', name: 'Interpretando pregunta', status: 'running' }]

export default function ThinkingState({ steps, working = true }: { steps: Step[]; working?: boolean }) {
  const [manual, setManual] = useState<boolean | null>(null)
  const expanded = manual ?? working
  const rows = steps.length ? steps : working ? fallbackSteps : []
  const failed = rows.length > 0 && rows[rows.length - 1].status === 'error' // un error ya recuperado no marca el análisis

  return (
    <div className="flex w-full max-w-sm flex-col">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setManual(!expanded)}
        className="-mx-1.5 flex w-fit items-center gap-2 rounded-md px-1.5 py-1 transition-colors hover:bg-muted"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" className={working ? 'text-foreground' : 'text-muted-foreground'}>
          <path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z" />
        </svg>
        <span role="status" className={working ? 'agent-shimmer text-[13px] font-medium whitespace-nowrap' : 'text-[13px] font-medium whitespace-nowrap text-muted-foreground'}>
          {working ? 'Analizando' : failed ? 'Análisis con errores' : 'Análisis completado'}
        </span>
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={`text-muted-foreground transition-transform duration-300 ${expanded ? 'rotate-180' : ''}`}>
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      <div className="grid transition-[grid-template-rows,opacity] duration-300" style={{ gridTemplateRows: expanded ? '1fr' : '0fr', opacity: expanded ? 1 : 0 }}>
        <div className="overflow-hidden">
          <ul className="relative mt-1 ml-[5px] flex flex-col gap-1 border-l border-border py-1 pl-4">
            {rows.map((row) => (
              <li key={row.id} className="agent-fade-up flex min-h-7 items-center gap-2 px-1.5 text-[12.5px]">
                {row.status === 'running' && <span className="size-3 shrink-0 animate-spin rounded-full border-[1.5px] border-border border-t-foreground" />}
                {row.status === 'done' && (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted-foreground"><path d="M20 6L9 17l-5-5" /></svg>
                )}
                {row.status === 'error' && (
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" className="shrink-0 text-destructive"><path d="M18 6L6 18M6 6l12 12" /></svg>
                )}
                <span className={`min-w-0 truncate font-medium ${row.status === 'error' ? 'text-destructive' : 'text-foreground'}`}>{stepLabel(row.name)}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
