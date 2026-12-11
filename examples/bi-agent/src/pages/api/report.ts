import { createFxEngine } from 'libfx'
import { engineOptions, getAgentConfig, withBusinessContext } from '../../lib/agentConfig.mjs'
import { currentAccess } from '../../lib/access.mjs'
import { createBiTools } from '../../lib/tools.mjs'
import { matchVerifiedQuery } from '../../lib/database.mjs'
import { CPL_WHY_TITLE } from '../../lib/semantic.mjs'
import { resolvePeriod } from '../../lib/period.mjs'
import { PERSONAL_REFUSAL, asksForPersonalData, logicalToolName, splitPlanAndConclusion } from '../../lib/report.mjs'
import { proposePlan, takePlan } from '../../lib/plans.mjs'
import { contextBlock, memoryTool, saveTurn } from '../../lib/memory.mjs'

const planInstructions = `You are a business intelligence reporting agent.
Given the user's business question, write ONLY a short one-paragraph plan, in Spanish, under the exact literal marker ---PLAN--- stating the filters/entities you will use, the chart type you intend to produce (one of: table, kpi, bar, line, area, pie, stacked-bar, horizontal-bar, dual-axis-line, scatter, funnel, heatmap, treemap), and the metric formula you will compute.
Choose the chart by the question: time series -> line or area; ranking or comparison across categories -> bar or horizontal-bar; share of a total with at most 6 categories -> pie; a single number -> kpi; use table only when the user asks for detail. Do not call any data tool. Do not write ---RESULT---. Stop immediately after the plan paragraph.
Exception: if the user states a fact or preference they want you to remember ("recuerda", "anota", "ten presente"), call remember_fact. If that is all they ask, confirm in one sentence without ---PLAN---.`

const executeInstructions = `You are a business intelligence reporting agent. The user already approved a plan (repeated below); your only job now is to execute it with real tool calls, never with prose that merely looks like a tool call or fabricated data.
You MUST call search_bi_catalog first using the user's business terms, then you MUST call run_bi_query to actually fetch the data through the real function-calling mechanism — writing ---RESULT--- without having called run_bi_query in this turn is forbidden. The run_bi_query metrics array is OPTIONAL and only applies to named official metrics with a required exact SQL expression (e.g. cpl, total_leads); leave it empty for ordinary aggregates over plain measure columns (e.g. SUM(impressions), SUM(spend), SUM(clicks)) — never refuse or fabricate a result just because a column is not an official metric. Never compute dates yourself: for any date range pass the run_bi_query "period" argument and filter with date BETWEEN :since AND :until ("últimos 7 días" is preset last_7d). For questions across ad networks use pauta_diaria. For anything that combines spend with CRM leads or enrollments (matrículas, costo por matrícula) use pauta_crm alone: never join it or pauta_diaria with crm_leads. Use crm_leads only for CRM questions without spend (zone, city, center, degree program). The official costs are costo por lead CRM, per qualified lead, per applicant and per enrollment, only over atribuible rows of pauta_crm; platform CPL is a different figure, never mix them. Attribution is the last paid touch before the person applied; unattributed people appear as "Sin atribución" and you must say how much is unattributed or untraceable when it affects the answer. Enrollments of recent cohorts are still maturing: for cost per enrollment, budget or cohort questions use preset maximum (the current admission period), give sample size and maturity, and prefer cost per qualified lead to decide where to put budget. For why CPL changed use the verified decomposition query with preset last_7d. You have no access to personal data (names, e-mails, phones, ID numbers): refuse such requests. Start from the verified queries of the catalog when one fits. Only read-only SELECT or WITH queries; prefer aggregated queries over raw unbounded detail.
If the user asks for several charts, breakdowns or comparisons, call run_bi_query once per chart, each with its own title and chart type; otherwise one call is enough.
After the last run_bi_query returns, write the exact literal marker ---RESULT--- followed by ONE short paragraph (at most 60 words) that answers the user's question directly with the key figure(s); no lists, no headings, no row counts.
Then write the exact literal marker ---INSIGHT--- followed by the full executive summary in markdown: a '### Resumen' paragraph, '### Cifras clave' as bullets with '**label:** value', '### Fuentes y filtros' (sources, filters, period), and '### Advertencias' only if there are warnings. Never mention how many rows were returned. Write everything in Spanish. Money is always written as US$ 1.234,56 (never "$" alone nor "USD"). Never invent rows, columns, joins, metrics, or figures — every number must come from the tool results.`

