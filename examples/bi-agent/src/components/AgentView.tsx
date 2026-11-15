import { useRef, useState } from 'react'
import { splitPlanAndConclusion } from '../lib/report.mjs'
import BiChart from './BiChart'
import ApprovalCard from './ApprovalCard'
import ThinkingState from './ThinkingState'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

const quickPrompts = [
  '¿Qué artes publicitarios tienen hoy un CPL mayor al promedio y deben pausarse?',
  'Compara la inversión y leads entre Meta Ads y TikTok Ads por zona.',
  'Muestra el histórico de impresiones de enero a agosto repartido por género en Meta Ads.',
]

type Message = {
  id: string
  role: 'user' | 'agent'
  plan: string
  conclusion: string
  report: any
  done: boolean
  error?: string
  question?: string
  awaitingApproval?: boolean
  rejecting?: boolean
}

export default function AgentView({ accountChannel }: { accountChannel?: string }) {
  const [messages, setMessages] = useState<Message[]>([])
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const rawText = useRef('')

  async function stream(body: Record<string, unknown>, id: string) {
    rawText.current = ''
    const update = (patch: Partial<Message>) => {
      setMessages((previous) => previous.map((message) => (message.id === id ? { ...message, ...patch } : message)))
    }
    try {
      const response = await fetch('/api/report', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
      if (!response.ok || !response.body) {
        const data = await response.json().catch(() => ({}))
        update({ error: data.error || 'Request failed.', done: true, awaitingApproval: false })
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
          if (!line.trim()) continue
          const event = JSON.parse(line)
          if (event.type === 'text_delta') {
            rawText.current += event.delta
            const { plan, conclusion } = splitPlanAndConclusion(rawText.current)
            update({ plan, conclusion })
          } else if (event.type === 'report') {
            update({ report: event.report })
          } else if (event.type === 'error') {
            update({ error: event.message })
          } else if (event.type === 'awaiting_approval') {
            update({ awaitingApproval: true })
          } else if (event.type === 'done') {
            update({ done: true, awaitingApproval: false })
          }
        }
      }
    } catch (error) {
      update({ error: (error as Error).message, done: true, awaitingApproval: false })
    } finally {
      setBusy(false)
    }
  }

  async function send(text: string) {
    if (!text.trim() || busy) return
    setBusy(true)
    const agentId = crypto.randomUUID()
    const scopedPrompt = accountChannel ? `Cuenta activa: ${accountChannel}. ${text}` : text
    setMessages((previous) => [
      ...previous,
      { id: crypto.randomUUID(), role: 'user', plan: '', conclusion: text, report: null, done: true },
      { id: agentId, role: 'agent', plan: '', conclusion: '', report: null, done: false, question: scopedPrompt },
    ])
    await stream({ prompt: scopedPrompt }, agentId)
  }

  async function decide(id: string, question: string, plan: string, decision: 'approve' | 'reject', feedback?: string) {
    if (busy) return
    setBusy(true)
    setMessages((previous) => previous.map((message) => (message.id === id ? { ...message, awaitingApproval: false, rejecting: false } : message)))
    await stream({ prompt: question, plan, decision, feedback }, id)
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {quickPrompts.map((quick) => (
          <Button key={quick} variant="outline" size="sm" className="h-auto whitespace-normal rounded-full py-1.5" onClick={() => send(quick)} disabled={busy}>
            {quick}
          </Button>
        ))}
      </div>
      <div className="flex flex-col gap-3">
        {messages.map((message) => (
          <div key={message.id} className={`flex ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            {message.role === 'user' ? (
              <Card className="max-w-2xl bg-primary text-primary-foreground"><CardContent>{message.conclusion}</CardContent></Card>
            ) : (
              <Card className="max-w-2xl border-l-4 border-l-[var(--chart-4)]">
                <CardContent className="space-y-3">
                  {message.plan && <p className="text-sm italic text-muted-foreground">🧠 {message.plan}</p>}
                  {message.conclusion && <p className="whitespace-pre-wrap text-sm">{message.conclusion}</p>}
                  {!message.plan && !message.conclusion && !message.error && <ThinkingState working phase={message.question ? 'plan' : 'execute'} />}
                  {message.awaitingApproval && (
                    <ApprovalCard
                      onApprove={() => decide(message.id, message.question!, message.plan, 'approve')}
                      onReject={(feedback) => decide(message.id, message.question!, message.plan, 'reject', feedback)}
                      busy={busy}
                    />
                  )}
                  {message.report && <BiChart report={message.report} />}
                  {message.error && <p className="text-sm text-destructive">{message.error}</p>}
                </CardContent>
              </Card>
            )}
          </div>
        ))}
      </div>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault()
          send(prompt)
          setPrompt('')
        }}
      >
        <textarea
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          rows={2}
          placeholder="Pregúntale a tus datos…"
          required
          className="flex-1 resize-y rounded-lg border border-input bg-transparent p-2.5 text-sm"
        />
        <Button type="submit" disabled={busy}>Enviar</Button>
      </form>
    </section>
  )
}
