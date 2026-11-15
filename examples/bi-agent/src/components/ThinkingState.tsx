import { useState } from 'react'

const STEPS = ['Interpretando pregunta', 'Redactando plan']
const EXECUTE_STEPS = ['Consultando catálogo BI', 'Ejecutando consulta', 'Redactando conclusión']

export default function ThinkingState({
  working = true,
  phase = 'plan',
}: {
  working?: boolean
  phase?: 'plan' | 'execute'
}) {
  const [expanded, setExpanded] = useState(false)
  const steps = phase === 'plan' ? STEPS : EXECUTE_STEPS

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-2 rounded-md p-1 text-sm transition-colors hover:bg-muted"
      >
        {working && (
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" className="animate-spin text-muted-foreground">
            <path d="M12 2l1.8 5.4h5.7l-4.6 3.3 1.8 5.4-4.7-3.4-4.7 3.4 1.8-5.4-4.6-3.3h5.7z" />
          </svg>
        )}
        <span className={`font-medium ${working ? 'text-muted-foreground' : 'text-foreground'}`}>
          {working ? 'Analizando…' : 'Análisis completado'}
        </span>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          className={`ml-auto text-muted-foreground transition-transform ${expanded ? 'rotate-180' : ''}`}
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>

      {expanded && (
        <div className="rounded-md border border-input bg-muted/30 p-3 space-y-1">
          {steps.map((step, i) => (
            <div key={step} className="flex items-center gap-2 text-sm">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-muted-foreground">
                <path d="M20 6L9 17l-5-5" />
              </svg>
              <span className="text-muted-foreground">{step}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
