import { useEffect, useRef, useState } from 'react'
import { plainText } from '../lib/parseConclusion.mjs'
import { answerContext, applyEvent, initialAgentState, isFinished, parseStreamLine } from '../lib/agentStream.mjs'
import { dateRange, when } from '../lib/format.mjs'
import type { Query, Source } from '../lib/model.mjs'
import { useSources } from '../lib/status'
import { setQuery } from '../lib/useHashRoute'
import { useUser } from './session'
import AgentOrb from './AgentOrb'
import ApprovalCard from './ApprovalCard'
import AgentReport from './AgentReport'
import ShareDialog from './ShareDialog'
import RecommendationCard, { type RecommendationOption } from './RecommendationCard'
import ThinkingState from './ThinkingState'
import { Button } from '@/components/ui/button'
import { AIChatInput } from '@/components/ui/interactive-ai-chat-input-with-micro-interactions'

const quickPrompts = [
  '¿Qué anuncios superan la meta de CPL en más de 30%?',
  '¿Cuál es el CPL por país?',
  '¿Qué combinación de edad y género tiene mejor CTR?',
]

type AgentState = ReturnType<typeof initialAgentState>
type Message =
  | { id: string; role: 'user'; text: string }
  | { id: string; role: 'agent'; question: string; period: Query; state: AgentState; showTable: boolean }

