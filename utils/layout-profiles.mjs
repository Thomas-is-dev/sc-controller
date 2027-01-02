export const profileVersion = 1

const arrayKeys = ['widgetOrder', 'hiddenWidgets', 'actionOrder', 'hiddenActions', 'collapsedCategories']

export function uniqueProfileName(name, existingNames) {
  const base = String(name).trim().slice(0, 72) || 'Profil Star Citizen Controller'
  const used = new Set(existingNames.map((value) => String(value).trim().toLocaleLowerCase('fr-FR')))
  if (!used.has(base.toLocaleLowerCase('fr-FR'))) return base
  for (let index = 2; ; index++) {
    const suffix = ` (${index})`
    const candidate = `${base.slice(0, 80 - suffix.length)}${suffix}`
    if (!used.has(candidate.toLocaleLowerCase('fr-FR'))) return candidate
  }
}

export function createProfileId() {
  return globalThis.crypto?.randomUUID?.() || `profile-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

export function createProfile(layout, name = 'Profil Star Citizen Controller') {
  return {
    format: 'dashboard-profile',
    version: profileVersion,
    name: String(name).trim().slice(0, 80) || 'Profil Star Citizen Controller',
    exportedAt: new Date().toISOString(),
    layout: Object.fromEntries([
      ...arrayKeys.map((key) => [
        key,
        Array.isArray(layout?.[key]) ? layout[key].filter((value) => typeof value === 'string') : [],
      ]),
      ...['actionCategories', 'actionProfileAdditions', 'actionProfileRemovals', 'metricOrder', 'hiddenMetrics'].map(
        (key) => [
          key,
          layout?.[key] && typeof layout[key] === 'object' && !Array.isArray(layout[key]) ? layout[key] : {},
        ],
      ),
    ]),
  }
}

export function parseProfile(value) {
  const parsed = typeof value === 'string' ? JSON.parse(value) : value
  if (
    !parsed ||
    // Suffix check so that previously exported files can still be imported
    !String(parsed.format).endsWith('-profile') ||
    parsed.version !== profileVersion ||
    !parsed.layout ||
    typeof parsed.layout !== 'object'
  ) {
    throw new Error('Fichier de profil invalide ou non pris en charge.')
  }
  return createProfile(parsed.layout, parsed.name)
}
