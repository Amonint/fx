import AgentView from './AgentView'

export default function AssistantView() {
  return (
    <section className="flex min-h-[calc(100vh-8.5rem)] w-full flex-col gap-6">
      <div>
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">Asistente</h1>
        <p className="text-muted-foreground mt-1 text-sm">Pregunta en lenguaje natural sobre tus cuentas conectadas.</p>
      </div>
      <AgentView />
    </section>
  )
}
