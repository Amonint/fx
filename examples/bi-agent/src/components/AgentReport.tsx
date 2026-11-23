import { useMemo } from 'react'
import { FileText } from 'lucide-react'
import { parseConclusion, plainText } from '../lib/parseConclusion.mjs'
import BiChart from './BiChart'
import RecordsTable from './RecordsTable'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { ResearchReport, type ResearchReportSection } from '@/components/ui/research-report'

const tile = 'bg-muted/60 rounded-[12px] p-3'

function FullInsight({ insight, title, sources }: { insight: string; title: string; sources: string[] }) {
  const parsed = useMemo(() => parseConclusion(insight), [insight])
  const sections: ResearchReportSection[] = parsed.sections.map((section, index) => {
    const labeled = section.items.length > 0 && section.items.every((item) => item.label)
    return {
      id: `sec-${index}`,
      title: section.title || 'Detalle',
      content: (
        <div className="space-y-3 whitespace-normal">
          {section.text && <p>{section.text}</p>}
          {labeled ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {section.items.map((item) => (
                <div key={item.label} className={tile}>
                  <span className="text-foreground block text-sm font-medium">{item.label}</span>
                  <span className="block text-xs leading-5">{item.text}</span>
                </div>
              ))}
            </div>
          ) : (
            section.items.length > 0 && <ul className="list-disc space-y-1 pl-4">{section.items.map((item, i) => <li key={i}>{item.text}</li>)}</ul>
          )}
        </div>
      ),
    }
  })
  return (
    <ResearchReport
      className="w-full"
      viewportClassName="max-h-[65vh]"
      title={title}
      summaryTitle="Resumen ejecutivo"
      sourcesTitle="Fuentes de datos"
      summary={parsed.summary || 'Sin resumen disponible para esta consulta.'}
      sections={sections}
      sources={sources.map((name) => ({ id: name, label: `Tabla ${name}` }))}
    />
  )
}

export default function AgentReport({ reports, summary, insight, showTable }: { reports: any[]; summary: string; insight: string; showTable: boolean }) {
  const title = reports[0]?.title || 'Resultado del análisis'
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
            <FullInsight insight={insight} title={title} sources={sources} />
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