const encoder = new TextEncoder()

// Un usuario restringido solo consulta lo suyo: el agente debe decirlo en vez de presentar totales como globales.
const scopeNote = (access) => (access ? `\nThis user only has access to: ${access.scopes.map((s) => `${s.network} (${s.account === '*' ? 'all accounts' : s.account})`).join(', ') || 'nothing'}. Query results are already restricted to that; say so in the answer and never present them as company-wide totals.` : '')

// El periodo de la barra llega aparte de la pregunta; las fechas las calcula el servidor.
const periodNote = ({ since, until }) => `\nThe user's selected period is ${since} to ${until}. Unless the question states another one, pass period {"preset":"custom","since":"${since}","until":"${until}"} and mention the dates of the period returned by run_bi_query (cohort queries cover more than the selected range).`

// La consulta verificada que corresponde a la pregunta se entrega desde el plan: sin ella el modelo elige a ciegas.
const verifiedNote = (q) => (q ? `\nA verified query matches this question; you do not know any figure until run_bi_query returns it ("${q.title}", chart ${q.chart}). Plan and run exactly this SQL, unless the user asked for something it does not answer; if it filters with :since and :until over a weekly change, use period preset "last_7d":\n${q.sql}` : '')

const redNote = (red) => (red ? `\nThe user is filtering by the ad network "${red}". Unless the question asks for other networks, restrict spend queries to it (pauta_diaria: network = '${red}'; pauta_crm: networks LIKE '%${red}%') and say so.` : '')

function buildAgent(instructions, onReport, extraTools, limits) {
  return createFxEngine({
    ...engineOptions(),
    instructions: withBusinessContext(instructions + periodNote(limits.period) + redNote(limits.red) + verifiedNote(limits.verified) + scopeNote(limits.access)),
    tools: [...createBiTools(onReport, limits), ...extraTools],
  })
}

