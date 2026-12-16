// Plantillas de informe y envíos programados. Persisten en la SQLite de la app (appStore).
// La zona horaria de los envíos es America/Guayaquil (UTC-5, sin horario de verano).
import { randomBytes } from 'node:crypto'
import { appStore, getSetting, setSetting } from './appStore.mjs'
import { addDays, ecuadorToday, TIME_ZONE } from './period.mjs'

export const REPORT_TZ = TIME_ZONE
const FLAG = 'demo_reports'
const FREQUENCIES = ['daily', 'weekly', 'monthly']
const STATUSES = ['Enviado', 'Fallido', 'Pausado']
const NETWORKS = ['meta', 'google', 'instagram', 'tiktok', 'linkedin', 'x', 'whatsapp']
const WEEKDAY = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
const bad = (message, status = 400) => Object.assign(new Error(message), { status })

const parseJson = (value, fallback) => {
  try { return JSON.parse(value) } catch { return fallback }
}

function atEcuador(isoDay, time) {
  return new Date(`${isoDay}T${time}:00-05:00`)
}

function weekdayMon0(isoDay) {
  return (new Date(`${isoDay}T12:00:00-05:00`).getUTCDay() + 6) % 7
}

function lastOnOrBefore(isoDay, weekday, time) {
  for (let i = 0; i < 14; i++) {
    const day = addDays(isoDay, -i)
    if (weekdayMon0(day) === weekday) return atEcuador(day, time).toISOString()
  }
  return atEcuador(isoDay, time).toISOString()
}

export function nextRunAt({ frequency, weekdays = [], monthDay, time, active }, now = new Date()) {
  if (!active || !/^\d{2}:\d{2}$/.test(time ?? '')) return null
  const today = ecuadorToday(now)
  for (let i = 0; i < 400; i++) {
    const day = addDays(today, i)
    const at = atEcuador(day, time)
    if (at <= now) continue
    const wd = weekdayMon0(day)
    if (frequency === 'daily') return at.toISOString()
    if (frequency === 'weekly' && weekdays.includes(wd)) return at.toISOString()
    if (frequency === 'monthly') {
      const n = Number(day.slice(8))
      const dim = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).getUTCDate()
      if (monthDay === -1 ? n === dim : n === (monthDay ?? 1)) return at.toISOString()
    }
  }
  return null
}

export function describeFrequency({ frequency, weekdays = [], monthDay, time }) {
  if (frequency === 'daily') return `Diaria, ${time}`
  if (frequency === 'weekly') {
    const days = weekdays.map((d) => WEEKDAY[d]).filter(Boolean)
    return days.length ? `Cada ${days.join(', ')}, ${time}` : `Semanal, ${time}`
  }
  if (frequency === 'monthly') return monthDay === -1 ? `Último día de cada mes, ${time}` : `Día ${monthDay ?? 1} de cada mes, ${time}`
  return time
}

function templateRow(r) {
  return {
    id: r.id, name: r.name, description: r.description, network: r.network,
    spec: parseJson(r.spec_json, {}), recommended: Boolean(r.recommended),
    usedCount: r.used_count, createdAt: r.created_at, updatedAt: r.updated_at,
  }
}

function scheduleRow(r, now = new Date()) {
  const weekdays = parseJson(r.weekdays_json, [])
  const recipients = parseJson(r.recipients_json, [])
  const active = Boolean(r.active)
  const base = { frequency: r.frequency, weekdays, monthDay: r.month_day, time: r.time, active }
  return {
    id: r.id, name: r.name, templateId: r.template_id, templateName: r.template_name ?? null,
    network: r.network, format: r.format, ...base, timezone: r.timezone,
    recipients, lastRunAt: r.last_run_at,
    lastRunStatus: active ? (r.last_run_status ?? null) : 'Pausado',
    nextRunAt: nextRunAt(base, now),
    when: describeFrequency(base),
    createdAt: r.created_at,
  }
}

function cleanName(name) {
  const clean = typeof name === 'string' ? name.trim().slice(0, 80) : ''
  if (!clean) throw bad('Escribe un nombre.')
  return clean
}

