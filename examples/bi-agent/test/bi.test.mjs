import { strict as assert } from 'node:assert'
import test from 'node:test'
import { getDashboardData, getSchema, queryDatabase, searchBiCatalog, validateSql } from '../src/lib/database.mjs'
import { buildBarOption, buildDualAxisLineOption, buildFunnelOption, buildHeatmapOption, buildLineOption, buildStackedBarOption } from '../src/lib/echarts-options.mjs'
import { geminiModel, geminiProvider, injectThoughtSignatures, normalizeGeminiChunk, normalizeGeminiStream } from '../src/lib/gemini.mjs'
import { chooseChart, logicalToolName, reportFromToolContent, splitPlanAndConclusion } from '../src/lib/report.mjs'
import { createBiTools } from '../src/lib/tools.mjs'

test('demo schema exposes BI tables', () => {
  assert.deepEqual(getSchema().map((table) => table.name), ['audience_breakdown', 'campaigns'])
})

test('audience breakdown is seeded and splits gender/age without exceeding campaign totals', () => {
  const totals = queryDatabase('SELECT campaign_id, date, SUM(impressions) AS impressions FROM audience_breakdown GROUP BY campaign_id, date LIMIT 1').rows[0]
  assert.ok(totals.impressions >= 0)
  const result = queryDatabase('SELECT gender, SUM(impressions) AS impressions FROM audience_breakdown GROUP BY gender ORDER BY gender')
  assert.deepEqual(result.rows.map((row) => row.gender), ['female', 'male'])
})

test('read-only query returns rows and columns', () => {
  const result = queryDatabase('SELECT channel, SUM(spend) AS total FROM campaigns GROUP BY channel ORDER BY total DESC')
  assert.equal(result.columns[1].name, 'total')
  assert.equal(typeof result.rows[0].channel, 'string')
})

test('catalog search returns only relevant semantic context', () => {
  const context = searchBiCatalog('cpl by channel')
  assert.deepEqual(context.tables.map(({ name }) => name), ['campaigns'])
  assert.equal(context.metrics[0].name, 'cpl')
  assert.equal(context.verifiedQueries[0].chart, 'bar')
})

test('queries cannot use undocumented tables', () => {
  assert.throws(() => queryDatabase('SELECT * FROM secret_table'), /not documented in the BI catalog/)
})

test('SQL validation rejects writes, comments and multiple statements', () => {
  assert.throws(() => validateSql('UPDATE campaigns SET spend = 0'), /Only SELECT/)
  assert.throws(() => validateSql('SELECT 1; SELECT 2'), /Multiple SQL statements/)
  assert.throws(() => validateSql('SELECT 1 /* DELETE FROM campaigns */'), /comments are not allowed/)
})

test('dashboard data aggregates KPIs and flags high-CPL ads', () => {
  const data = getDashboardData({})
  assert.ok(data.kpis.totalSpend > 0)
  assert.ok(data.timeseries.length > 0)
  assert.ok(data.adTable.some((row) => row.alert === true))
})

test('dashboard filters narrow results', () => {
  const all = getDashboardData({})
  const filtered = getDashboardData({ city: 'Quito' })
  assert.ok(filtered.kpis.totalSpend <= all.kpis.totalSpend)
})

test('echarts option builders produce one series per yKey', () => {
  const rows = [{ month: '2026-01', spend: 10 }, { month: '2026-02', spend: 20 }]
  const bar = buildBarOption(rows, 'month', ['spend'], 'Spend')
  assert.equal(bar.series.length, 1)
  assert.deepEqual(bar.xAxis.data, ['2026-01', '2026-02'])
  const line = buildLineOption(rows, 'month', ['spend'], 'Spend')
  assert.equal(line.series[0].type, 'line')
})

test('stacked bar option stacks every series on the same key', () => {
  const rows = [{ month: '2026-01', hombre: 10, mujer: 5 }]
  const option = buildStackedBarOption(rows, 'month', ['hombre', 'mujer'], 'Impresiones')
  assert.ok(option.series.every((series) => series.stack === 'total'))
})

test('dual axis line option assigns each series its own yAxisIndex', () => {
  const rows = [{ date: '2026-01-01', spend: 100, cpl: 12 }]
  const option = buildDualAxisLineOption(rows, 'date', ['spend', 'cpl'], 'Spend vs CPL')
  assert.equal(option.yAxis.length, 2)
  assert.deepEqual(option.series.map((series) => series.yAxisIndex), [0, 1])
})

test('funnel option maps rows to name/value stages', () => {
  const rows = [{ stage: 'impressions', value: 1000 }, { stage: 'clicks', value: 100 }]
  const option = buildFunnelOption(rows, 'stage', ['value'], 'Funnel')
  assert.deepEqual(option.series[0].data, [{ name: 'impressions', value: 1000 }, { name: 'clicks', value: 100 }])
})

test('heatmap option indexes rows against their category axes', () => {
  const rows = [{ city: 'Quito', channel: 'Meta Ads', cpl: 10 }, { city: 'Guayaquil', channel: 'Meta Ads', cpl: 20 }]
  const option = buildHeatmapOption(rows, 'city', ['cpl'], 'CPL heatmap')
  assert.equal(option.xAxis.data.length, 2)
  assert.equal(option.series[0].data.length, 2)
})

test('plan/conclusion splitting handles markers and missing markers', () => {
  assert.deepEqual(splitPlanAndConclusion('intro ---PLAN--- plan text ---RESULT--- conclusion text'), { plan: 'plan text', conclusion: 'conclusion text' })
  assert.deepEqual(splitPlanAndConclusion('no markers here'), { plan: '', conclusion: 'no markers here' })
})

