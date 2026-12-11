import { assertNoSpendFanout, getMetricDefinitions, openDatabase, queryDatabase, searchBiCatalog } from './database.mjs'
import { PERIOD_PRESETS, resolveDatePreset } from './export-catalog.mjs'
import { chooseChart } from './report.mjs'
import { periodFor } from './universidad.mjs'

function compactSql(value) {
  return String(value).toLowerCase().replace(/\s+/g, '')
}

// La pantalla recibe la vista previa completa; al proveedor del modelo solo va una muestra.
const MODEL_ROWS = 50
const MODEL_CELL = 200
function forModel(report) {
  const rows = report.rows.slice(0, MODEL_ROWS).map((row) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, typeof value === 'string' ? value.slice(0, MODEL_CELL) : value])))
  const cut = report.rows.length > rows.length ? [`Only the first ${rows.length} of ${report.rowCount} rows are shown to you. Aggregate the query; never total these rows yourself.`] : []
  return { ...report, rows, warnings: [...report.warnings, ...cut] }
}

// Una consulta de cohorte (solo `date <= :until`) no cubre el rango pedido: arranca en la apertura de la admisión,
// si filtra por periodo, o en el primer día con datos. Esa es la fecha que ven la pantalla y el modelo.
function openingOf(sql, until) {
  if (/\bdim_periodo\b/i.test(sql)) return periodFor(until).apertura
  const db = openDatabase()
  try {
    return db.prepare('SELECT MIN(date) AS since FROM pauta_diaria').get().since
  } finally {
    db.close()
  }
}

export function createBiTools(onReport, limits = {}) {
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
      return JSON.stringify(searchBiCatalog(input.query, 10, limits))
    },
  },
  {
    name: 'run_bi_query',
    description: 'Run one read-only SQLite SELECT query and return rows plus a BI chart definition. To combine spend with CRM leads or enrollments query pauta_crm alone: joins that repeat spend are rejected. Never use this tool for writes.',
    inputSchema: {
      type: 'object',
      properties: {
        sql: { type: 'string', description: 'One SQLite SELECT or WITH query without a trailing semicolon. Filter dates only with date BETWEEN :since AND :until (cohort questions may use only date <= :until).' },
        period: {
          type: 'object',
          description: 'Date range of the question. The server computes the dates and binds :since and :until. Use preset "custom" with since/until only for dates the user stated.',
          properties: { preset: { type: 'string', enum: PERIOD_PRESETS }, since: { type: 'string' }, until: { type: 'string' } },
          required: ['preset'],
          additionalProperties: false,
        },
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
    async execute(input) {
      if (/'now'|\bcurrent_(date|timestamp)\b/i.test(input.sql)) throw new Error('Do not compute dates in SQL: pass "period" and filter with :since and :until.')
      const usesPeriod = /:since\b|:until\b/.test(input.sql)
      // Si el modelo no pasa periodo, vale el de la barra (limits.period).
      const asked = input.period ?? (usesPeriod && limits.period ? { preset: 'custom', ...limits.period } : undefined)
      if (usesPeriod !== Boolean(asked)) throw new Error('Pass "period" together with date BETWEEN :since AND :until, or neither.')
      let period, params
      assertNoSpendFanout(input.sql)
      if (asked) {
        period = resolveDatePreset(asked.preset, asked)
        params = Object.fromEntries(Object.entries(period).filter(([key]) => new RegExp(`:${key}\\b`).test(input.sql)))
      }
      const result = await queryDatabase(input.sql, params, limits)
      if (period && !/:since\b/.test(input.sql)) period = { ...period, since: openingOf(input.sql, period.until) }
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
        period,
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
      return JSON.stringify({ report: forModel(report) })
    },
  },
  ]
}

export const biTools = createBiTools()