function cleanSpec(spec, network) {
  if (!spec || typeof spec !== 'object' || Array.isArray(spec)) throw bad('Falta la configuración de la plantilla.')
  const format = spec.format === 'csv' ? 'csv' : spec.format === 'pdf' ? 'pdf' : 'xlsx'
  const datePreset = typeof spec.datePreset === 'string' && spec.datePreset !== 'custom' ? spec.datePreset : 'last_7d'
  const fields = Array.isArray(spec.fields) ? spec.fields.filter((k) => typeof k === 'string').slice(0, 80) : []
  const columns = Array.isArray(spec.columns) ? spec.columns.filter((k) => typeof k === 'string').slice(0, 80) : []
  const dataset = typeof spec.dataset === 'string' ? spec.dataset.slice(0, 80) : undefined
  const level = typeof spec.level === 'string' ? spec.level.slice(0, 40) : undefined
  const breakdown = typeof spec.breakdown === 'string' ? spec.breakdown.slice(0, 40) : undefined
  return { network, format, datePreset, fields, columns, dataset, level, breakdown }
}

function cleanRecipients(list) {
  const emails = (Array.isArray(list) ? list : String(list ?? '').split(/[,\s]+/))
    .map((e) => String(e).trim().toLowerCase()).filter((e) => /^\S+@\S+\.\S+$/.test(e))
  if (!emails.length) throw bad('Indica al menos un correo válido.')
  return [...new Set(emails)].slice(0, 20)
}

function cleanWeekdays(frequency, weekdays) {
  if (frequency !== 'weekly') return []
  const days = (Array.isArray(weekdays) ? weekdays : []).map(Number).filter((d) => d >= 0 && d <= 6)
  if (!days.length) throw bad('Elige al menos un día de la semana.')
  return [...new Set(days)].sort()
}

export function listTemplates() {
  ensureReportSeed()
  return appStore().prepare('SELECT * FROM report_templates ORDER BY recommended, name').all().map(templateRow)
}

export function getTemplate(id) {
  ensureReportSeed()
  const r = appStore().prepare('SELECT * FROM report_templates WHERE id = ?').get(id)
  return r ? templateRow(r) : null
}

export function createTemplate({ name, description = '', network, spec, recommended = false }) {
  ensureReportSeed()
  const clean = cleanName(name)
  if (!NETWORKS.includes(network)) throw bad('Red desconocida.')
  const exists = appStore().prepare('SELECT 1 FROM report_templates WHERE lower(name) = lower(?)').get(clean)
  if (exists) throw bad('Ya tienes una plantilla con ese nombre.')
  const id = `tpl-${randomBytes(4).toString('hex')}`
  const now = new Date().toISOString()
  appStore().prepare('INSERT INTO report_templates (id, name, description, network, spec_json, recommended, used_count, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)')
    .run(id, clean, String(description ?? '').trim().slice(0, 280), network, JSON.stringify(cleanSpec(spec, network)), recommended ? 1 : 0, now, now)
  return getTemplate(id)
}

export function updateTemplate(id, { name, description, network, spec } = {}) {
  ensureReportSeed()
  const current = getTemplate(id)
  if (!current) throw bad('Plantilla no encontrada.', 404)
  const clean = name !== undefined ? cleanName(name) : current.name
  const net = network ?? current.network
  if (!NETWORKS.includes(net)) throw bad('Red desconocida.')
  const dup = appStore().prepare('SELECT 1 FROM report_templates WHERE lower(name) = lower(?) AND id != ?').get(clean, id)
  if (dup) throw bad('Ya tienes una plantilla con ese nombre.')
  const desc = description !== undefined ? String(description ?? '').trim().slice(0, 280) : current.description
  const body = spec !== undefined ? cleanSpec(spec, net) : current.spec
  appStore().prepare('UPDATE report_templates SET name = ?, description = ?, network = ?, spec_json = ?, updated_at = ? WHERE id = ?')
    .run(clean, desc, net, JSON.stringify(body), new Date().toISOString(), id)
  return getTemplate(id)
}

export function deleteTemplate(id) {
  ensureReportSeed()
  appStore().prepare('UPDATE report_schedules SET template_id = NULL WHERE template_id = ?').run(id)
  return appStore().prepare('DELETE FROM report_templates WHERE id = ?').run(id).changes > 0
}

