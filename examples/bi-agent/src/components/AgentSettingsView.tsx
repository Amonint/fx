import { useEffect, useState } from 'react'
import { Trash2, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { SectionNav } from './ui/panel'
import { count } from '@/lib/format.mjs'
import { cn } from '@/lib/utils'

type Doc = { id: string; name: string; size: number }
type Config = {
  provider: 'gemini' | 'openai'; model: string; baseUrl: string; hasKey: boolean; keyHint: string | null; keySource: 'panel' | 'env' | null
  context: string; domains: string[]; previewRows: number; knowledge: Doc[]; allDomains: { value: string; label: string }[]
}

const tabs = [['modelo', 'Modelo'], ['contexto', 'Contexto'], ['conocimiento', 'Base de conocimiento'], ['datos', 'Datos']] as const
const input = 'border-input w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-sm'
const template = `Somos [empresa], un [tipo de negocio] en [país].\n\nGlosario:\n- Lead: [definición, ej. persona que envió el formulario]\n- CPL: [cómo se calcula y cuál es la meta]\n\nReglas:\n- Responde siempre en español, con montos en US$.\n- Prioriza [campañas / métricas] al comparar resultados.\n- Si la pregunta es ambigua, asume el último mes.`

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <div className="space-y-1"><label className="text-sm font-medium">{label}</label>{children}{hint && <p className="text-muted-foreground text-xs">{hint}</p>}</div>
}

