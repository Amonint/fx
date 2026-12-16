import { useMemo } from 'react'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { pickDashboardColor, contrastingForeground } from '@/lib/dashboardColors'
import { number } from '@/lib/format.mjs'

function formatValue(value: unknown) {
  return typeof value === 'number' ? number(value, Number.isInteger(value) ? 0 : 2) : String(value ?? '')
}

function isCategory(value: unknown): boolean {
  return typeof value === 'string' && String(value).length < 50
}

function TagBadge({ text, index }: { text: string; index: number }) {
  const color = pickDashboardColor(index)
  const foreground = contrastingForeground(color)
  return (
    <Badge
      style={{
        backgroundColor: color,
        color: foreground,
        fontSize: '11px',
        padding: '2px 8px',
      }}
    >
      {text}
    </Badge>
  )
}

export default function RecordsTable({
  columns,
  rows,
  title,
  rowKey,
  selectedKey,
  onSelectRow,
}: {
  columns: string[]
  rows: Record<string, unknown>[]
  title?: string
  rowKey?: string
  selectedKey?: unknown
  onSelectRow?: (row: Record<string, unknown>) => void
}) {
  const categoricalColumns = useMemo(() => {
    if (!rows.length) return new Set<string>()
    const cats = new Set<string>()
    for (const col of columns) {
      const sampleValues = rows.slice(0, 5).map((r) => r[col])
      if (sampleValues.every(isCategory)) cats.add(col)
    }
    return cats
  }, [columns, rows])

  return (
    <div className="w-full space-y-3">
      {title && <h3 className="text-sm font-medium text-foreground">{title}</h3>}
      <div className="overflow-x-auto rounded-md border border-border">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/50">
              {columns.map((col) => (
                <TableHead key={col} className="font-semibold text-foreground">
                  {col}
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, rowIdx) => (
              <TableRow
                key={rowIdx}
                className={`hover:bg-muted/50 ${onSelectRow ? 'cursor-pointer' : ''} ${rowKey && row[rowKey] === selectedKey ? 'bg-accent' : ''}`}
                onClick={() => onSelectRow?.(row)}
                tabIndex={onSelectRow ? 0 : undefined}
                onKeyDown={onSelectRow && ((e) => {
                  if (e.key !== 'Enter' && e.key !== ' ') return
                  e.preventDefault()
                  onSelectRow(row)
                })}
              >
                {columns.map((col) => (
                  <TableCell key={`${rowIdx}-${col}`}>
                    {categoricalColumns.has(col) ? (
                      <TagBadge text={formatValue(row[col])} index={rowIdx} />
                    ) : (
                      <span className="text-sm text-foreground">{formatValue(row[col])}</span>
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {rows.length > 20 && <p className="text-xs text-muted-foreground">Mostrando {rows.length} registros</p>}
    </div>
  )
}