const scheduleSelect = `SELECT s.*, t.name AS template_name FROM report_schedules s LEFT JOIN report_templates t ON t.id = s.template_id`

export function listSchedules(now = new Date()) {
  ensureReportSeed()
  return appStore().prepare(`${scheduleSelect} ORDER BY s.active DESC, s.name`).all().map((r) => scheduleRow(r, now))
}

export function getSchedule(id, now = new Date()) {
  ensureReportSeed()
  const r = appStore().prepare(`${scheduleSelect} WHERE s.id = ?`).get(id)
  return r ? scheduleRow(r, now) : null
}

export function createSchedule(body) {
  ensureReportSeed()
  const name = cleanName(body?.name)
  const frequency = FREQUENCIES.includes(body?.frequency) ? body.frequency : null
  if (!frequency) throw bad('Frecuencia desconocida.')
  const time = typeof body?.time === 'string' && /^\d{2}:\d{2}$/.test(body.time) ? body.time : null
  if (!time) throw bad('Indica una hora válida.')
  const weekdays = cleanWeekdays(frequency, body?.weekdays)
  const monthDay = frequency === 'monthly' ? (Number.isInteger(body?.monthDay) ? body.monthDay : 1) : null
  const recipients = cleanRecipients(body?.recipients)
  const format = body?.format === 'csv' ? 'csv' : body?.format === 'pdf' ? 'pdf' : 'xlsx'
  const network = NETWORKS.includes(body?.network) ? body.network : (getTemplate(body?.templateId)?.network ?? null)
  const templateId = typeof body?.templateId === 'string' && getTemplate(body.templateId) ? body.templateId : null
  const timezone = body?.timezone === REPORT_TZ ? REPORT_TZ : REPORT_TZ
  const active = body?.active === false ? 0 : 1
  const id = `sch-${randomBytes(4).toString('hex')}`
  appStore().prepare(`INSERT INTO report_schedules (id, name, template_id, network, format, frequency, weekdays_json, month_day, time, timezone, recipients_json, active, last_run_at, last_run_status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?)`)
    .run(id, name, templateId, network, format, frequency, JSON.stringify(weekdays), monthDay, time, timezone, JSON.stringify(recipients), active, new Date().toISOString())
  return getSchedule(id)
}

export function updateSchedule(id, patch = {}) {
  ensureReportSeed()
  const current = getSchedule(id)
  if (!current) throw bad('Envío no encontrado.', 404)
  const active = patch.active === undefined ? (current.active ? 1 : 0) : (patch.active ? 1 : 0)
  const name = patch.name !== undefined ? cleanName(patch.name) : current.name
  const recipients = patch.recipients !== undefined ? cleanRecipients(patch.recipients) : current.recipients
  appStore().prepare('UPDATE report_schedules SET name = ?, active = ?, recipients_json = ? WHERE id = ?')
    .run(name, active, JSON.stringify(recipients), id)
  return getSchedule(id)
}

export function deleteSchedule(id) {
  ensureReportSeed()
  return appStore().prepare('DELETE FROM report_schedules WHERE id = ?').run(id).changes > 0
}

