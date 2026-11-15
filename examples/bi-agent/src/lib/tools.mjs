import { getMetricDefinitions, queryDatabase, searchBiCatalog } from './database.mjs'
import { chooseChart } from './report.mjs'

function compactSql(value) {
  return String(value).toLowerCase().replace(/\s+/g, '')
}

export function createBiTools(onReport) {
  return [
  {
    name: 'search_bi_catalog',
    description: 'Find the documented tables, columns, relationships, business metrics, and verified queries relevant to a BI question. Use this before writing SQL.',
    inputSchema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'The business question or key terms to search for.' } },
      required: ['query'],
      additionalProperties: false,
    },
    idempotent: true,
    execute(input) {
      return JSON.stringify(searchBiCatalog(input.query))
    },
  },
  {
    name: 'run_bi_query',
    description: 'Run one read-only SQLite SELECT query and return rows plus a BI chart definition. Never use this tool for writes.',
    inputSchema: {
      type: 'object',
      properties: {
        sql: { type: 'string', description: 'One SQLite SELECT or WITH query without a trailing semicolon.' },
        title: { type: 'string', description: 'Short report title.' },
        chart: { type: 'string', enum: ['table', 'kpi', 'bar', 'line', 'area', 'pie', 'stacked-bar', 'horizontal-bar', 'dual-axis-line', 'scatter', 'funnel', 'heatmap', 'treemap'] },
        xKey: { type: 'string' },
        yKeys: { type: 'array', items: { type: 'string' } },
        metrics: { type: 'array', items: { type: 'string' }, description: 'Official BI metric names used by the query.' },
      },
      required: ['sql', 'title', 'chart'],
      additionalProperties: false,
    },
    idempotent: true,
    execute(input) {
      const result = queryDatabase(input.sql)
      const selected = chooseChart(result.rows, input.chart, input.xKey, input.yKeys)
      const metricDefinitions = getMetricDefinitions(input.metrics)
      if ((input.metrics?.length || 0) !== metricDefinitions.length) throw new Error('Every requested metric must exist in the BI catalog.')
      for (const metric of metricDefinitions) {
        if (!compactSql(input.sql).includes(compactSql(metric.expression_sql))) throw new Error(`Use the official expression for metric "${metric.name}" from the BI catalog.`)
      }
      const sources = [...input.sql.matchAll(/\b(?:from|join)\s+["`]?([a-zA-Z_][\w]*)["`]?/gi)].map((match) => match[1]).filter((name, index, names) => names.indexOf(name) === index)
      const report = {
        title: input.title,
        chart: selected.chart,
        columns: result.columns,
        rows: result.rows,
        xKey: selected.xKey,
        yKeys: selected.yKeys,
        sql: input.sql,
        sources,
        metrics: metricDefinitions.map(({ name }) => name),
        metricDefinitions,
        rowCount: result.rowCount,
        truncated: result.truncated,
        warnings: [
          ...(result.rows.length === 0 ? ['The query returned no rows.'] : []),
          ...(result.truncated ? [`Showing a preview of ${result.previewRows.length} of ${result.rowCount} rows. Aggregate the query for a complete chart.`] : []),
        ],
      }
      if (result.truncated) report.chart = 'table'
      onReport?.(report)
      return JSON.stringify({ report })
    },
  },
  ]
}

export const biTools = createBiTools()
