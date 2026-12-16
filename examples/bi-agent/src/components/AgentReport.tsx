import { useMemo } from 'react'
import { FileText } from 'lucide-react'
import { parseConclusion, plainText } from '../lib/parseConclusion.mjs'
import BiChart from './BiChart'
import RecordsTable from './RecordsTable'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'

const tile = 'bg-muted/60 rounded-[12px] p-3'

function FullInsight({ insight, sources }: { insight: string; sources: string[] }) {
  const parsed = useMemo(() => parseConclusion(insight), [insight])
  return (
    <div className="text-muted-foreground max-h-[65vh] space-y-5 overflow-y-auto text-sm leading-6" tabIndex={0} aria-label="Resumen ejecutivo">
      <p className="whitespace-pre-line">{parsed.summary || 'Sin resumen disponible para esta consulta.'}</p>
      {parsed.sections.map((section, index) => (
        <section key={index} className="space-y-2">
          <h3 className="text-foreground text-base font-medium">{section.title || 'Detalle'}</h3>
          {section.text && <p>{section.text}</p>}
          {section.items.length > 0 && section.items.every((item) => item.label) ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {section.items.map((item) => (
                <div key={item.label} className="bg-muted/60 rounded-xl p-3">
                  <span className="text-foreground block text-sm font-medium">{item.label}</span>
                  <span className="block text-xs leading-5">{item.text}</span>
                </div>
              ))}
            </div>
          ) : section.items.length > 0 && <ul className="list-disc space-y-1 pl-4">{section.items.map((item, i) => <li key={i}>{item.text}</li>)}</ul>}
        </section>
      ))}
      {sources.length > 0 && <p className="text-xs">Fuentes de datos: {sources.map((name) => `tabla ${name}`).join(', ')}.</p>}
    </div>
  )
}

export default function AgentReport({ reports, summary, insight, showTable }: { reports: any[]; summary: string; insight: string; showTable: boolean }) {
  const sources = [...new Set(reports.flatMap((report) => (report.sources as string[] | undefined) ?? []))]
  const withRows = reports.filter((report) => report.rows?.length)
  const shown = withRows.length ? withRows : reports.slice(-1)
  const last = shown[shown.length - 1]

  return (
    <div className="flex w-full flex-col gap-4">
      {summary && <p className="text-[15px] leading-6 text-foreground">{plainText(summary)}</p>}
      {shown.map((report, index) => <BiChart key={index} report={report} />)}
      {showTable && last && last.chart !== 'table' && (
        <RecordsTable columns={last.columns.map((column: { name: string }) => column.name)} rows={last.rows} title={last.title} />
      )}
      {insight && (
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline" size="sm" className="w-fit"><FileText className="size-4" />Insight completo</Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-3xl">
            <DialogHeader>
              <DialogTitle>Insight completo</DialogTitle>
              <DialogDescription>Resumen ejecutivo de toda la fuente de datos consultada.</DialogDescription>
            </DialogHeader>
            <FullInsight insight={insight} sources={sources} />
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
