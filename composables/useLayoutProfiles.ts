import { onMounted, ref, watch, type Ref } from 'vue'
import { actionProfiles } from '../config/action-profiles'
import { t } from '../i18n'
import { createProfile, createProfileId, parseProfile, uniqueProfileName } from '../utils/layout-profiles.mjs'

export interface ProfileLayout {
  widgetOrder: string[]
  hiddenWidgets: string[]
  actionOrder: string[]
  hiddenActions: string[]
  actionCategories: Record<string, string>
  actionProfileAdditions: Record<string, string[]>
  actionProfileRemovals: Record<string, string[]>
  collapsedCategories: string[]
  metricOrder: Record<string, string[]>
  hiddenMetrics: Record<string, string[]>
}

type Profile = { id: string; name: string; layout: ProfileLayout }
type LayoutRefs = { [K in keyof ProfileLayout]: Ref<ProfileLayout[K]> }

export function useLayoutProfiles(
  keys: { library: string; active: string; legacyLayout: string },
  widgetIds: string[],
  layout: LayoutRefs,
) {
  const profiles = ref<Profile[]>([])
  const activeProfileId = ref('default')
  const message = ref('')
  let ready = false

  const currentLayout = (): ProfileLayout => ({
    widgetOrder: layout.widgetOrder.value,
    hiddenWidgets: layout.hiddenWidgets.value,
    actionOrder: layout.actionOrder.value,
    hiddenActions: layout.hiddenActions.value,
    actionCategories: layout.actionCategories.value,
    actionProfileAdditions: layout.actionProfileAdditions.value,
    actionProfileRemovals: layout.actionProfileRemovals.value,
    collapsedCategories: layout.collapsedCategories.value,
    metricOrder: layout.metricOrder.value,
    hiddenMetrics: layout.hiddenMetrics.value,
  })

  function applyLayout(value: Partial<ProfileLayout> | Record<string, unknown> = {}) {
    const strings = (item: unknown) =>
      Array.isArray(item) ? [...new Set(item.filter((entry): entry is string => typeof entry === 'string'))] : []
    const aliases: Record<string, string> = {
      header: 'game-session',
      game: 'game-session',
      player: 'actor-status',
      vitals: 'actor-vitals',
      vehicle: 'vehicle-info',
      annunciators: 'vehicle-annunciators',
      power: 'vehicle-power',
      flightInstruments: 'flight-instruments',
      thrusterBoost: 'vehicle-boost',
      gMeter: 'g-meter-hybrid',
      fuel: 'vehicle-fuel',
      ifcs: 'vehicle-ifcs',
      contract: 'actor-contract',
      performance: 'game-debug',
      weapons: 'vehicle-weapons',
      forceFeedback: 'force-feedback',
    }
    const migrate = (item: unknown) => strings(item).map((id) => aliases[id] || id)
    const order = migrate(value.widgetOrder).filter((id) => widgetIds.includes(id))
    layout.widgetOrder.value = [...order, ...widgetIds.filter((id) => !order.includes(id))]
    layout.hiddenWidgets.value = migrate(value.hiddenWidgets).filter((id) => widgetIds.includes(id))
    layout.actionOrder.value = strings(value.actionOrder)
    layout.hiddenActions.value = strings(value.hiddenActions)
    layout.collapsedCategories.value = strings(value.collapsedCategories)
    layout.actionCategories.value =
      value.actionCategories && typeof value.actionCategories === 'object'
        ? (value.actionCategories as Record<string, string>)
        : {}
    const actionLists = (item: unknown) =>
      item && typeof item === 'object' && !Array.isArray(item)
        ? Object.fromEntries(actionProfiles.map(({ id }) => [id, strings((item as Record<string, unknown>)[id])]))
        : {}
    layout.actionProfileAdditions.value = actionLists(value.actionProfileAdditions)
    layout.actionProfileRemovals.value = actionLists(value.actionProfileRemovals)
    layout.metricOrder.value =
      value.metricOrder && typeof value.metricOrder === 'object' ? (value.metricOrder as Record<string, string[]>) : {}
    layout.hiddenMetrics.value =
      value.hiddenMetrics && typeof value.hiddenMetrics === 'object'
        ? (value.hiddenMetrics as Record<string, string[]>)
        : {}
  }

  function save() {
    localStorage.setItem(keys.library, JSON.stringify(profiles.value))
  }
  function createNew(name: string) {
    const cleanName = uniqueProfileName(
      name,
      profiles.value.map((profile) => profile.name),
    )
    const profile = { id: createProfileId(), name: cleanName, layout: currentLayout() }
    profiles.value = [...profiles.value, profile]
    save()
    select(profile.id)
  }
  function renameActive(name: string) {
    const profile = profiles.value.find((item) => item.id === activeProfileId.value)
    const cleanName = String(name).trim().slice(0, 72)
    if (!profile || !cleanName) return
    const used = profiles.value.filter((item) => item.id !== profile.id).map((item) => item.name)
    profile.name = uniqueProfileName(cleanName, used)
    save()
    message.value = t('Profil « {name} » renommé.', { name: profile.name })
  }
  function resetToDefault() {
    activeProfileId.value = 'default'
    localStorage.setItem(keys.active, 'default')
    applyLayout()
    message.value = t('Disposition par défaut restaurée.')
  }
  function resetAll() {
    activeProfileId.value = 'default'
    applyLayout()
    profiles.value = profiles.value.map((profile) => ({
      ...profile,
      layout: {
        widgetOrder: [...widgetIds],
        hiddenWidgets: [],
        actionOrder: [],
        hiddenActions: [],
        actionCategories: {},
        actionProfileAdditions: {},
        actionProfileRemovals: {},
        collapsedCategories: [],
        metricOrder: {},
        hiddenMetrics: {},
      },
    }))
    try {
      localStorage.setItem(keys.active, 'default')
      localStorage.setItem(keys.legacyLayout, JSON.stringify(currentLayout()))
      save()
      message.value = t('Toutes les dispositions ont été réinitialisées.')
    } catch {
      message.value = t('Impossible d’enregistrer la disposition dans ce navigateur.')
    }
  }
  function select(id: string) {
    if (id === 'default') return resetToDefault()
    const profile = profiles.value.find((item) => item.id === id)
    if (!profile) return
    activeProfileId.value = profile.id
    localStorage.setItem(keys.active, profile.id)
    applyLayout(profile.layout)
    message.value = t('Profil « {name} » activé.', { name: profile.name })
  }
  function exportActive() {
    const name = profiles.value.find((profile) => profile.id === activeProfileId.value)?.name || t('Par défaut')
    const blob = new Blob([JSON.stringify(createProfile(currentLayout(), name), null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${name.replace(/[^\p{L}\p{N}-]+/gu, '-') || 'profile'}.json`
    link.click()
    URL.revokeObjectURL(url)
  }
  async function importFiles(event: Event) {
    const input = event.target as HTMLInputElement
    const names = profiles.value.map((profile) => profile.name)
    const imported: Profile[] = []
    const errors: string[] = []
    for (const file of Array.from(input.files || [])) {
      try {
        const parsed = parseProfile(await file.text())
        const name = uniqueProfileName(parsed.name || file.name.replace(/\.json$/i, ''), names)
        names.push(name)
        imported.push({ id: createProfileId(), name, layout: parsed.layout as ProfileLayout })
      } catch {
        errors.push(file.name)
      }
    }
    if (imported.length) {
      profiles.value = [...profiles.value, ...imported]
      save()
      select(imported[imported.length - 1]!.id)
    }
    message.value = errors.length
      ? t('Fichiers ignorés : {files}', { files: errors.join(', ') })
      : imported.length
        ? t('{count} profil(s) importé(s).', { count: imported.length })
        : ''
    input.value = ''
  }
  function deleteActive() {
    const profile = profiles.value.find((item) => item.id === activeProfileId.value)
    if (!profile) return
    profiles.value = profiles.value.filter((item) => item.id !== profile.id)
    save()
    resetToDefault()
    message.value = t('Profil « {name} » supprimé. Disposition par défaut restaurée.', { name: profile.name })
  }

  watch(
    [
      layout.widgetOrder,
      layout.hiddenWidgets,
      layout.actionOrder,
      layout.hiddenActions,
      layout.actionCategories,
      layout.actionProfileAdditions,
      layout.actionProfileRemovals,
      layout.collapsedCategories,
      layout.metricOrder,
      layout.hiddenMetrics,
    ],
    () => {
      if (!ready) return
      try {
        localStorage.setItem(keys.legacyLayout, JSON.stringify(currentLayout()))
        if (activeProfileId.value !== 'default') {
          profiles.value = profiles.value.map((profile) =>
            profile.id === activeProfileId.value ? { ...profile, layout: currentLayout() } : profile,
          )
          save()
        }
      } catch {
        message.value = t('Impossible d’enregistrer la disposition dans ce navigateur.')
      }
    },
  )

  onMounted(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(keys.library) || '[]')
      profiles.value = Array.isArray(saved)
        ? saved.filter(
            (item): item is Profile =>
              item &&
              typeof item.id === 'string' &&
              typeof item.name === 'string' &&
              item.layout &&
              typeof item.layout === 'object',
          )
        : []
      const id = localStorage.getItem(keys.active) || 'default'
      const active = profiles.value.find((profile) => profile.id === id)
      activeProfileId.value = active?.id || 'default'
      applyLayout(active?.layout || JSON.parse(localStorage.getItem(keys.legacyLayout) || '{}'))
    } catch {
      message.value = t('Impossible de lire les préférences enregistrées dans ce navigateur.')
    }
    ready = true
  })

  return {
    profiles,
    activeProfileId,
    message,
    select,
    createNew,
    renameActive,
    exportActive,
    importFiles,
    deleteActive,
    resetToDefault,
    resetAll,
  }
}
