import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

// Estado de la app (feeds, integraciones, configuración del agente). Separado de la base de datos de negocio.
// ponytail: una sola conexión por proceso; si hay varios procesos, pasar a un servidor de base de datos.
let db
export function appStore() {
  if (db) return db
  const path = process.env.BI_APP_DB || resolve('.data/app.sqlite')
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  db = new DatabaseSync(path)
  db.exec(`
    CREATE TABLE IF NOT EXISTS feeds (id TEXT PRIMARY KEY, name TEXT NOT NULL, spec_json TEXT NOT NULL, created_at TEXT NOT NULL, last_pulled_at TEXT, pulls INTEGER NOT NULL DEFAULT 0, last_rows INTEGER);
    CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value_json TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS knowledge_docs (id TEXT PRIMARY KEY, name TEXT NOT NULL, size INTEGER NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL);
    -- Sincronización y alertas
    CREATE TABLE IF NOT EXISTS sync_runs (id INTEGER PRIMARY KEY, source TEXT NOT NULL, started_at TEXT NOT NULL, finished_at TEXT, status TEXT NOT NULL CHECK (status IN ('running','ok','error')), rows INTEGER, error TEXT);
    CREATE TABLE IF NOT EXISTS goals (id INTEGER PRIMARY KEY, network TEXT, campaign_name TEXT, metric TEXT NOT NULL CHECK (metric IN ('spend','leads','cpl')), target REAL NOT NULL, since TEXT NOT NULL, until TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS alerts (id INTEGER PRIMARY KEY, dedupe_key TEXT NOT NULL UNIQUE, kind TEXT NOT NULL, severity TEXT NOT NULL CHECK (severity IN ('alta','media','info')), network TEXT, campaign_name TEXT, message TEXT NOT NULL, created_at TEXT NOT NULL, resolved_at TEXT);
    -- Usuarios y permisos
    CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('admin','viewer')), password_hash TEXT NOT NULL, salt TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS user_scopes (user_id TEXT NOT NULL, network TEXT NOT NULL, account_name TEXT NOT NULL DEFAULT '*', PRIMARY KEY (user_id, network, account_name));
    CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires_at TEXT NOT NULL);
    -- Mapeo campaña -> programa editado por la persona: sobrevive a que los datos se vuelvan a generar
    CREATE TABLE IF NOT EXISTS campaign_mapping (network TEXT NOT NULL, account_name TEXT NOT NULL, campaign_id TEXT NOT NULL, programa_id TEXT, nivel TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (network, account_name, campaign_id));
    -- Memoria y conversaciones
    CREATE TABLE IF NOT EXISTS memories (id TEXT PRIMARY KEY, user_id TEXT, content TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS conversations (id TEXT PRIMARY KEY, user_id TEXT, title TEXT NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS messages (conversation_id TEXT NOT NULL, seq INTEGER NOT NULL, role TEXT NOT NULL, content_json TEXT NOT NULL, created_at TEXT NOT NULL, PRIMARY KEY (conversation_id, seq));
    -- Informes: plantillas de reporte y envíos programados (America/Guayaquil)
    CREATE TABLE IF NOT EXISTS report_templates (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, description TEXT NOT NULL DEFAULT '',
      network TEXT NOT NULL, spec_json TEXT NOT NULL, recommended INTEGER NOT NULL DEFAULT 0,
      used_count INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS report_schedules (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, template_id TEXT, network TEXT,
      format TEXT NOT NULL DEFAULT 'xlsx', frequency TEXT NOT NULL,
      weekdays_json TEXT NOT NULL DEFAULT '[]', month_day INTEGER, time TEXT NOT NULL,
      timezone TEXT NOT NULL DEFAULT 'America/Guayaquil', recipients_json TEXT NOT NULL,
      active INTEGER NOT NULL DEFAULT 1, last_run_at TEXT, last_run_status TEXT, created_at TEXT NOT NULL
    );
  `)
  // Columnas añadidas después: las bases ya creadas no las reciben con CREATE TABLE IF NOT EXISTS.
  for (const column of ['demo INTEGER NOT NULL DEFAULT 0', "trigger_kind TEXT NOT NULL DEFAULT 'manual'"]) {
    try { db.exec(`ALTER TABLE sync_runs ADD COLUMN ${column}`) } catch { /* ya existe */ }
  }
  return db
}

export function getSetting(key, fallback = null) {
  const row = appStore().prepare('SELECT value_json FROM settings WHERE key = ?').get(key)
  return row ? JSON.parse(row.value_json) : fallback
}

export function setSetting(key, value) {
  appStore().prepare('INSERT INTO settings (key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json').run(key, JSON.stringify(value))
}
