import { useEffect, useState } from 'react'
import { Brain, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { withoutPeriod } from '@/lib/agentStream.mjs'
import { when } from '@/lib/format.mjs'

type Memory = { id: string; content: string; createdAt: string; updatedAt: string }
type Conversation = { id: string; title: string; updatedAt: string; turns: { question: string; answer: string }[] }

const Demo = () => <span className="bg-amber-soft ml-2 rounded-full px-2 py-0.5 text-[10px] font-medium">Demostración</span>

const inputClass = 'border-input focus-visible:border-ring focus-visible:ring-ring/50 w-full resize-y rounded-lg border bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-3'

export default function MemoryView() {
  const [memories, setMemories] = useState<Memory[] | null>(null)
  const [conversations, setConversations] = useState<Conversation[]>([])
  const [draft, setDraft] = useState('')
  const [editing, setEditing] = useState<{ id: string; content: string } | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function request(url: string, method = 'GET', body?: unknown) {
    try {
      const res = await fetch(url, { method, headers: body ? { 'content-type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined })
      const data = await res.json()
      if (!res.ok) { setError(data.error ?? 'No se pudo completar la acción.'); return null }
      setError(null)
      return data
    } catch {
      setError('No se pudo conectar con el servidor.')
      return null
    }
  }
  const load = () => request('/api/memories').then((d) => { if (d) { setMemories(d.memories); setConversations(d.conversations) } })
  useEffect(() => { load() }, [])

  async function add(event: React.FormEvent) {
    event.preventDefault()
    if (await request('/api/memories', 'POST', { content: draft })) { setDraft(''); load() }
  }
  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (editing && await request(`/api/memories/${editing.id}`, 'PUT', { content: editing.content })) { setEditing(null); load() }
  }
  async function remove(memory: Memory) {
    if (!confirm(`¿Borrar esta memoria?\n\n${memory.content}`)) return
    if (await request(`/api/memories/${memory.id}`, 'DELETE')) load()
  }

  async function removeConversation(conversation: Conversation) {
    if (!confirm(`¿Borrar la conversación «${withoutPeriod(conversation.title)}»?`)) return
    if (await request(`/api/memories/${conversation.id}?tipo=conversacion`, 'DELETE')) load()
  }

  return (
    <section className="mx-auto w-full max-w-3xl space-y-6 pb-10">
      <div>
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">Memorias</h1>
        <p className="text-muted-foreground mt-1 text-sm">Lo que el agente recuerda entre conversaciones. Se usa como dato: no cambia sus reglas ni da permisos. No guardes claves ni datos personales de leads.</p>
      </div>

      <Card><CardContent>
        <form onSubmit={add} className="space-y-2">
          <label htmlFor="memory-new" className="text-sm font-medium">Añadir una memoria</label>
          <textarea id="memory-new" rows={2} maxLength={500} value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Ej. La meta de CPL de la campaña de homologación es 6 USD." className={inputClass} />
          <div className="flex items-center justify-between gap-2">
            <p className="text-muted-foreground text-xs">También puedes decirle al agente «recuerda que…».</p>
            <Button type="submit" size="sm" disabled={!draft.trim()}><Plus className="size-4" />Guardar</Button>
          </div>
        </form>
      </CardContent></Card>

      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}

      {!memories ? (!error && <p className="text-muted-foreground text-sm">Cargando…</p>) : !memories.length ? (
        <div className="text-muted-foreground flex flex-col items-center gap-2 py-10 text-center text-sm"><Brain className="size-8" />El agente aún no recuerda nada.</div>
      ) : (
        <ul className="space-y-3">
          {memories.map((memory) => (
            <li key={memory.id}><Card><CardContent>
              {editing?.id === memory.id ? (
                <form onSubmit={save} className="space-y-2">
                  <textarea autoFocus aria-label="Editar memoria" rows={3} maxLength={500} value={editing.content} onChange={(e) => setEditing({ id: memory.id, content: e.target.value })} className={inputClass} />
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="ghost" size="sm" onClick={() => { setEditing(null); setError(null) }}>Cancelar</Button>
                    <Button type="submit" size="sm">Guardar cambios</Button>
                  </div>
                </form>
              ) : (
                <div className="flex items-start gap-3">
                  <span className="bg-brand-soft text-primary flex size-8 shrink-0 items-center justify-center rounded-lg"><Brain className="size-4" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm break-words">{memory.content}</p>
                    <p className="text-muted-foreground mt-0.5 text-xs">Actualizada el {when(memory.updatedAt)}{memory.id.startsWith('demo-') && memory.createdAt === memory.updatedAt && <Demo />}</p>
                  </div>
                  <Button variant="ghost" size="icon-sm" aria-label="Editar memoria" onClick={() => setEditing({ id: memory.id, content: memory.content })}><Pencil /></Button>
                  <Button variant="ghost" size="icon-sm" aria-label="Borrar memoria" onClick={() => remove(memory)}><Trash2 /></Button>
                </div>
              )}
            </CardContent></Card></li>
          ))}
        </ul>
      )}

      {!!conversations.length && (
        <div className="space-y-3">
          <h2 className="font-semibold">Conversaciones recientes</h2>
          {conversations.map((c) => (
            <Card key={c.id}><CardContent className="flex items-start gap-3">
              <details className="min-w-0 flex-1">
                <summary className="cursor-pointer text-sm font-medium">{withoutPeriod(c.title)}{c.id.startsWith('demo-') && <Demo />}</summary>
                <ol className="mt-3 space-y-3">
                  {c.turns.map((turn, i) => (
                    <li key={i} className="space-y-1.5">
                      <p className="bg-primary text-primary-foreground ml-auto w-fit max-w-[85%] rounded-2xl px-3 py-1.5 text-sm">{withoutPeriod(turn.question)}</p>
                      <p className="bg-subtle w-fit max-w-[95%] rounded-2xl px-3 py-1.5 text-sm">{turn.answer}</p>
                    </li>
                  ))}
                </ol>
              </details>
              <Button variant="ghost" size="icon-sm" aria-label={`Borrar conversación ${withoutPeriod(c.title)}`} onClick={() => removeConversation(c)}><Trash2 /></Button>
            </CardContent></Card>
          ))}
        </div>
      )}
    </section>
  )
}