export default function AgentSettingsView({ tab }: { tab?: string }) {
  const current = tabs.find(([k]) => k === tab)?.[0] ?? 'modelo'
  const [cfg, setCfg] = useState<Config | null>(null)
  const [draft, setDraft] = useState<Partial<Config> & { apiKey?: string }>({})
  const [msg, setMsg] = useState<{ text: string; error: boolean } | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => { fetch('/api/agent-config').then((r) => r.json()).then(setCfg) }, [])
  useEffect(() => setMsg(null), [current])
  if (!cfg) return <p className="text-muted-foreground text-sm">Cargando…</p>
  const v = { ...cfg, ...draft }
  const set = (patch: Partial<Config> & { apiKey?: string }) => setDraft((d) => ({ ...d, ...patch }))

  async function save(fields: string[]) {
    setBusy(true)
    const body = Object.fromEntries(fields.filter((f) => f in draft).map((f) => [f, (draft as Record<string, unknown>)[f]]))
    const res = await fetch('/api/agent-config', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
    const data = await res.json()
    setBusy(false)
    if (!res.ok) return setMsg({ text: data.error ?? 'No se pudo guardar.', error: true })
    setCfg((c) => ({ ...c!, ...data })); setDraft({}); setMsg({ text: 'Guardado. Se aplica desde la siguiente pregunta al agente.', error: false })
  }

  async function test() {
    setBusy(true)
    const data = await (await fetch('/api/agent-config/test', { method: 'POST' })).json()
    setBusy(false); setMsg({ text: data.message, error: !data.ok })
  }

  async function upload(files: FileList | null) {
    for (const file of Array.from(files ?? [])) {
      if (!/\.(txt|md|csv|json)$/i.test(file.name)) { setMsg({ text: `"${file.name}": usa archivos de texto (.txt, .md, .csv, .json).`, error: true }); continue }
      const res = await fetch('/api/agent-config/knowledge', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: file.name, content: await file.text() }) })
      const data = await res.json()
      if (!res.ok) { setMsg({ text: data.error ?? 'No se pudo subir.', error: true }); continue }
      setCfg((c) => ({ ...c!, knowledge: data.docs })); setMsg(null)
    }
  }

  async function removeDoc(id: string) {
    const data = await (await fetch(`/api/agent-config/knowledge?id=${id}`, { method: 'DELETE' })).json()
    setCfg((c) => ({ ...c!, knowledge: data.docs }))
  }

  const footer = (fields: string[], extra?: React.ReactNode) => (
    <div className="flex flex-wrap items-center gap-3 pt-2">
      <Button onClick={() => save(fields)} disabled={busy || !fields.some((f) => f in draft)}>Guardar cambios</Button>
      {extra}
      {msg && <span className={cn('text-sm', msg.error ? 'text-destructive' : 'text-muted-foreground')}>{msg.text}</span>}
    </div>
  )

  return (
    <section className="w-full space-y-6 pb-10">
      <div>
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">Configurar agente</h1>
        <p className="text-muted-foreground mt-1 text-sm">Adapta el agente a tu negocio: qué modelo usa, qué debe saber y qué datos puede consultar.</p>
      </div>
      <SectionNav label="Secciones del agente" items={tabs.map(([k, label]) => ({ href: `#/configuracion/agente/${k}`, label, active: current === k }))} />

      <Card><CardContent className="max-w-2xl space-y-4">
        {current === 'modelo' && (<>
          <Field label="Proveedor">
            <select aria-label="Proveedor" className={input} value={v.provider} onChange={(e) => set({ provider: e.target.value as Config['provider'], model: e.target.value === 'gemini' ? 'gemini-3.5-flash-lite' : '' })}>
              <option value="gemini">Google Gemini</option><option value="openai">Compatible con OpenAI (OpenAI, Azure, OpenRouter, Ollama…)</option>
            </select>
          </Field>
          {v.provider === 'openai' && <Field label="URL base" hint="Ej. https://api.openai.com/v1"><input aria-label="URL base" className={input} value={v.baseUrl} onChange={(e) => set({ baseUrl: e.target.value })} /></Field>}
          <Field label="Modelo" hint="Debe soportar llamadas a herramientas (tool calling)."><input aria-label="Modelo" className={input} value={v.model} onChange={(e) => set({ model: e.target.value })} /></Field>
          <Field label="Clave de API" hint={cfg.hasKey ? `Clave guardada ${cfg.keyHint}${cfg.keySource === 'env' ? ' (de la variable de entorno)' : ''}. Escribe una nueva solo para cambiarla. Si cambias de proveedor o de URL base, tendrás que escribirla de nuevo.` : 'Aún no hay clave. Se guarda en el servidor y no vuelve al navegador.'}>
            <input aria-label="Clave de API" className={input} type="password" autoComplete="off" placeholder={cfg.hasKey ? '••••••••' : ''} value={draft.apiKey ?? ''} onChange={(e) => set({ apiKey: e.target.value })} />
          </Field>
          {footer(['provider', 'model', 'baseUrl', 'apiKey'], <Button variant="outline" onClick={test} disabled={busy || Object.keys(draft).length > 0} title={Object.keys(draft).length ? 'Guarda primero los cambios' : undefined}>Probar conexión</Button>)}
        </>)}

        {current === 'contexto' && (<>
          <Field label="Contexto del negocio" hint={`${count(v.context.length)} / 8.000 caracteres. El agente lo lee en cada pregunta: negocio, glosario de KPIs, metas, tono e idioma.`}>
            <textarea aria-label="Contexto" className={cn(input, 'min-h-72 font-mono')} value={v.context} onChange={(e) => set({ context: e.target.value })} placeholder={template} />
          </Field>
          {footer(['context'], <><Button variant="ghost" onClick={() => set({ context: template })}>Usar plantilla</Button><Button variant="ghost" onClick={() => set({ context: '' })}>Vaciar</Button></>)}
        </>)}

        {current === 'conocimiento' && (<>
          <p className="text-muted-foreground text-sm">Sube documentos de texto con definiciones de KPIs, metas, reglas de negocio o diccionarios de campañas. El agente los usa como referencia al responder.</p>
          <label className="border-input hover:bg-subtle flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-6 text-sm focus-within:ring-ring focus-within:ring-2">
            <Upload className="size-4" />Subir archivos (.txt, .md, .csv, .json; hasta 40.000 caracteres c/u)
            <input type="file" multiple accept=".txt,.md,.csv,.json" className="sr-only" onChange={(e) => { upload(e.target.files); e.target.value = '' }} />
          </label>
          {msg && <p className={cn('text-sm', msg.error ? 'text-destructive' : 'text-muted-foreground')}>{msg.text}</p>}
          <ul className="divide-border divide-y">
            {cfg.knowledge.map((d) => <li key={d.id} className="flex items-center gap-3 py-2 text-sm"><span className="flex-1 truncate font-medium">{d.name}</span><span className="text-muted-foreground text-xs">{count(d.size)} caracteres</span><button aria-label={`Borrar ${d.name}`} onClick={() => removeDoc(d.id)}><Trash2 className="text-muted-foreground size-4" /></button></li>)}
            {!cfg.knowledge.length && <li className="text-muted-foreground py-2 text-sm">Aún no hay documentos.</li>}
          </ul>
        </>)}

        {current === 'datos' && (<>
          <Field label="Redes que puede consultar" hint="Sin ninguna marcada, el agente puede consultar todas.">
            <div className="grid grid-cols-2 gap-2">
              {cfg.allDomains.map((d) => (
                <label key={d.value} className="border-input flex items-center gap-2 rounded-lg border px-3 py-2 text-sm">
                  <input type="checkbox" checked={v.domains.includes(d.value)} onChange={(e) => set({ domains: e.target.checked ? [...v.domains, d.value] : v.domains.filter((x) => x !== d.value) })} />{d.label}
                </label>
              ))}
            </div>
          </Field>
          <Field label="Filas máximas por consulta" hint="Entre 10 y 499. Más filas gastan más tokens."><input aria-label="Filas máximas por consulta" className={input} type="number" min={10} max={499} value={v.previewRows} onChange={(e) => set({ previewRows: Number(e.target.value) })} /></Field>
          {footer(['domains', 'previewRows'])}
        </>)}
      </CardContent></Card>
    </section>
  )
}
