import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')
const orb = readFileSync(new URL('../src/components/AgentOrb.tsx', import.meta.url), 'utf8')
const think = readFileSync(new URL('../src/components/ThinkingState.tsx', import.meta.url), 'utf8')

test('tokens: un radio de 4 px, cuatro tamaños de texto y sin orbe animado', () => {
  assert.match(css, /--radius:\s*4px/)
  assert.match(css, /--text-note:\s*0\.75rem/)
  assert.match(css, /--text-body:\s*0\.875rem/)
  assert.match(css, /--text-kpi:\s*1\.25rem/)
  assert.match(css, /--text-title:\s*1\.5rem/)
  assert.doesNotMatch(css, /@keyframes agent-orb/)
  assert.doesNotMatch(orb, /animate-\[agent-orb/)
  assert.doesNotMatch(think, /agent-shimmer/)
})
