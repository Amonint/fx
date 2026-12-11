import { useEffect, useState } from 'react'
import { Check, Copy, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import BrandLogo from './BrandLogo'
import PowerBiUnifiedPanel from './PowerBiUnifiedPanel'
import { navigate } from '@/lib/useHashRoute'
import { count, when } from '@/lib/format.mjs'
import { cn } from '@/lib/utils'

type Status = { enabled: boolean; tokenHint: string | null; tokenCreatedAt: string | null }
type Feed = { id: string; name: string; spec: { network?: string; fields?: string[]; columns?: string[]; datePreset?: string; level?: string; structure?: string }; lastPulledAt: string | null; pulls: number; lastRows: number | null }
type Preview = { headers: string[]; rows: Record<string, unknown>[]; total: number }

const TOKEN_KEY = 'pbi_token'
const presetNames: Record<string, string> = { today: 'hoy', last_7d: 'últimos 7 días', last_30d: 'último mes', last_90d: 'últimos 3 meses', last_6m: 'últimos 6 meses', maximum: 'todo el histórico' }
const networkNames: Record<string, string> = { meta: 'Meta Ads', instagram: 'Instagram', tiktok: 'TikTok Ads', linkedin: 'LinkedIn Ads', x: 'X Ads' }

function CopyButton({ text, label }: { text: string; label: string }) {
  const [done, setDone] = useState(false)
  return (
    <Button variant="outline" size="sm" onClick={() => { navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500) }}>
      {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{done ? 'Copiado' : label}
    </Button>
  )
}

function FeedCard({ feed, token, onDelete }: { feed: Feed; token: string | null; onDelete: () => void }) {
  const [preview, setPreview] = useState<Preview | null>(null)
  const [error, setError] = useState<string | null>(null)
  const url = `${window.location.origin}/api/feeds/${feed.id}?token=${token ?? 'TU_TOKEN'}`
  const detail = [networkNames[feed.spec.network ?? 'meta'], feed.spec.fields?.length ? `${feed.spec.fields.length} campos` : `${feed.spec.columns?.length ?? 0} columnas`, feed.spec.structure === 'long' ? 'tabla larga' : 'tabla plana', feed.spec.datePreset && presetNames[feed.spec.datePreset]].filter(Boolean).join(' · ')

  async function togglePreview() {
    if (preview) return setPreview(null)
    const res = await fetch(`/api/feeds/${feed.id}/preview`)
    const data = await res.json()
    res.ok ? (setPreview(data), setError(null)) : setError(data.error ?? 'No se pudo cargar la vista previa.')
  }

  return (
    <li className="space-y-3 py-4">
      <div className="flex flex-wrap items-start gap-3">
        <BrandLogo brand={(feed.spec.network ?? 'meta') as 'meta'} className="mt-0.5 size-5" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">{feed.name}{feed.id.startsWith('demo-') && <span className="bg-amber-soft ml-2 rounded-full px-2 py-0.5 text-[10px] font-medium">Demostración</span>}</p>
          <p className="text-muted-foreground text-xs">{detail}</p>
          <p className="text-muted-foreground text-xs">{feed.lastPulledAt ? `Última consulta ${when(feed.lastPulledAt)} · ${count(feed.pulls)} consultas` : 'Aún no lo ha consultado Power BI'}{feed.lastRows != null && ` · ${count(feed.lastRows)} filas`}</p>
        </div>
        <Button variant="ghost" size="sm" onClick={togglePreview}>{preview ? 'Ocultar' : 'Vista previa'}</Button>
        <Button variant="ghost" size="sm" aria-label={`Borrar ${feed.name}`} onClick={onDelete}><Trash2 className="size-4" /></Button>
      </div>
      <div className="flex items-center gap-2">
        <code className="bg-subtle min-w-0 flex-1 truncate rounded-md px-2.5 py-1.5 text-xs">{url}</code>
        <CopyButton text={url} label="Copiar URL" />
      </div>
      {!token && <p className="text-muted-foreground text-xs">Reemplaza TU_TOKEN por el token de la integración (se muestra al activarla o regenerarla).</p>}
      {error && <p className="text-destructive text-xs">{error}</p>}
      {preview && (
        <div className="overflow-auto rounded-lg border">
          <table className="w-full text-xs"><thead className="bg-subtle"><tr>{preview.headers.map((h) => <th key={h} className="px-2 py-1.5 text-left font-medium">{h}</th>)}</tr></thead>
            <tbody>{preview.rows.map((r, i) => <tr key={i} className="border-t">{preview.headers.map((h) => <td key={h} className="px-2 py-1.5">{String(r[h] ?? '')}</td>)}</tr>)}</tbody></table>
          <p className="text-muted-foreground border-t px-2 py-1.5 text-xs">Mostrando {preview.rows.length} de {count(preview.total)} filas.</p>
        </div>
      )}
    </li>
  )
}

export default function IntegrationsView() {
  const [status, setStatus] = useState<Status | null>(null)
  const [feeds, setFeeds] = useState<Feed[] | null>(null)
  const [token, setToken] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = () => fetch('/api/feeds').then((r) => r.json()).then((d) => setFeeds(d.feeds))
  useEffect(() => {
    setToken(sessionStorage.getItem(TOKEN_KEY))
    fetch('/api/integrations/powerbi').then((r) => r.json()).then(setStatus)
    load()
  }, [])

  async function act(action: 'enable' | 'rotate' | 'disable') {
    if (action === 'rotate' && !confirm('El token anterior dejará de funcionar y tendrás que actualizarlo en Power BI. ¿Continuar?')) return
    const res = await fetch('/api/integrations/powerbi', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action }) })
    const data = await res.json()
    if (!res.ok) return setError(data.error ?? 'No se pudo actualizar la integración.')
    setError(null)
    setStatus(data)
    if (data.token) { sessionStorage.setItem(TOKEN_KEY, data.token); setToken(data.token) }
    else { sessionStorage.removeItem(TOKEN_KEY); setToken(null) }
  }

  async function remove(feed: Feed) {
    if (!confirm(`¿Borrar el feed "${feed.name}"? Power BI dejará de poder consultarlo.`)) return
    await fetch(`/api/feeds/${feed.id}`, { method: 'DELETE' })
    load()
  }

  return (
    <section className="w-full space-y-6 pb-10">
      <div>
        <h1 className="text-foreground text-2xl font-semibold tracking-tight">Integraciones</h1>
        <p className="text-muted-foreground mt-1 text-sm">Conecta tus datos con otras herramientas para no descargar archivos a mano.</p>
      </div>

      <Card><CardContent className="space-y-4">
        <div className="flex items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-[#F2C811] text-sm font-bold text-black">PBI</span>
          <div className="flex-1">
            <h2 className="font-semibold">Power BI</h2>
            <p className="text-muted-foreground text-sm">Power BI consulta tus feeds por URL y se actualiza solo con la programación de actualización del conjunto de datos.</p>
          </div>
          {status && <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', status.enabled ? 'bg-brand-soft text-primary' : 'bg-subtle text-muted-foreground')}>{status.enabled ? 'Activa' : 'Desactivada'}</span>}
        </div>

        {status && !status.enabled && <Button onClick={() => act('enable')}>Activar integración</Button>}
        {status?.enabled && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-muted-foreground">Token:</span>
              <code className="bg-subtle rounded-md px-2 py-1">{token ?? `${status.tokenHint ?? '…'} (oculto)`}</code>
              {token && <CopyButton text={token} label="Copiar token" />}
              <Button variant="outline" size="sm" onClick={() => act('rotate')}>Regenerar</Button>
              <Button variant="ghost" size="sm" onClick={() => act('disable')}>Desactivar</Button>
            </div>
            {!token && <p className="text-muted-foreground text-xs">Por seguridad el token completo solo se muestra al generarlo. Si lo perdiste, regenéralo.</p>}
          </div>
        )}
        {error && <p className="text-destructive text-sm">{error}</p>}

        <details className="text-sm">
          <summary className="text-primary cursor-pointer font-medium">Cómo conectarlo en Power BI</summary>
          <ol className="text-muted-foreground mt-2 list-decimal space-y-1 pl-5">
            <li>Activa la integración y copia el token.</li>
            <li>Configura el feed unificado abajo (todas las redes y CRM), guarda y copia su URL. Los feeds por red siguen disponibles en Feeds de datos.</li>
            <li>En Power BI Desktop: Obtener datos, Web, pega la URL y acepta. Con formato JSON, convierte la lista a tabla.</li>
            <li>Si pide credenciales, elige "Anónimo": el token va en la URL.</li>
            <li>Carga o transforma la tabla. Para actualización programada en Power BI Service, esta app debe ser alcanzable por internet.</li>
          </ol>
        </details>
      </CardContent></Card>

      <PowerBiUnifiedPanel token={status?.enabled ? token : null} />

      <Card><CardContent className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Feeds de datos</h2>
          <Button size="sm" onClick={() => navigate('/datos/exportar')}><Plus className="size-4" />Nuevo feed</Button>
        </div>
        {!feeds ? <p className="text-muted-foreground text-sm">Cargando…</p> : !feeds.length ? (
          <p className="text-muted-foreground py-4 text-sm">Aún no hay feeds. Crea uno desde Exportar datos eligiendo la red, los campos y la estructura.</p>
        ) : <ul className="divide-border divide-y">{feeds.map((f) => <FeedCard key={f.id} feed={f} token={status?.enabled ? token : null} onDelete={() => remove(f)} />)}</ul>}
      </CardContent></Card>
    </section>
  )
}
