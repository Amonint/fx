// Ficha del lead: seudónimo y recorrido. No hay nombre, correo ni teléfono (LOPDP): solo lo que el CRM sabe del avance.
import Drawer from './ui/drawer'
import { dateRange, shortDate } from '@/lib/format.mjs'
import type { LeadDetail } from '@/lib/desglose'
import { useJson } from '@/lib/useApi'
import { networkNames } from '@/lib/useHashRoute'

const METHOD: Record<string, string> = { ad_id: 'por ID de anuncio', campaign_id: 'por ID de campaña', utm_id: 'por utm_id', nombre: 'por nombre (débil)', sin_atribucion: 'sin atribución' }

export default function LeadPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const { data: l, error } = useJson<LeadDetail>(`/api/lead?id=${encodeURIComponent(id)}`)
  return (
    <Drawer title={`Lead ${l?.code ?? id}`} subtitle="Seudónimo: sin nombre, correo ni teléfono" onClose={onClose}>
      {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
      {!l && !error && <p className="text-muted-foreground text-sm">Cargando…</p>}
      {l && <>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          {[['Ingreso', shortDate(l.date)], ['Etapa', l.stage], ['Días en la etapa', String(l.daysInStage)], ['Primer contacto', l.firstContactDays == null ? 'sin contacto' : `${l.firstContactDays} d`],
            ['Asesor', l.advisor ?? 'sin asignar'], ['Formulario', l.form ?? '—'], ...(l.lossReason ? [['Motivo de pérdida', l.lossReason]] : []),
            ['Programa', l.program ?? '—'], ['Nivel', l.level ?? '—'], ['Centro', l.center ?? '—'], ['Ciudad', l.city ?? '—']]
            .map(([k, v]) => <div key={k}><dt className="text-muted-foreground text-xs">{k}</dt><dd className="font-medium">{v}</dd></div>)}
        </dl>
        <div>
          <h3 className="mb-1 text-sm font-medium">Origen</h3>
          <ol className="border-border space-y-1 border-l pl-3 text-sm">
            <li><span className="text-muted-foreground text-xs">Red</span> {l.origin.network ? networkNames[l.origin.network] : 'sin red'}{l.origin.account ? ` · ${l.origin.account}` : ''}</li>
            <li><span className="text-muted-foreground text-xs">Campaña</span> {l.origin.campaign}</li>
            {l.origin.adset && <li><span className="text-muted-foreground text-xs">Conjunto</span> {l.origin.adset}</li>}
            {l.origin.ad && <li><span className="text-muted-foreground text-xs">Anuncio</span> {l.origin.ad}</li>}
          </ol>
          <p className="text-muted-foreground mt-1 text-xs">Atribución oficial: último contacto pagado, {METHOD[l.method] ?? l.method}.{l.origin.firstPaidCampaign && l.origin.firstPaidCampaign !== l.origin.campaign ? ` Primer contacto pagado: ${l.origin.firstPaidCampaign}.` : ''}</p>
        </div>
        <div>
          <h3 className="mb-1 text-sm font-medium">Historial de etapas</h3>
          <ol className="space-y-1 text-sm">{l.timeline.map((t) => <li key={t.stage} className="flex justify-between gap-2"><span>{t.stage}</span><span className="text-muted-foreground tabular-nums">{shortDate(t.date)}</span></li>)}</ol>
        </div>
        <div>
          <h3 className="mb-1 text-sm font-medium">Toques de HubSpot</h3>
          {l.touches.length ? <ol className="space-y-1 text-sm">{l.touches.map((t) => (
            <li key={t.name + t.date} className="flex justify-between gap-2"><span>{t.name}<span className="text-muted-foreground text-xs"> · {t.replied ? 'respondió' : t.opened ? 'abrió' : t.delivered ? 'entregado' : 'no entregado'}</span></span><span className="text-muted-foreground tabular-nums">{shortDate(t.date)}</span></li>
          ))}</ol> : <p className="text-muted-foreground text-xs">Sin toques registrados en HubSpot (el WhatsApp o asesor fuera de HubSpot no se ve).</p>}
        </div>
        {!l.mature && <p className="text-muted-foreground text-xs">Ingresó hace menos de 45 días: todavía puede avanzar de etapa.</p>}
      </>}
    </Drawer>
  )
}
