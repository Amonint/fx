import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
const orb = readFileSync(new URL('../src/components/AgentOrb.tsx', import.meta.url), 'utf8')
const think = readFileSync(new URL('../src/components/ThinkingState.tsx', import.meta.url), 'utf8')

test('tokens: un radio de 4 px, cuatro tamaños de texto y bombita del agente', () => {
  assert.match(css, /--radius:\s*4px/)
  assert.match(css, /--text-note:\s*0\.75rem/)
  assert.match(css, /--text-body:\s*0\.875rem/)
  assert.match(css, /--text-kpi:\s*1\.25rem/)
  assert.match(css, /--text-title:\s*1\.5rem/)
  assert.match(css, /@keyframes agent-orb-breathe/)
  assert.match(css, /prefers-reduced-motion:\s*reduce/)
  assert.match(orb, /agent-orb/)
  assert.match(orb, /rounded-full/)
  assert.doesNotMatch(think, /agent-shimmer/)
})
