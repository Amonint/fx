import test from 'node:test'
import assert from 'node:assert/strict'
import { DEMO_PROFILE, defaultUserSettings, mergeUserSettings, validateUserSettings } from '../src/lib/userSettingsDefaults.mjs'

test('perfil demo Oderbiz relleno', () => {
  const s = defaultUserSettings()
  assert.equal(s.profile.name, 'Andrea Andrade')
  assert.equal(s.profile.email, 'andrea@oderbiz.com')
  assert.equal(s.profile.company, DEMO_PROFILE.company)
  assert.equal(s.profile.title, 'Jefa de marketing')
  assert.equal(s.profile.timeZone, 'America/Guayaquil')
  assert.equal(s.profile.currency, 'USD')
  assert.equal(s.notifications.email, 'andrea@oderbiz.com')
  assert.equal(s.notifications.dndStart, '22:00')
  assert.equal(s.notifications.dndEnd, '07:00')
  assert.equal(s.notifications.events.sync_failed.app, true)
  assert.equal(s.notifications.events.sync_failed.email, true)
  assert.equal(s.notifications.events.weekly_summary.app, false)
})

test('validateUserSettings rechaza correo inválido', () => {
  assert.throws(() => validateUserSettings(mergeUserSettings({ profile: { email: 'malo' } })), /correo/i)
})
