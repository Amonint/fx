// Editor del mapeo campaña -> programa. Se guarda en el almacén de la app (sobrevive a regenerar los datos) y se
// aplica de inmediato a dim_campaign. Valida que el programa exista y que el nivel sea el del programa.
import { DatabaseSync } from 'node:sqlite'
import { appStore } from './appStore.mjs'
import { dataPath, openDatabase } from './database.mjs'
import { applyMappingOverrides } from './ingest.mjs'

export function listMapping() {
  const db = openDatabase()
  try {
    return {
      campaigns: db.prepare(`SELECT d.network, d.account_name AS account, d.campaign_id AS id, d.campaign_name_raw AS name, d.nivel, d.programa, d.mapping_source AS source,
          (SELECT COUNT(*) FROM crm_leads l WHERE l.network = d.network AND l.campaign_id = d.campaign_id) AS leads
        FROM dim_campaign d ORDER BY d.network, d.campaign_name_raw`).all().map((r) => ({ ...r })),
      programs: db.prepare('SELECT programa_id AS id, programa, nivel FROM dim_programa ORDER BY nivel, programa').all().map((r) => ({ ...r })),
    }
  } finally {
    db.close()
  }
}

const bad = (m) => Object.assign(new Error(m), { status: 400 })

export function setMapping({ network, account, id, programa_id: programaId = null, nivel }) {
  const read = openDatabase()
  let program = null
  try {
    if (!read.prepare('SELECT 1 FROM dim_campaign WHERE network = ? AND account_name = ? AND campaign_id = ?').get(network, account, id)) throw bad('La campaña no existe.')
    if (programaId) {
      program = read.prepare('SELECT programa_id, nivel FROM dim_programa WHERE programa_id = ?').get(programaId)
      if (!program) throw bad('El programa no existe.')
    }
    const levels = read.prepare('SELECT DISTINCT nivel FROM dim_programa').all().map((r) => r.nivel)
    nivel = program?.nivel ?? nivel
    if (!levels.includes(nivel)) throw bad(`El nivel debe ser uno de: ${levels.join(', ')}.`)
  } finally {
    read.close()
  }
  appStore().prepare(`INSERT INTO campaign_mapping (network, account_name, campaign_id, programa_id, nivel, updated_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(network, account_name, campaign_id) DO UPDATE SET programa_id = excluded.programa_id, nivel = excluded.nivel, updated_at = excluded.updated_at`)
    .run(network, account, id, programaId, nivel, new Date().toISOString())
  const write = new DatabaseSync(dataPath())
  try { applyMappingOverrides(write) } finally { write.close() }
  return listMapping()
}