function seedRows(now) {
  const today = ecuadorToday(now)
  const templates = [
    { id: 'tpl-cpl', name: 'CPL semanal gerencia', description: 'CPL e inversión por país para la reunión de los lunes. Se envía a gerencia y a pauta.', network: 'meta', recommended: 0, used: 12, spec: { format: 'xlsx', datePreset: 'last_7d', level: 'campaign', breakdown: 'country', fields: ['spend', 'leads', 'impressions', 'clicks', 'ctr', 'cpc'] } },
    { id: 'tpl-audiencia', name: 'Audiencia por edad y género', description: 'Desglose de audiencia de Meta Ads para revisar cobertura.', network: 'meta', recommended: 0, used: 5, spec: { format: 'csv', datePreset: 'last_30d', level: 'ad', breakdown: 'age_gender', fields: ['impressions', 'reach', 'clicks', 'leads'] } },
    { id: 'tpl-instagram', name: 'Resumen mensual de Instagram', description: 'Alcance e interacciones del perfil orgánico.', network: 'instagram', recommended: 1, used: 4, spec: { format: 'xlsx', datePreset: 'last_30d', dataset: 'instagram_account_insights', columns: ['date', 'reach', 'total_interactions'] } },
    { id: 'tpl-whatsapp', name: 'WhatsApp costo por conversación', description: 'Conversaciones y costo por categoría de mensajería.', network: 'whatsapp', recommended: 1, used: 9, spec: { format: 'csv', datePreset: 'last_7d', fields: ['conversations', 'cost', 'category'] } },
    { id: 'tpl-creativos', name: 'Creatividades y video', description: 'Ranking de anuncios y reproducciones de video.', network: 'meta', recommended: 0, used: 16, spec: { format: 'xlsx', datePreset: 'last_7d', level: 'ad', breakdown: 'none', fields: ['spend', 'impressions', 'clicks', 'leads', 'video_views', 'post_engagement'] } },
  ]
  const monday = lastOnOrBefore(today, 0, '08:00')
  const friday = lastOnOrBefore(today, 4, '18:00')
  const firstPrev = (() => {
    const [y, m] = today.split('-').map(Number)
    const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10)
    return atEcuador(prev, '07:00').toISOString()
  })()
  const schedules = [
    { id: 'sch-cpl', name: 'CPL semanal para gerencia', template: 'tpl-cpl', network: 'meta', format: 'xlsx', frequency: 'weekly', weekdays: [0], time: '08:00', recipients: ['andrea@oderbiz.com', 'gerencia@oderbiz.com', 'pauta@oderbiz.com'], active: 1, last: monday, status: 'Enviado' },
    { id: 'sch-audiencia', name: 'Audiencia mensual', template: 'tpl-audiencia', network: 'meta', format: 'csv', frequency: 'monthly', weekdays: [], monthDay: 1, time: '07:00', recipients: ['andrea@oderbiz.com', 'equipo@oderbiz.com'], active: 1, last: firstPrev, status: 'Fallido' },
    { id: 'sch-instagram', name: 'Resumen de Instagram', template: 'tpl-instagram', network: 'instagram', format: 'xlsx', frequency: 'weekly', weekdays: [4], time: '18:00', recipients: ['andrea@oderbiz.com', 'equipo@oderbiz.com', 'contenido@oderbiz.com'], active: 1, last: friday, status: 'Enviado' },
    { id: 'sch-whatsapp', name: 'WhatsApp costo por conversación', template: 'tpl-whatsapp', network: 'whatsapp', format: 'csv', frequency: 'daily', weekdays: [], time: '09:00', recipients: ['andrea@oderbiz.com', 'equipo@oderbiz.com'], active: 0, last: atEcuador(addDays(today, -3), '09:00').toISOString(), status: 'Pausado' },
    { id: 'sch-creativos', name: 'Creatividades y video', template: 'tpl-creativos', network: 'meta', format: 'xlsx', frequency: 'weekly', weekdays: [0], time: '08:00', recipients: ['andrea@oderbiz.com', 'creativo@oderbiz.com'], active: 1, last: monday, status: 'Enviado' },
  ]
  return { templates, schedules }
}

export function ensureReportSeed(now = new Date()) {
  if (getSetting(FLAG)) return
  const { templates, schedules } = seedRows(now)
  const created = now.toISOString()
  const insertTpl = appStore().prepare('INSERT OR IGNORE INTO report_templates (id, name, description, network, spec_json, recommended, used_count, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
  for (const t of templates) insertTpl.run(t.id, t.name, t.description, t.network, JSON.stringify({ network: t.network, ...t.spec }), t.recommended, t.used, created, created)
  const insertSch = appStore().prepare(`INSERT OR IGNORE INTO report_schedules (id, name, template_id, network, format, frequency, weekdays_json, month_day, time, timezone, recipients_json, active, last_run_at, last_run_status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
  for (const s of schedules) {
    insertSch.run(s.id, s.name, s.template, s.network, s.format, s.frequency, JSON.stringify(s.weekdays), s.monthDay ?? null, s.time, REPORT_TZ, JSON.stringify(s.recipients), s.active, s.last, s.status, created)
  }
  setSetting(FLAG, created)
}

export { STATUSES, NETWORKS as REPORT_NETWORKS }
