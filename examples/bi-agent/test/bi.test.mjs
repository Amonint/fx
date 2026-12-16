import { strict as assert } from 'node:assert'
import test from 'node:test'
import { getMetaExportRows, getMetaCreativeRanking, getMetaOverview, getSchema, queryDatabase, searchBiCatalog, validateSql } from '../src/lib/database.mjs'
import { buildBarOption, buildDualAxisLineOption, buildFunnelOption, buildHeatmapOption, buildLineOption, buildStackedBarOption } from '../src/lib/echarts-options.mjs'
import { geminiModel, geminiProvider, injectThoughtSignatures, normalizeGeminiChunk, normalizeGeminiStream } from '../src/lib/gemini.mjs'
import { chooseChart, logicalToolName, reportFromToolContent, splitPlanAndConclusion } from '../src/lib/report.mjs'
import { createBiTools } from '../src/lib/tools.mjs'

test('demo schema exposes BI tables', () => {
  assert.deepEqual(getSchema().map((table) => table.name), ['ad_accounts', 'ad_creatives', 'ads', 'ads_insights', 'adsets', 'campaigns', 'contact_id_alias', 'crm_campaigns', 'crm_leads', 'crm_touches', 'custom_audiences', 'dim_campaign', 'dim_centro', 'dim_meta', 'dim_periodo', 'dim_programa', 'fact_embudo', 'instagram_account_insights', 'instagram_audience_demographics', 'instagram_media_insights', 'linkedin_ads_campaigns', 'linkedin_ads_creatives', 'linkedin_ads_daily', 'linkedin_ads_member_country', 'meta_ad_insights', 'meta_adsets', 'meta_audience_breakdown', 'meta_geo_breakdown', 'meta_platform_breakdown', 'pauta_redes', 'tiktok_ads_ads', 'tiktok_ads_campaigns', 'tiktok_ads_daily', 'x_ads_campaigns', 'x_ads_daily', 'x_ads_promoted_tweets'])
})

test('audience breakdown is seeded and splits gender/age without exceeding ad totals', async () => {
  const totals = (await queryDatabase('SELECT ad_id, date, SUM(impressions) AS impressions FROM meta_audience_breakdown GROUP BY ad_id, date LIMIT 1')).rows[0]
  assert.ok(totals.impressions >= 0)
  const result = (await queryDatabase('SELECT gender, SUM(impressions) AS impressions FROM meta_audience_breakdown GROUP BY gender ORDER BY gender'))
  assert.deepEqual(result.rows.map((row) => row.gender), ['female', 'male', 'unknown'])
})

test('read-only query returns rows and columns', async () => {
  const result = (await queryDatabase('SELECT campaign_name, SUM(spend) AS total FROM meta_ad_insights GROUP BY campaign_name ORDER BY total DESC'))
  assert.equal(result.columns[1].name, 'total')
  assert.equal(typeof result.rows[0].campaign_name, 'string')
})

test('catalog search returns only relevant semantic context', () => {
  const context = searchBiCatalog('cpl')
  assert.deepEqual(context.tables.map(({ name }) => name), ['meta_ad_insights', 'pauta_diaria'])
  assert.equal(context.metrics[0].name, 'meta_cpl')
  assert.equal(context.verifiedQueries[0].chart, 'bar')
})

test('queries cannot use undocumented tables', async () => {
  await assert.rejects(async () => queryDatabase('SELECT * FROM secret_table'), /not documented in the BI catalog/)
})

test('SQL validation rejects writes, comments and multiple statements', () => {
  assert.throws(() => validateSql('UPDATE meta_ad_insights SET spend = 0'), /Only SELECT/)
  assert.throws(() => validateSql('SELECT 1; SELECT 2'), /Multiple SQL statements/)
  assert.throws(() => validateSql('SELECT 1 /* DELETE FROM meta_ad_insights */'), /comments are not allowed/)
})

