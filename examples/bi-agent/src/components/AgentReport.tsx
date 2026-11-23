import { useMemo } from 'react'
import { parseConclusion } from '../lib/parseConclusion.mjs'
import BiChart from './BiChart'
import RecordsTable from './RecordsTable'
import { ResearchReport, type ResearchReportSection } from '@/components/ui/research-report'

const tile = 'bg-muted/60 rounded-[12px] p-3'

export default function AgentReport({ report, conclusion, done, showTable }: { report: any; conclusion: string; done: boolean; showTable: boolean }) {
  const parsed = useMemo(() => parseConclusion(conclusion), [conclusion])

  const sections: ResearchReportSection[] = []
  if (report) {
    sections.push({ id: 'grafica', title: 'Visualización', content: <div className="whitespace-normal"><BiChart report={report} /></div> })
  }
  parsed.sections.forEach((section, index) => {
    const labeled = section.items.length > 0 && section.items.every((item) => item.label)
    sections.push({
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
    })
  })
  if (showTable && report && report.chart !== 'table') {
    sections.push({
      id: 'tabla',
      title: 'Tabla de datos',
      content: <div className="whitespace-normal"><RecordsTable columns={report.columns.map((column: { name: string }) => column.name)} rows={report.rows} title={report.title} /></div>,
    })
  }

  const sources = ((report?.sources as string[] | undefined) ?? []).map((name) => ({ id: name, label: `Tabla ${name}` }))

  return (
    <ResearchReport
      className="w-full"
      viewportClassName="max-h-[75vh]"
      title={report?.title || 'Resultado del análisis'}
      badge={<span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700">{done ? 'Actualizado ahora' : 'Redactando…'}</span>}
      summaryTitle="Resumen ejecutivo"
      sourcesTitle="Fuentes de datos"
      summary={parsed.summary || (done ? 'Sin resumen disponible para esta consulta.' : 'Redactando el resumen…')}
      sections={sections}
      sources={sources}
    />
  )
}
