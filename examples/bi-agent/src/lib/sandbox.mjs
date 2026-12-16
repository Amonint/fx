// El SQL que escribe el modelo se ejecuta en un proceso aparte, sobre una base en memoria que solo
// contiene las tablas y columnas permitidas. Lo demás no existe ahí, y si tarda se mata el proceso:
// node:sqlite no sabe interrumpir una consulta y tiene que seguir atendiendo el resto de peticiones.
import { spawn } from 'node:child_process'

const TIMEOUT_MS = 10_000

// Se ejecuta con `node -e`: no puede usar nada de fuera de la función.
function child() {
  const { DatabaseSync } = process.getBuiltinModule('node:sqlite') // el empaquetador reescribe require
  const run = ({ path, setup, tables, sql, bind, limit }) => {
    const source = new DatabaseSync(path, { readOnly: true })
    for (const statement of setup) source.exec(statement)
    const box = new DatabaseSync(':memory:')
    const quote = (name) => `"${name.replaceAll('"', '""')}"`
    const copy = (name) => {
      const columns = tables[name]
      box.exec(`CREATE TABLE ${quote(name)} (${columns.map((c) => `${quote(c.name)} ${c.type}`).join(', ')})`)
      const insert = box.prepare(`INSERT INTO ${quote(name)} VALUES (${columns.map(() => '?').join(', ')})`)
      const select = source.prepare(`SELECT ${columns.map((c) => quote(c.name)).join(', ')} FROM ${quote(name)}`)
      select.setReadBigInts(true) // los enteros siguen siendo enteros al copiarlos
      box.exec('BEGIN')
      for (const row of select.iterate()) insert.run(...columns.map((c) => row[c.name]))
      box.exec('COMMIT')
    }
    const refuse = (name) => new Error(`The table "${name}" is not documented in the BI catalog.`)
    // SQLite dice qué tabla le falta: solo se copian las que la consulta usa y están permitidas.
    const copied = new Set()
    for (;;) {
      try {
        box.prepare(sql)
        break
      } catch (error) {
        const missing = /no such table: (?:\w+\.)?(.+)$/.exec(error.message)?.[1]
        if (!missing) throw error
        const name = missing.toLowerCase()
        if (!Object.hasOwn(tables, name) || copied.has(name)) throw refuse(missing)
        copied.add(name)
        copy(name)
      }
    }
    // La página 1 es el esquema interno (sqlite_master): tampoco el de la caja se consulta.
    if (box.prepare(`EXPLAIN ${sql}`).all(...bind).some((op) => op.opcode === 'OpenRead' && op.p2 === 1)) throw refuse('sqlite_master')
    const rowCount = box.prepare(`SELECT COUNT(*) AS count FROM (${sql})`).get(...bind).count
    return { rowCount, rows: box.prepare(`SELECT * FROM (${sql}) LIMIT ?`).all(...bind, limit) }
  }
  let input = ''
  process.stdin.setEncoding('utf8')
  process.stdin.on('data', (chunk) => { input += chunk })
  process.stdin.on('end', () => {
    let output
    try {
      output = run(JSON.parse(input))
    } catch (error) {
      output = { error: error.message }
    }
    process.stdout.write(JSON.stringify(output))
  })
}

// ponytail: un proceso y una copia por consulta (decenas de ms con los datos de la demo); si los datos
// reales son grandes, pasar a un proceso persistente o a una base de solo lectura ya recortada.
export function runSandboxed(request, timeoutMs = TIMEOUT_MS) {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, ['--no-warnings', '-e', `(${child})()`], { timeout: timeoutMs, killSignal: 'SIGKILL', env: {} })
    const out = []
    proc.stdout.on('data', (chunk) => out.push(chunk))
    proc.stderr.on('data', (chunk) => console.warn('[bi-agent] consulta:', String(chunk).slice(0, 500)))
    proc.stdin.on('error', () => {})
    proc.on('error', reject)
    proc.on('close', (code, signal) => {
      if (signal === 'SIGKILL') return reject(new Error('La consulta tardó demasiado y se interrumpió. Filtra por fechas o agrega los datos.'))
      if (code !== 0) return reject(new Error('La consulta no se pudo ejecutar.'))
      const result = JSON.parse(Buffer.concat(out).toString())
      if (result.error) reject(new Error(result.error))
      else resolve(result)
    })
    proc.stdin.end(JSON.stringify(request))
  })
}