export async function POST({ request, locals }) {
  let body
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: 'El cuerpo de la solicitud no es JSON válido.' }, { status: 400 })
  }

  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : ''
  const planId = typeof body?.planId === 'string' ? body.planId : ''
  const decision = body?.decision === 'approve' || body?.decision === 'reject' ? body.decision : null
  const feedback = typeof body?.feedback === 'string' ? body.feedback.trim() : ''

  if (!prompt || prompt.length > 2000) return Response.json({ error: 'Escribe una pregunta de 1 a 2.000 caracteres.' }, { status: 400 })
  if (decision && !planId) return Response.json({ error: 'Falta el plan aprobado.' }, { status: 400 })
  let period, red
  try {
    const { since, until } = resolvePeriod(body?.period?.periodo, body?.period ?? {})
    period = { since, until }
    if (['meta', 'google', 'tiktok', 'linkedin', 'x'].includes(body?.period?.red)) red = body.period.red
  } catch (error) {
    return Response.json({ error: error.message }, { status: 400 })
  }
  if (asksForPersonalData(prompt)) {
    const events = [{ type: 'text_delta', delta: `---RESULT---\n${PERSONAL_REFUSAL}` }, { type: 'done' }]
    return new Response(events.map((e) => JSON.stringify(e) + '\n').join(''), { headers: { 'content-type': 'application/x-ndjson' } })
  }
  const config = getAgentConfig()
  if (!config.apiKey) return Response.json({ error: 'Configura la clave del modelo en Configurar agente antes de usar el agente.' }, { status: 503 })
  const userId = locals?.user?.id ?? null
  // El plan no viaja desde el navegador: se usa el que este servidor propuso para esta pregunta.
  const plan = decision ? takePlan(planId, { userId, prompt }) : ''
  if (decision && plan === null) return Response.json({ error: 'Ese plan ya no está disponible. Vuelve a hacer la pregunta.' }, { status: 409 })
  // Límites de ESTA petición; el acceso se captura aquí porque las herramientas pueden correr fuera de su contexto.
  const limits = { domains: config.domains, rows: config.previewRows, access: currentAccess(), period, red, verified: matchVerifiedQuery(prompt) }

  const stream = new ReadableStream({
    async start(controller) {
      const write = (event) => controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'))
      let reported = false
      let remembered = false
      let text = ''
      const queries = []
      const conversationId = typeof body?.conversationId === 'string' && /^[\w-]{1,64}$/.test(body.conversationId) ? body.conversationId : null
      let agent
      try {
        const instructions = decision === 'approve' ? executeInstructions : planInstructions
        const onReport = (report) => {
          // El texto retenido solo se entrega cuando ya hay una consulta que lo respalde.
          if (!reported && text) write({ type: 'text_delta', delta: text })
          reported = true
          queries.push({ title: report.title, sql: report.sql, period: report.period })
          write({ type: 'report', report })
        }
        agent = await buildAgent(instructions, onReport, [memoryTool(userId, (memory) => { remembered = true; write({ type: 'memory', content: memory.content }) })], limits)

        let computed = ''
        if (decision === 'approve' && limits.verified?.title === CPL_WHY_TITLE) {
          const { sql, title, chart } = limits.verified
          const query = createBiTools(onReport, limits).find((tool) => tool.name === 'run_bi_query')
          computed = `\nLa consulta verificada ya se ejecutó (últimos 7 días contra los 7 anteriores; "cambio" y "efecto_*" son puntos logarítmicos, aprox. %). La fila TOTAL es el global y las demás son campañas. Explica solo con estas cifras y señala la campaña principal; no vuelvas a consultar:\n${await query.execute({ sql, title, chart, period: { preset: 'last_7d' } })}`
        }

        const userMessage = !decision
          ? prompt
          : decision === 'approve'
            ? `Pregunta original: "${prompt}"\nPlan aprobado:\n${plan}\n\nEjecuta el plan ahora.`
            : `Pregunta original: "${prompt}"\nPlan rechazado:\n${plan}\nComentario del usuario${feedback ? `: "${feedback}"` : ' (sin comentarios)'}.\n\nPropón un nuevo ---PLAN--- que atienda el comentario.`

        const runTurn = async (message) => {
          const turn = agent.prompt(message, { signal: request.signal })
          try {
            for await (const event of turn) {
              if (event.type === 'text_delta') { text += event.delta; if (reported) write({ type: 'text_delta', delta: event.delta }) }
              else if (event.type === 'tool_start') write({ type: 'step_start', id: event.id, name: logicalToolName(event.name) })
              else if (event.type === 'tool_end') write({ type: 'step_end', id: event.id, name: logicalToolName(event.name), isError: Boolean(event.isError) })
            }
            await turn.result
          } catch (error) {
            if (!reported) throw error
            console.warn('[bi-agent] turn ended after report:', error?.message || error)
          }
        }
        await runTurn(contextBlock(userId, conversationId) + userMessage + computed)
        // El modelo a veces contesta cifras sin consultar nada: se descartan y se le pide una vez más.
        if (decision === 'approve' && !reported && !remembered) {
          text = ''
          await runTurn('No llamaste a run_bi_query, así que tu respuesta se descartó. Llama a run_bi_query ahora y responde solo con lo que devuelva.')
          if (!reported) {
            write({ type: 'error', message: 'El modelo respondió sin consultar los datos, así que descarté la respuesta. Intenta de nuevo.' })
            write({ type: 'done' })
            return controller.close()
          }
        }
        // Sin consulta no sale nada que parezca un resultado.
        if (!reported) {
          text = text.split('---RESULT---')[0]
          if (text) write({ type: 'text_delta', delta: text })
        }

        const answered = reported || (remembered && !text.includes('---PLAN---'))
        if (answered) saveTurn(userId, conversationId, { question: prompt, answer: splitPlanAndConclusion(text).conclusion.split('---INSIGHT---')[0].trim(), queries })
        write(answered ? { type: 'done' } : { type: 'awaiting_approval', planId: proposePlan({ userId, prompt, plan: splitPlanAndConclusion(text).plan || text.trim() }) })
      } catch (error) {
        console.error('[bi-agent] report failed:', error)
        write({ type: 'error', message: error?.status && error.status < 500 ? error.message : 'El agente no pudo responder. Intenta de nuevo.' })
        write({ type: 'done' })
      } finally {
        await agent?.close().catch(() => {})
      }
      controller.close()
    },
  })

  return new Response(stream, { headers: { 'content-type': 'application/x-ndjson' } })
}