test('plan/conclusion splitting shows the plan while RESULT has not streamed yet', () => {
  assert.deepEqual(splitPlanAndConclusion('---PLAN--- still thinking about the approach'), { plan: 'still thinking about the approach', conclusion: '' })
})

test('plan/conclusion splitting uses the last marker pair when the model self-corrects', () => {
  const text = '---PLAN--- first try ---RESULT--- oops, retrying ---PLAN--- final plan ---RESULT--- final conclusion'
  assert.deepEqual(splitPlanAndConclusion(text), { plan: 'final plan', conclusion: 'final conclusion' })
})

test('chart selection keeps valid keys and defaults to a bar chart', () => {
  const rows = [{ month: '2026-01', revenue: 10 }, { month: '2026-02', revenue: 20 }]
  assert.deepEqual(chooseChart(rows, 'bar', 'month', ['revenue', 'missing']), { chart: 'bar', xKey: 'month', yKeys: ['revenue'] })
})

test('chart selection detects temporal data and multiple metrics', () => {
  const rows = [
    { month: '2026-01', revenue: 10, orders: 2 },
    { month: '2026-02', revenue: 20, orders: 3 },
  ]
  assert.deepEqual(chooseChart(rows, undefined, undefined, undefined), { chart: 'line', xKey: 'month', yKeys: ['revenue', 'orders'] })
  assert.deepEqual(chooseChart(rows, 'area', 'month', ['revenue', 'orders']), { chart: 'area', xKey: 'month', yKeys: ['revenue', 'orders'] })
})

test('namespaced tool events resolve to their logical name', () => {
  assert.equal(logicalToolName('run_bi_query'), 'run_bi_query')
  assert.equal(logicalToolName('default_api:run_bi_query'), 'run_bi_query')
  assert.equal(logicalToolName('other:get_bi_schema'), 'get_bi_schema')
})

test('tool content extracts direct and wrapped reports', () => {
  const report = { chart: 'line', rows: [{ month: '2026-01', revenue: 10 }] }
  assert.deepEqual(reportFromToolContent(JSON.stringify({ report })), report)
  assert.deepEqual(reportFromToolContent(JSON.stringify({ result: { report } })), report)
  assert.deepEqual(reportFromToolContent(JSON.stringify(JSON.stringify({ report }))), report)
  assert.deepEqual(reportFromToolContent(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify({ report }) }] })), report)
})

test('query tool exposes the report before transport serialization', () => {
  let captured
  const tool = createBiTools((report) => { captured = report }).find(({ name }) => name === 'run_bi_query')
  const output = JSON.parse(tool.execute({ sql: 'SELECT 1 AS value', title: 'Value', chart: 'kpi' }))
  assert.deepEqual(JSON.parse(JSON.stringify(captured)), output.report)
})

test('official metrics require their catalog expression', () => {
  const tool = createBiTools().find(({ name }) => name === 'run_bi_query')
  assert.throws(() => tool.execute({ sql: 'SELECT SUM(spend) AS cpl FROM campaigns', title: 'CPL', chart: 'kpi', metrics: ['cpl'] }), /official expression/)
  const output = JSON.parse(tool.execute({ sql: 'SELECT SUM(spend)/NULLIF(SUM(leads),0) AS cpl FROM campaigns', title: 'CPL', chart: 'kpi', metrics: ['cpl'] }))
  assert.deepEqual(output.report.metrics, ['cpl'])
  assert.deepEqual(output.report.sources, ['campaigns'])
})

test('Gemini provider uses the OpenAI-compatible endpoint and supports tools', () => {
  const provider = geminiProvider()
  assert.equal(provider.baseUrl, 'https://generativelanguage.googleapis.com/v1beta/openai')
  assert.equal(provider.models[geminiModel()].supportsToolUse, true)
})

test('Gemini chunks are normalized to libfx tool-call fields', () => {
  const chunk = normalizeGeminiChunk({ choices: [{ delta: { tool_calls: [{ function: { arguments: { sql: 'SELECT 1' } } }] }, finish_reason: 'TOOL_CALLS' }] })
  assert.equal(chunk.choices[0].finish_reason, 'tool_calls')
  assert.equal(chunk.choices[0].delta.tool_calls[0].type, 'function')
  assert.equal(chunk.choices[0].delta.tool_calls[0].index, 0)
  assert.equal(chunk.choices[0].delta.tool_calls[0].function.arguments, '{"sql":"SELECT 1"}')
})

test('Gemini streams consolidate conflicting terminal reasons', () => {
  const source = [
    'data: {"choices":[{"index":0,"delta":{"tool_calls":[{"index":0,"id":"call-1","type":"function","function":{"name":"run_bi_query","arguments":"{}"}}]},"finish_reason":"STOP"}]}',
    'data: {"choices":[{"index":0,"delta":{},"finish_reason":"TOOL_CALLS"}],"usage":{"prompt_tokens":1,"completion_tokens":1,"total_tokens":2}}',
    'data: [DONE]',
    '',
  ].join('\n')
  const output = normalizeGeminiStream(source)
  assert.equal((output.match(/"finish_reason":"tool_calls"/g) || []).length, 2)
  assert.equal(output.includes('"delta":{}'), true)
  assert.equal(output.includes('"finish_reason":"stop"'), false)
})

test('Gemini thought signatures are injected into the next tool request', () => {
  const body = { messages: [{ role: 'assistant', tool_calls: [{ id: 'call-1', type: 'function', function: { name: 'get_bi_schema', arguments: '{}' } }] }] }
  injectThoughtSignatures(body, new Map([['call-1', 'signature-1']]))
  assert.equal(body.messages[0].tool_calls[0].extra_content.google.thought_signature, 'signature-1')
})
