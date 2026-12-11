// Siembra .data/bi.sqlite con el mock Meta. Uso: npm run seed
import { seedDatabase } from '../src/lib/database.mjs'
const t = Date.now()
console.log(`Sembrado: ${seedDatabase()} (${Date.now() - t} ms)`)
