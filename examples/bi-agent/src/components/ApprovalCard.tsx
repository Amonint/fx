import { useState } from 'react'
import { Button } from '@/components/ui/button'

export default function ApprovalCard({
  onApprove,
  onReject,
  busy = false,
}: {
  onApprove: () => void
  onReject: (feedback: string) => void
  busy?: boolean
}) {
  const [rejecting, setRejecting] = useState(false)
  const [feedback, setFeedback] = useState('')

  const cancel = () => { setRejecting(false); setFeedback('') }
  const submit = () => { onReject(feedback.trim()); cancel() }

  return (
    <div className="agent-fade-up w-full max-w-sm overflow-hidden rounded-xl bg-card text-card-foreground ring-1 ring-foreground/10">
      <div className="px-4 pt-4 pb-3">
        <p className="text-[14px] font-medium text-foreground">{rejecting ? '¿Qué debería cambiar?' : '¿Ejecuto este plan?'}</p>
        {rejecting ? (
          <textarea
            autoFocus
            value={feedback}
            onChange={(event) => setFeedback(event.target.value)}
            rows={2}
            placeholder="Cuéntale al agente cómo mejorar…"
            aria-label="Comentario para el agente"
            className="mt-2 w-full resize-none rounded-md border border-input bg-background px-3 py-2 text-[13px] outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
        ) : (
          <p className="mt-1 text-[13px] text-muted-foreground">Revisa el plan de arriba. Solo consulto datos tras tu aprobación.</p>
        )}
      </div>
      <div className="flex items-center justify-end gap-1.5 border-t border-border bg-muted/40 px-3 py-2">
        {rejecting ? (
          <>
            <Button variant="ghost" size="sm" onClick={cancel} disabled={busy}>Cancelar</Button>
            <Button size="sm" onClick={submit} disabled={busy || !feedback.trim()}>Enviar rechazo</Button>
          </>
        ) : (
          <>
            <Button variant="ghost" size="sm" onClick={() => setRejecting(true)} disabled={busy}>Rechazar</Button>
            <Button size="sm" onClick={onApprove} disabled={busy}>Aprobar y ejecutar</Button>
          </>
        )}
      </div>
    </div>
  )
}
