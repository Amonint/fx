import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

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

  if (rejecting) {
    return (
      <Card className="w-full max-w-md">
        <CardContent className="space-y-3 pt-6">
          <p className="text-sm font-medium text-foreground">¿Por qué rechazar este plan?</p>
          <textarea
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            rows={2}
            placeholder="Cuéntale al agente cómo mejorar…"
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => { setRejecting(false); setFeedback(''); }} disabled={busy}>
              Cancelar
            </Button>
            <Button variant="default" size="sm" onClick={() => { onReject(feedback); setRejecting(false); setFeedback(''); }} disabled={busy || !feedback.trim()}>
              Enviar rechazo
            </Button>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader>
        <CardTitle className="text-base">Aprobar plan</CardTitle>
      </CardHeader>
      <CardContent className="flex gap-2">
        <Button variant="default" size="sm" onClick={onApprove} disabled={busy}>
          Aprobar y ejecutar
        </Button>
        <Button variant="outline" size="sm" onClick={() => setRejecting(true)} disabled={busy}>
          Rechazar
        </Button>
      </CardContent>
    </Card>
  )
}
