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
  `)
  return db
}

export function getSetting(key, fallback = null) {
  const row = appStore().prepare('SELECT value_json FROM settings WHERE key = ?').get(key)
  return row ? JSON.parse(row.value_json) : fallback
}

export function setSetting(key, value) {
  appStore().prepare('INSERT INTO settings (key, value_json) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json').run(key, JSON.stringify(value))
}