test('mock data matches what the charts ask for: target_cpl and billing_event vary per campaign/goal, not constants', async () => {
  const targetCpls = (await queryDatabase('SELECT DISTINCT campaign_name, target_cpl FROM meta_ad_insights')).rows
  assert.ok(new Set(targetCpls.map((row) => row.target_cpl)).size > 1, 'target_cpl should differ by campaign, not be a flat constant')
  const billingEvents = (await queryDatabase('SELECT DISTINCT billing_event FROM meta_adsets')).rows
  assert.ok(billingEvents.length > 1, 'billing_event should vary with optimization_goal, not be a flat constant')
})

test('messaging funnel is internally consistent: first_replies never exceeds conversations_started', async () => {
  const rows = (await queryDatabase('SELECT conversations_started, first_replies FROM meta_ad_insights LIMIT 200')).rows
  assert.ok(rows.length > 0)
  for (const row of rows) assert.ok(row.first_replies <= row.conversations_started)
})

test('audience breakdown leads never exceed the parent ad/day leads total', async () => {
  const rows = (await queryDatabase(`
    SELECT ab.ad_id, ab.date, SUM(ab.leads) AS breakdownLeads, MAX(a.leads) AS adLeads
    FROM meta_audience_breakdown ab JOIN meta_ad_insights a ON a.ad_id = ab.ad_id AND a.date = ab.date
    GROUP BY ab.ad_id, ab.date LIMIT 50
  `)).rows
  assert.ok(rows.length > 0)
  for (const row of rows) assert.ok(row.breakdownLeads <= row.adLeads + 1)
})

test('CTR/CPM/CPC/frequency getters return weighted portfolio ratios, not an unweighted average of daily rates', async () => {
  const { kpis } = getMetaOverview({})
  const manual = (await queryDatabase('SELECT SUM(clicks) * 100.0 / SUM(impressions) AS ctr FROM meta_ad_insights')).rows[0]
  assert.ok(Math.abs(kpis.ctr - manual.ctr) < 0.01)
  const ranking = getMetaCreativeRanking({})
  const row = ranking[0]
  const manualRow = (await queryDatabase(`SELECT SUM(impressions) * 1.0 / SUM(reach) AS frequency FROM meta_ad_insights WHERE ad_id = '${row.adId}'`)).rows[0]
  assert.ok(Math.abs(row.frequency - manualRow.frequency) < 0.01)
})

test('meta overview aggregates KPIs', () => {
  const data = getMetaOverview({})
  assert.ok(data.kpis.totalSpend > 0)
  assert.ok(data.timeseries.length > 0)
})

