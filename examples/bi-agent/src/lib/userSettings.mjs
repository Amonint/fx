import { getSetting, setSetting } from './appStore.mjs'
import { defaultUserSettings, mergeUserSettings, validateUserSettings } from './userSettingsDefaults.mjs'

const KEY = 'user_settings'

export function getUserSettings() {
  const stored = getSetting(KEY, null)
  if (!stored) {
    const defaults = defaultUserSettings()
    setSetting(KEY, defaults)
    return defaults
  }
  return mergeUserSettings(stored)
}

export function saveUserSettings(patch) {
  const current = getUserSettings()
  const next = validateUserSettings({
    profile: patch?.profile ?? current.profile,
    export: patch?.export ?? current.export,
    notifications: patch?.notifications ?? current.notifications,
    appearance: patch?.appearance ?? current.appearance,
  })
  setSetting(KEY, next)
  return next
}

export { defaultUserSettings, mergeUserSettings, validateUserSettings } from './userSettingsDefaults.mjs'
