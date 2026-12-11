import AgentView from './AgentView'
import PeriodPicker from './PeriodPicker'
import { useHashRoute } from '@/lib/useHashRoute'

export default function AssistantView() {
  const { query } = useHashRoute()
  return (
    <section className="flex min-h-[calc(100vh-8.5rem)] w-full flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-foreground text-2xl font-semibold tracking-tight">Asistente</h1>
          <p className="text-muted-foreground mt-1 text-sm">Pregunta en lenguaje natural sobre tus cuentas conectadas.</p>
        </div>
        <PeriodPicker query={query} />
      </div>
      <AgentView query={query} />
    </section>
  )
}