function downloadCsv(report: { title?: string; columns: { name: string }[]; rows: Record<string, unknown>[] }) {
  const cols = report.columns.map((column) => column.name)
  const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`
  const csv = [cols.map(escape).join(','), ...report.rows.map((row) => cols.map((col) => escape(row[col])).join(','))].join('\n')
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  link.download = `${(report.title || 'reporte').replace(/[^\w-]+/g, '_')}.csv`
  link.click()
  URL.revokeObjectURL(link.href)
}

function recommendations(report: any): RecommendationOption[] {
  if (!report?.rows?.length) return []
  return [
    { key: 'share', label: 'Compartir reporte', body: 'Simulado: prueba el flujo de compartir. La demo no publica enlaces ni envía correos.', cta: 'Compartir', action: <ShareDialog label={report.title || 'Reporte del agente'} /> },
    { key: 'export', label: 'Exportar CSV', body: 'Descarga los datos de este resultado como CSV.', cta: 'Exportar' },
    { key: 'table', label: 'Ver tabla completa', body: 'Muestra los datos de este resultado en una tabla debajo de la gráfica.', cta: 'Ver tabla' },
  ]
}

// Periodo y fuentes de las consultas que sustentan la respuesta.
function AnswerContext({ reports, sources }: { reports: any[]; sources: Source[] }) {
  const context = answerContext(reports, sources)
  return (
    <p className="text-muted-foreground text-xs">
      Periodo consultado: {context.periods.length ? context.periods.map(dateRange).join('; ') : 'sin filtro de fechas'}
      {context.sources.length > 0 && ` · Fuentes: ${context.sources.map((s) => `${s.name} (datos al ${when(s.dataThrough)}${s.demo ? ', demo' : ''})`).join(', ')}`}
    </p>
  )
}

export default function AgentView({ query }: { query: Query }) {
  const user = useUser()
  const sources = useSources()
  const [messages, setMessages] = useState<Message[]>([])
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const conversationId = useRef('')
  conversationId.current ||= crypto.randomUUID()
  const empty = messages.length === 0

  // ?pregunta= deja la pregunta escrita; enviarla gasta modelo, así que decide la persona.
  useEffect(() => { if (query.pregunta) setPrompt(query.pregunta) }, [query.pregunta])

  useEffect(() => {
    if (!empty) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, empty])

  const patchAgent = (id: string, change: (state: AgentState) => AgentState) =>
    setMessages((previous) => previous.map((message) => (message.id === id && message.role === 'agent' ? { ...message, state: change(message.state) } : message)))

  async function stream(body: Record<string, unknown>, id: string) {
    let state = initialAgentState()
    const apply = (event: any) => { state = applyEvent(state, event); const snapshot = state; patchAgent(id, () => snapshot) }
    try {
      const response = await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...body, conversationId: conversationId.current }) })
      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => ({}))
        apply({ type: 'error', message: data.error || `No se pudo conectar con el agente (código ${response.status}).` })
        apply({ type: 'done' })
        return
      }
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''
      while (true) {
        const { value, done } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() || ''
        for (const line of lines) {
          const event = parseStreamLine(line)
          if (event) apply(event)
        }
      }
      if (!isFinished(state)) {
        apply({ type: 'error', message: 'La conexión se cortó antes de terminar la respuesta.' })
        apply({ type: 'done' })
      }
    } catch (error) {
      apply({ type: 'error', message: (error as Error).message || 'Error de red.' })
      apply({ type: 'done' })
    } finally {
      setBusy(false)
    }
  }

  async function send(text: string) {
    if (!text.trim() || busy) return
    setBusy(true)
    if (query.pregunta) setQuery({ pregunta: undefined })
    const agentId = crypto.randomUUID()
    const period = { periodo: query.periodo, since: query.since, until: query.until, red: query.red }
    setMessages((previous) => [
      ...previous,
      { id: crypto.randomUUID(), role: 'user', text },
      { id: agentId, role: 'agent', question: text, period, state: initialAgentState(), showTable: false },
    ])
    await stream({ prompt: text, period }, agentId)
  }

  async function decide(message: Extract<Message, { role: 'agent' }>, decision: 'approve' | 'reject', feedback?: string) {
    if (busy) return
    setBusy(true)
    const { plan, planId } = message.state
    patchAgent(message.id, (state) => ({ ...initialAgentState(), plan, steps: [], raw: state.raw }))
    await stream({ prompt: message.question, period: message.period, planId, decision, feedback }, message.id)
  }

  async function retry(message: Extract<Message, { role: 'agent' }>) {
    if (busy) return
    setBusy(true)
    patchAgent(message.id, () => initialAgentState())
    await stream({ prompt: message.question, period: message.period }, message.id)
  }

  function accept(message: Extract<Message, { role: 'agent' }>, key: string) {
    if (key === 'export' && message.state.report) downloadCsv(message.state.report)
    if (key === 'table') setMessages((previous) => previous.map((item) => (item.id === message.id && item.role === 'agent' ? { ...item, showTable: true } : item)))
  }

  const composer = (
    <AIChatInput
      value={prompt}
      onChange={setPrompt}
      onSubmit={(text) => { setPrompt(''); send(text) }}
      isLoading={busy}
      placeholder="Pregúntale a tus datos…"
      hint="Enter para enviar · Shift + Enter para nueva línea"
      showAttachment={false}
      showVoice={false}
    />
  )

  if (empty) {
    return (
      <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center gap-6 py-10 text-center">
        <AgentOrb />
        <h2 className="text-xl font-semibold text-foreground">¿Qué quieres saber de tus cuentas?</h2>
        <div className="w-full text-left">{composer}</div>
        <div className="flex flex-wrap justify-center gap-2">
          {quickPrompts.map((quick) => (
            <Button key={quick} variant="outline" size="sm" className="h-auto rounded-full py-1.5 whitespace-normal" onClick={() => send(quick)} disabled={busy}>
              {quick}
            </Button>
          ))}
        </div>
      </section>
    )
  }

  return (
    <section className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4">
      <div className="flex flex-1 flex-col gap-5 pt-2">
        {messages.map((message) => {
          if (message.role === 'user') {
            return (
              <div key={message.id} className="flex justify-end">
                <p className="max-w-[85%] rounded-2xl bg-primary px-4 py-2.5 text-sm whitespace-pre-wrap text-primary-foreground">{message.text}</p>
              </div>
            )
          }
          const { state } = message
          const recs = state.done && !state.error ? recommendations(state.report) : []
          return (
            <div key={message.id} className="flex flex-col items-start gap-3">
              <ThinkingState state={state} />
              {state.plan && <p className="text-sm text-muted-foreground">{plainText(state.plan)}</p>}
              {state.remembered.map((fact: string) => (
                <p key={fact} className="bg-brand-soft rounded-lg px-3 py-2 text-sm">Guardado en <a href="#/ajustes/memorias" className="text-primary font-medium underline-offset-4 hover:underline">Memorias</a>: {fact}</p>
              ))}
              {state.awaitingApproval && (
                <ApprovalCard
                  busy={busy}
                  onApprove={() => decide(message, 'approve')}
                  onReject={(feedback) => decide(message, 'reject', feedback)}
                />
              )}
              {(state.reports.length > 0 || state.summary) && (
                <AgentReport reports={state.reports} summary={state.summary} insight={state.insight} showTable={message.showTable} />
              )}
              {state.done && !state.error && state.reports.length > 0 && <AnswerContext reports={state.reports} sources={sources} />}
              {state.error && (
                <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                  <span>{state.error}</span>
                  <Button variant="outline" size="sm" onClick={() => retry(message)} disabled={busy}>Reintentar</Button>
                  {user?.role === 'viewer'
                    ? <span>Si se repite, pide a un administrador que revise el agente.</span>
                    : <a href="#/ajustes/agente/modelo" className="font-medium underline underline-offset-4">Configurar agente</a>}
                </div>
              )}
              {recs.length > 0 && <RecommendationCard options={recs} onAccept={(key) => accept(message, key)} />}
            </div>
          )
        })}
        <div ref={endRef} />
      </div>
      <div className="bg-app-bg sticky bottom-14 z-10 pt-2 pb-2 md:bottom-0">{composer}</div>
    </section>
  )
}