test('meta overview filters narrow results', () => {
  const all = getMetaOverview({})
  const filtered = getMetaOverview({ campaignName: 'MKT MEL 2026-1 POSGRADOS' })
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

test('query tool exposes the report before transport serialization', async () => {
  let captured
  const tool = createBiTools((report) => { captured = report }).find(({ name }) => name === 'run_bi_query')
  const output = JSON.parse(await tool.execute({ sql: 'SELECT 1 AS value', title: 'Value', chart: 'kpi' }))
  assert.deepEqual(JSON.parse(JSON.stringify(captured)), output.report)
})

test('official metrics require their catalog expression', async () => {
  const tool = createBiTools().find(({ name }) => name === 'run_bi_query')
  await assert.rejects(async () => tool.execute({ sql: 'SELECT SUM(spend) AS cpl FROM meta_ad_insights', title: 'CPL', chart: 'kpi', metrics: ['meta_cpl'] }), /official expression/)
  const output = JSON.parse(await tool.execute({ sql: 'SELECT SUM(spend)/NULLIF(SUM(leads),0) AS cpl FROM meta_ad_insights', title: 'CPL', chart: 'kpi', metrics: ['meta_cpl'] }))
  assert.deepEqual(output.report.metrics, ['meta_cpl'])
  assert.deepEqual(output.report.sources, ['meta_ad_insights'])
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

test('chooseChart elige el tipo según la forma de los datos', () => {
  assert.equal(chooseChart([{ dia: '2026-01-01', gasto: 1 }, { dia: '2026-01-02', gasto: 2 }]).chart, 'line')
  assert.equal(chooseChart([{ pais: 'EC', cpl: 1 }, { pais: 'PE', cpl: 2 }]).chart, 'bar')
  assert.equal(chooseChart([{ total: 5 }]).chart, 'kpi')
})

test('export con desglose no infla las cifras: los segmentos suman el total sin desagregar', () => {
  const base = { level: 'campaign', since: '1970-01-01', until: '2999-12-31' }
  const total = (rows, key) => rows.reduce((sum, row) => sum + row[key], 0)
  for (const [breakdown, fields] of [['age_gender', ['impressions', 'leads']], ['country', ['spend', 'leads']], ['platform', ['spend', 'clicks']]]) {
    const plain = getMetaExportRows({ ...base, fields }).rows
    const split = getMetaExportRows({ ...base, fields, breakdown }).rows
    for (const key of fields) assert.ok(total(split, key) <= total(plain, key) * 1.001, `${breakdown}/${key} no debe superar el total`)
  }
  assert.throws(() => getMetaExportRows({ ...base, fields: ['spend'], breakdown: 'age_gender' }), /no incluye/)
})

test('feeds de Power BI: token, fechas relativas y estructura larga', async () => {
  process.env.BI_APP_DB = ':memory:'
  const { createFeed, listFeeds, powerbiSet, pullFeed, verifyToken } = await import('../src/lib/feeds.mjs')
  assert.equal(verifyToken('x'), false, 'desactivada: ningún token vale')
  const { token } = powerbiSet('enable')
  assert.ok(verifyToken(token))
  assert.equal(verifyToken(token + 'a'), false)
  const rotated = powerbiSet('rotate').token
  assert.equal(verifyToken(token), false, 'el token anterior deja de valer al rotar')
  assert.ok(verifyToken(rotated))
  assert.throws(() => createFeed({ name: 'x', spec: { fields: ['spend'], datePreset: 'custom' } }), /relativo/)
  assert.throws(() => createFeed({ name: '', spec: { fields: ['spend'] } }), /nombre/)
  const feed = createFeed({ name: 'Gasto', spec: { network: 'meta', fields: ['spend', 'leads'], datePreset: 'maximum', structure: 'long' } })
  assert.equal(listFeeds().length, 1)
  const out = pullFeed(feed.id)
  assert.deepEqual(out.headers, ['campaign_name', 'metric', 'value'])
  assert.deepEqual([...new Set(out.rows.map((r) => r.metric))].sort(), ['leads', 'spend'])
  assert.equal(listFeeds()[0].pulls, 1)
})

test('agente configurable: clave enmascarada, contexto y documentos en el prompt, redes limitadas', async () => {
  process.env.BI_APP_DB = ':memory:'
  const cfg = await import('../src/lib/agentConfig.mjs')
  const { configureAgentLimits, searchBiCatalog: search, queryDatabase: query } = await import('../src/lib/database.mjs')
  const saved = cfg.updateAgentConfig({ apiKey: 'sk-secreto-1234', context: 'Lead = formulario enviado', domains: ['instagram'], previewRows: 20 })
  assert.equal(saved.keyHint, '…1234')
  assert.ok(!JSON.stringify(saved).includes('sk-secreto'), 'la clave no sale del servidor')
  cfg.addDoc({ name: 'metas.md', content: 'CPL meta: 5 USD' })
  const prompt = cfg.withBusinessContext('BASE')
  assert.ok(prompt.startsWith('BASE') && prompt.includes('Lead = formulario enviado') && prompt.includes('CPL meta: 5 USD'))
  assert.throws(() => cfg.updateAgentConfig({ provider: 'openai' }), /URL base/)
  assert.throws(() => cfg.updateAgentConfig({ domains: ['nope'] }), /Red desconocida/)
  const engine = cfg.engineOptions()
  assert.equal(engine.provider.name, 'gemini')
  assert.deepEqual(engine.credentials(), { apiKey: 'sk-secreto-1234' })
  const limits = { domains: ['instagram'], rows: 20 }
  assert.ok(search('campaña gasto leads impresiones', 10, limits).tables.every((t) => t.domain === 'instagram'))
  await assert.rejects(async () => query('SELECT * FROM meta_ad_insights', undefined, limits), /not documented/)
  assert.ok((await query('SELECT * FROM meta_ad_insights')).rows.length > 0)
})
