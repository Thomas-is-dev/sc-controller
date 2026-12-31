<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import ActionsDashboard from './components/ActionsDashboard.vue'
import AppHeader from './components/AppHeader.vue'
import ConnectionPanel from './components/ConnectionPanel.vue'
import ProfileToolbar from './components/ProfileToolbar.vue'
import TelemetryDashboard from './components/TelemetryDashboard.vue'
import type { TelemetryFrame } from './types/telemetry'
import { useWakeLock } from './composables/useWakeLock'
import { useProfiles } from './composables/useProfiles'
import { useTelemetryConnection } from './composables/useTelemetryConnection'
import { matchesActionSearch } from './utils/action-labels.mjs'
import { actionCategory as getActionCategory, moveAction, originalActionCategory } from './utils/action-layout.mjs'
import { config } from './composables/config'

const configRuntime = useRuntimeConfig()

const storageKey = 'sc-controller-passphrase'
const sessionKey = 'sc-controller-session'
const language = ref<'fr' | 'en'>('en')
const address = ref(configRuntime.public.SC_IP + ':' + configRuntime.public.SC_PORT)
const password = ref(configRuntime.public.SC_PASSPHRASE)
const remember = ref(true)
const showPassword = ref(false)

const labels = computed(() =>
  language.value === 'fr'
    ? {
        disconnect: 'Déconnexion',
        connect: 'Se connecter',
        telemetry: 'Télémétrie',
        actions: 'Actions',
        personalize: 'Personnaliser',
        done: 'Terminer',
        connected: 'En direct',
        disconnected: 'Déconnecté',
        connecting: 'Connexion…',
        stale: 'Aucune donnée récente',
      }
    : {
        disconnect: 'Disconnect',
        connect: 'Connect',
        telemetry: 'Telemetry',
        actions: 'Actions',
        personalize: 'Customize',
        done: 'Done',
        connected: 'Live',
        disconnected: 'Disconnected',
        connecting: 'Connecting…',
        stale: 'No recent data',
      },
)

type TriggerableAction = { actionName: string; category: string; holdable: boolean }
type LayoutKind = 'widgets' | 'actions'
type ActionProfile = 'mining' | 'salvage' | 'pilot' | 'gunner' | 'foot' | 'ship' | 'social' | 'emotes' | 'debug'
type UserProfile = Exclude<ActionProfile, 'debug'>

const telemetryWidgetIds = [
  'game-session',
  'game-debug',
  'vehicle-info',
  'flight-instruments',
  'vehicle-fuel',
  'vehicle-boost',
  'vehicle-shields',
  'vehicle-quantum',
  'vehicle-annunciators',
  'vehicle-ifcs',
  'vehicle-power',
  'vehicle-weapons',
  'g-meter-hybrid',
  'actor-vitals',
  'actor-status',
  'pilot-law',
  'actor-contract',
  'force-feedback',
  'environment',
  'turret',
  'events',
]

const mainTabs = [
  { id: 'telemetry', icon: '▫', label: 'Télém.' },
  { id: 'actions', icon: '⌘', label: 'Actions' },
  { id: 'hybrid', icon: '⚡', label: 'Hybrid' },
  { id: 'mining', icon: '⛏', label: 'Mining' },
] as const

/**
 * List of available action profiles with their labels
 */
const actionProfiles: { id: UserProfile; label: string }[] = [
  { id: 'pilot', label: 'Pilot' },
  { id: 'ship', label: 'Ship' },
  { id: 'foot', label: 'Foot' },
  { id: 'gunner', label: 'Gunner' },
  { id: 'salvage', label: 'Salvage' },
  { id: 'mining', label: 'Mining' },
  { id: 'social', label: 'Social' },
  { id: 'emotes', label: 'Emotes' },
]
const defaultActionProfileOrder = actionProfiles.map((profile) => profile.id)

/**
 * Mapping of user profiles to relevant search terms for filtering actions
 */
const profileTerms: Record<UserProfile, string[]> = {
  // Vol et navigation
  pilot: [
    'v_flightready',
    'v_set_flight_mode',
    'v_set_quantum_mode',
    'v_set_scan_mode',
    'v_set_refuel_mode',
    'v_operator_mode_cycle_back',
    'v_operator_mode_cycle_forward',
    'v_master_mode_cycle',
    'v_master_mode_set_nav',
    'v_master_mode_set_scm',
    'v_toggle_qdrive_engagement',
    'v_atc_request',
    'v_atc_loading_area_request',
    'v_toggle_docking_request',
    'v_toggle_landing_system',
    'v_deploy_landing_system',
    'v_retract_landing_system',
    'v_flight_advanced_hud_toggle',
    'v_ifcs_toggle_gforce_safety',
    'v_ifcs_command_toggle',
    'v_ifcs_core_toggle',
    'v_ifcs_gravity_compensation_toggle',
    'v_ifcs_proximity_assist_toggle',
    'v_ifcs_reset_gmeter_max',
    'v_ifcs_speed_limiter_toggle',
    'v_ifcs_speed_limiter_down',
    'v_ifcs_speed_limiter_up',
    'v_ifcs_stability_toggle',
    'v_ifcs_toggle_esp',
    'v_ifcs_vector_decoupling_toggle',
    'v_ifcs_wind_compensation_toggle',
    'v_ifcs_throttle_swap_mode',
    'v_ifcs_throttle_set_sticky',
    'v_ifcs_throttle_set_normal',
    'v_transform_cycle',
    'v_transform_deploy',
    'v_transform_retract',
    'v_vtol_toggle',
    'v_invoke_ping',
    'v_scanning_trigger_scan',
    'v_inc_scan_focus_level',
    'v_dec_scan_focus_level',
  ],
  // Systèmes du vaisseau
  ship: [
    'v_lights',
    'v_close_all_doors',
    'v_lock_all_doors',
    'v_lock_all_ports',
    'v_open_all_doors',
    'v_toggle_all_doorlocks',
    'v_toggle_all_doors',
    'v_unlock_all_doors',
    'v_toggle_all_portlocks',
    'v_eject',
    'v_emergency_exit',
    'v_self_destruct',
    'v_light_amplification_toggle',
    'v_power_toggle',
    'v_power_toggle_shields',
    'v_power_toggle_thrusters',
    'v_power_toggle_weapons',
    'v_target_hail',
  ],
  gunner: [
    'v_set_guns_mode',
    'v_enter_remote_turret_1',
    'v_enter_remote_turret_2',
    'v_enter_remote_turret_3',
    'v_weapon_gimbals_state_toggle',
    'v_weapon_pip_combination_type_set_combined_weapon_group',
    'v_weapon_pip_combination_type_set_single',
    'v_weapon_pip_combination_type_toggle',
    'v_weapon_pip_fade_toggle',
    'v_weapon_pip_prec_line_toggle',
    'v_weapon_pip_set_lag',
    'v_weapon_pip_set_lead',
    'v_weapon_pip_toggle_lead_lag',
    'v_weapon_staggered_fire_toggle',
    'v_weapon_ui_scale_toggle',
  ],
  mining: [
    'v_set_mining_mode',
    'v_set_guns_mode',
    'v_toggle_mining_laser_type',
    'v_mining_use_consumable1',
    'v_mining_use_consumable2',
    'v_mining_use_consumable3',
    'v_mining_use_permanent_modifier',
    'v_jettison_volatile_cargo',
    'v_toggle_all_portlocks'
  ],
  salvage: [
    'v_set_salvage_mode',
    'v_set_guns_mode',
    'v_salvage_toggle_gimbal_mode',
    'v_salvage_reset_gimbal',
    'v_salvage_increase_beam_spacing',
    'v_salvage_decrease_beam_spacing',
    'v_salvage_toggle_beam_spacing_axis',
    'v_salvage_focus_all_heads',
    'v_salvage_focus_left',
    'v_salvage_focus_right',
    'v_salvage_focus_fracture',
    'v_salvage_focus_disintegrate',
    'v_salvage_cycle_modifiers_focused',
    'v_salvage_cycle_modifiers_left',
    'v_salvage_cycle_modifiers_right',
    'v_salvage_cycle_modifiers_structural',
    'tractor_beam_vehicle_increase_distance',
    'tractor_beam_vehicle_decrease_distance',
    'v_toggle_all_portlocks'
  ],
  foot: ['mobiglas', 'toggleEquipHelmet', 'toggle_flashlight', 'v_starmap', 'visor_wipe', 'pc_pit_inventory'],
  social: [
    'foip_cyclechannel',
    'foip_viewownplayer',
    'headtrack_enabled',
    'headtrack_recenter_device',
    'hmd_recenter',
    'hmd_theater_mode_toggle',
    'hmd_toggle',
  ],
  emotes: ['emote'],
}

const connection = ref<'disconnected' | 'connecting' | 'connected' | 'stale'>('disconnected')
const isConnecting = computed(() => connection.value === 'connecting')
const showConnectionScreen = computed(() => connection.value === 'disconnected' || isConnecting.value)
const frame = ref<TelemetryFrame | null>(null)
const errorMessage = ref('')
const storageMessage = ref('')
const lastFrameAt = ref<number | null>(null)
const tab = ref<'telemetry' | 'actions' | 'hybrid' | 'mining' | 'options'>('telemetry')

const telemetryFilter = ref<'all' | 'available' | 'unavailable'>('all')
const customizing = ref(false)
const widgetOrder = ref(telemetryWidgetIds)
const hiddenWidgets = ref<string[]>([])
const actionOrder = ref<string[]>([])
const hiddenActions = ref<string[]>([])
const actionCategories = ref<Record<string, string>>({})
const collapsedCategories = ref<string[]>([])
const metricOrder = ref<Record<string, string[]>>({})
const hiddenMetrics = ref<Record<string, string[]>>({})
const actions = ref<TriggerableAction[]>([])
const actionProfile = ref<ActionProfile>('pilot')
const lastActionProfile = ref<UserProfile>('pilot')
const actionProfileColors = ref<Record<UserProfile, string>>({
  pilot: '#3974bd',
  ship: '#805bb0',
  gunner: '#d9534f',
  mining: '#bd8b35',
  salvage: '#4c91a6',
  foot: '#65905a',
  social: '#b4557c',
  emotes: '#bb72a9',
})
const actionProfileOrder = ref<UserProfile[]>([...defaultActionProfileOrder])
const draggedActionProfile = ref<UserProfile | null>(null)
let profileTouchTimer: ReturnType<typeof setTimeout> | undefined
const debugMode = ref(false)
const actionSearch = ref('')
const aboutOpen = ref(false)
const actionsLoaded = ref(false)
const actionsLoading = ref(false)
const actionError = ref('')
const actionMessages = reactive<Record<string, string>>({})
const actionMessageTimers = new Map<string, ReturnType<typeof setTimeout>>()
const actionBusy = reactive<Record<string, boolean>>({})
const holdDurations = reactive<Record<string, number>>({})
const eventHistory = ref<{ type: number; time: string }[]>([])

const {
  profiles,
  activeProfileId,
  message: profileMessage,
  select: selectProfile,
  exportActive: exportProfile,
  createNew: createProfile,
  renameActive: renameProfile,
  importFiles: importProfiles,
  deleteActive: deleteActiveProfile,
  resetToDefault,
} = useProfiles(
  {
    library: 'sc-controller-profiles',
    active: 'sc-controller-active-profile',
    legacyLayout: 'sc-controller-legacy-layout',
  },
  telemetryWidgetIds,
  {
    widgetOrder,
    hiddenWidgets,
    actionOrder,
    hiddenActions,
    actionCategories,
    collapsedCategories,
    metricOrder,
    hiddenMetrics,
  },
)

const activeProfileName = computed(
  () => profiles.value.find((profile) => profile.id === activeProfileId.value)?.name || '',
)
let dragged: { kind: LayoutKind; id: string } | null = null
let actionsController: AbortController | null = null
let staleTimer: ReturnType<typeof setInterval> | undefined
const statusText = computed(() => labels.value[connection.value])

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* Valeur gardée en mémoire. */
  }
}

const actionCategory = (action: TriggerableAction) => getActionCategory(action, actionCategories.value)

// function actionMatchesProfileFor(action: TriggerableAction, profile: ActionProfile) {
//   if (profile === 'debug') return false
//   const name = `${action.actionName} ${actionCategory(action)}`
//     .toLocaleLowerCase('fr-FR')
//     .replace(/[^\p{L}\p{N}]+/gu, ' ')
//   if (profile === 'emotes') return name.split(' ').includes('emote')
//   if (name.split(' ').includes('emote')) return false
//   if (profile === 'social' && /(?:remote )?turret/.test(name)) return false
//   if (profile === 'foot' && name.includes('tractor beam')) return false
//   const searchable = ` ${name} `
//   return profileTerms[profile].some((term) => searchable.includes(` ${term} `))
// }

function actionMatchesProfileFor(action: TriggerableAction, profile: ActionProfile) {
  if (profile === 'debug') return false
  if (profile === 'emotes') return action.actionName.startsWith('emote_')
  return profileTerms[profile].includes(action.actionName)
}

const filteredActions = computed(() => {
  const byName = new Map(actions.value.map((action) => [action.actionName, action]))
  const known = new Set(actionOrder.value)
  const ordered = [
    ...actionOrder.value.map((id) => byName.get(id)).filter((action): action is TriggerableAction => !!action),
    ...actions.value.filter((action) => !known.has(action.actionName)),
  ]
  return ordered.filter(
    (action) =>
      (customizing.value || !hiddenActions.value.includes(action.actionName)) &&
      (matchesActionSearch(action.actionName, actionCategory(action), actionSearch.value) ||
        matchesActionSearch(action.actionName, originalActionCategory(action), actionSearch.value)),
  )
})

const profileActions = computed(() =>
  debugMode.value ? [] : filteredActions.value.filter((action) => actionMatchesProfileFor(action, actionProfile.value)),
)

const actionGroups = computed(() => {
  if (!debugMode.value) return []
  const groups = new Map<string, TriggerableAction[]>()
  for (const action of filteredActions.value) {
    const category = actionCategory(action)
    groups.set(category, [...(groups.get(category) ?? []), action])
  }
  return [...groups]
    .sort(([first], [second]) => first.localeCompare(second, 'fr'))
    .map(([category, items]) => ({ category, items }))
})

const arrangedActions = computed(() => actionGroups.value.flatMap((group) => group.items))

const profileGridStyle = computed(() => {
  const count = profileActions.value.length
  const columns = Math.max(1, Math.ceil(Math.sqrt(count)))
  return { '--profile-columns': String(columns), '--profile-rows': String(Math.max(1, Math.ceil(count / columns))) }
})

const orderedProfiles = computed(() =>
  actionProfileOrder.value.flatMap((id) => actionProfiles.find((profile) => profile.id === id) ?? []),
)

function updateActionProfileColor(profile: UserProfile, color: string) {
  actionProfileColors.value = { ...actionProfileColors.value, [profile]: color }
  save('sc-controller-action-profile-colors', JSON.stringify(actionProfileColors.value))
}

function selectActionProfile(profile: ActionProfile) {
  actionProfile.value = profile
  debugMode.value = false
  if (profile === 'debug') return
  lastActionProfile.value = profile
  save('sc-controller-last-action-profile', profile)
}

function setActionProfileOrder(order: UserProfile[]) {
  actionProfileOrder.value = order
  save('sc-controller-action-profile-order', JSON.stringify(order))
}

function reorderActionProfile(target: UserProfile) {
  const source = draggedActionProfile.value
  draggedActionProfile.value = null
  if (!source || source === target) return
  const order = [...actionProfileOrder.value]
  const from = order.indexOf(source)
  const to = order.indexOf(target)
  if (from < 0 || to < 0) return
  order.splice(from, 1)
  order.splice(to, 0, source)
  setActionProfileOrder(order)
}

function restoreActionProfileOrder() {
  setActionProfileOrder([...defaultActionProfileOrder])
}

function editActiveProfileLayout() {
  tab.value = 'telemetry'
  customizing.value = true
}

function beginProfileTouchDrag(profile: UserProfile, event: TouchEvent) {
  if (profileTouchTimer) clearTimeout(profileTouchTimer)
  profileTouchTimer = setTimeout(() => {
    draggedActionProfile.value = profile
    const touch = event.touches[0]
    const element = touch
      ? document.elementFromPoint(touch.clientX, touch.clientY)?.closest<HTMLElement>('[data-action-profile]')
      : null
    element?.classList.add('touch-dragging')
  }, 350)
}

function handleProfileTouchMove(event: TouchEvent) {
  if (!draggedActionProfile.value) return
  const touch = event.touches[0]
  if (!touch) return
  const target = window.document
    .elementFromPoint(touch.clientX, touch.clientY)
    ?.closest<HTMLElement>('[data-action-profile]')
  const targetProfile = target?.dataset.actionProfile
  if (targetProfile) reorderActionProfile(targetProfile as UserProfile)
}

function endProfileTouchDrag() {
  if (profileTouchTimer) clearTimeout(profileTouchTimer)
  profileTouchTimer = undefined
  draggedActionProfile.value = null
}

watch(debugMode, (enabled) => {
  if (enabled) actionProfile.value = 'debug'
  else if (actionProfile.value === 'debug') actionProfile.value = lastActionProfile.value
})

const { enabled: keepScreenAwake, supported: wakeLockSupported, unavailableReason: wakeLockMessage } = useWakeLock()
const { connect, disconnect, forgetPassword, updateRemember, saveSession } = useTelemetryConnection({
  storageKey,
  sessionKey,
  address,
  password,
  remember,
  tab,
  connection,
  frame,
  errorMessage,
  storageMessage,
  lastFrameAt,
  eventHistory,
  resetActions,
})

function resetActions() {
  actionsController?.abort()
  actionsController = null
  actions.value = []
  actionsLoaded.value = false
  actionsLoading.value = false
  actionError.value = ''
}

async function loadActions() {
  if (connection.value !== 'connected' || actionsLoading.value) return
  actionsController?.abort()
  const active = new AbortController()
  actionsController = active
  actionsLoading.value = true
  actionError.value = ''
  try {
    const result = await $fetch<{ actions: TriggerableAction[] }>('/api/actions/list', {
      method: 'POST',
      body: { address: address.value.trim(), password: password.value },
      signal: active.signal,
    })
    if (active.signal.aborted) return
    actions.value = result.actions
    const known = new Set(actionOrder.value)
    actionOrder.value = [
      ...actionOrder.value,
      ...result.actions.map((action) => action.actionName).filter((id) => !known.has(id)),
    ]
    actionsLoaded.value = true
  } catch (error: unknown) {
    if (!active.signal.aborted) actionError.value = requestError(error, 'Impossible de charger les actions.')
  } finally {
    if (actionsController === active) {
      actionsLoading.value = false
      actionsController = null
    }
  }
}

function requestError(error: unknown, fallback: string) {
  if (typeof error === 'object' && error !== null && 'data' in error) {
    const data = error.data
    if (
      typeof data === 'object' &&
      data !== null &&
      'statusMessage' in data &&
      typeof data.statusMessage === 'string'
    ) {
      return data.statusMessage
    }
  }
  return fallback
}

const statusLabels: Record<number, string> = {
  0: 'Statut inconnu.',
  1: 'Action envoyée.',
  2: 'Action inconnue.',
  3: 'Commande inactive dans ce contexte.',
  4: 'Action trop récente ou maintien déjà actif.',
  5: 'Échec de l’action.',
  6: 'Maintien non autorisé.',
  7: 'Action bloquée par le jeu.',
}

async function runAction(action: TriggerableAction) {
  if (connection.value !== 'connected' || actionBusy[action.actionName]) return
  const holdMs = action.holdable ? holdDurations[action.actionName] || 0 : 0
  if (!Number.isInteger(holdMs) || holdMs < 0 || holdMs > 10000) {
    setActionMessage(action.actionName, 'La durée doit être comprise entre 0 et 10 000 ms.')
    return
  }
  actionBusy[action.actionName] = true
  clearActionMessage(action.actionName)
  try {
    const result = await $fetch<{ status: number; message: string }>('/api/actions/trigger', {
      method: 'POST',
      body: { address: address.value.trim(), password: password.value, actionName: action.actionName, holdMs },
    })
    setActionMessage(
      action.actionName,
      `${statusLabels[result.status] || 'Statut inconnu.'}${result.message ? ` ${result.message}` : ''}`,
    )
  } catch (error: unknown) {
    setActionMessage(action.actionName, requestError(error, 'Impossible d’envoyer cette action.'))
  } finally {
    actionBusy[action.actionName] = false
  }
}

function clearActionMessage(actionName: string) {
  const timer = actionMessageTimers.get(actionName)
  if (timer) clearTimeout(timer)
  actionMessageTimers.delete(actionName)
  actionMessages[actionName] = ''
}

function setActionMessage(actionName: string, message: string) {
  clearActionMessage(actionName)
  actionMessages[actionName] = message
  actionMessageTimers.set(
    actionName,
    setTimeout(() => clearActionMessage(actionName), 5000),
  )
}

function setHidden(kind: LayoutKind, id: string, hidden: boolean) {
  const target = kind === 'widgets' ? hiddenWidgets : hiddenActions
  target.value = hidden ? [...new Set([...target.value, id])] : target.value.filter((item) => item !== id)
}

function moveItem(kind: LayoutKind, id: string, targetId: string) {
  if (kind === 'actions') {
    const source = actions.value.find((action) => action.actionName === id)
    const target = actions.value.find((action) => action.actionName === targetId)
    if (!source || !target) return
    const result = moveAction(actionOrder.value, source, target, actionCategories.value)
    actionOrder.value = result.order
    actionCategories.value = result.overrides
    return
  }
  const from = widgetOrder.value.indexOf(id)
  const to = widgetOrder.value.indexOf(targetId)
  if (from < 0 || to < 0 || from === to) return
  const updated = [...widgetOrder.value]
  updated.splice(from, 1)
  updated.splice(to, 0, id)
  widgetOrder.value = updated
}

function moveBy(kind: LayoutKind, id: string, offset: number) {
  const current = arrangedActions.value.find((action) => action.actionName === id)
  const order =
    kind === 'widgets'
      ? widgetOrder.value.filter((widgetId) => !hiddenWidgets.value.includes(widgetId) || customizing.value)
      : arrangedActions.value
          .filter((action) => current && actionCategory(action) === actionCategory(current))
          .map((item) => item.actionName)
  const target = order[order.indexOf(id) + offset]
  if (target) moveItem(kind, id, target)
}

function startDrag(event: DragEvent, kind: LayoutKind, id: string) {
  if (!customizing.value || !event.dataTransfer) return
  dragged = { kind, id }
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('text/plain', id)
}

function dropItem(kind: LayoutKind, id: string) {
  if (customizing.value && dragged?.kind === kind) moveItem(kind, dragged.id, id)
  dragged = null
}

function dropOnCategory(category: string) {
  if (customizing.value && dragged?.kind === 'actions') {
    const group = actionGroups.value.find((item) => item.category === category)
    const target = group?.items[group.items.length - 1]
    if (target) moveItem('actions', dragged.id, target.actionName)
  }
  dragged = null
}

function restoreActionCategory(action: TriggerableAction) {
  const updated = { ...actionCategories.value }
  delete updated[action.actionName]
  actionCategories.value = updated
}

function toggleCategory(category: string) {
  collapsedCategories.value = collapsedCategories.value.includes(category)
    ? collapsedCategories.value.filter((item) => item !== category)
    : [...collapsedCategories.value, category]
}

watch([tab, connection], () => {
  if (tab.value === 'actions' && connection.value === 'connected' && !actionsLoaded.value && !actionsLoading.value) {
    loadActions()
  }
})

watch(tab, () => {
  if (connection.value === 'connected' || connection.value === 'stale') saveSession()
})

function restorePreferences() {
  try {
    const colors = JSON.parse(localStorage.getItem('sc-controller-action-profile-colors') || '{}')
    if (colors && typeof colors === 'object') {
      actionProfileColors.value = {
        ...actionProfileColors.value,
        ...Object.fromEntries(
          Object.entries(colors).filter(
            ([key, value]) =>
              key in actionProfileColors.value && typeof value === 'string' && /^#[\da-f]{6}$/i.test(value),
          ),
        ),
      }
    }

    const order = JSON.parse(localStorage.getItem('sc-controller-action-profile-order') || 'null')
    if (Array.isArray(order)) {
      const valid = order.filter((id): id is UserProfile => defaultActionProfileOrder.includes(id))
      actionProfileOrder.value = [...new Set([...valid, ...defaultActionProfileOrder])]
    }

    const last = localStorage.getItem('sc-controller-last-action-profile') as UserProfile
    lastActionProfile.value = defaultActionProfileOrder.includes(last) ? last : actionProfileOrder.value[0] || 'pilot'
    actionProfile.value = lastActionProfile.value
  } catch {
    /* Préférences illisibles : les valeurs par défaut sont conservées. */
  }
}

function restoreSession() {
  try {
    password.value = localStorage.getItem(storageKey) || password.value
  } catch {
    storageMessage.value = 'Impossible de lire la phrase secrète enregistrée dans ce navigateur.'
  }

  try {
    const session = JSON.parse(sessionStorage.getItem(sessionKey) || 'null')
    if (session && typeof session.address === 'string' && typeof session.password === 'string' && session.password) {
      address.value = session.address
      password.value = session.password
      remember.value = session.remember !== false
      tab.value = session.tab === 'actions' ? 'actions' : 'telemetry'
      connect(true)
    }
  } catch {
    storageMessage.value = 'Impossible de restaurer la session de cet onglet.'
  }
}

onMounted(() => {
  language.value = window.navigator.languages?.[0]?.startsWith('fr') ? 'fr' : 'en'
  restorePreferences()
  restoreSession()
  staleTimer = setInterval(() => {
    if (connection.value === 'connected' && lastFrameAt.value && Date.now() - lastFrameAt.value > 10000) {
      connection.value = 'stale'
    }
  }, 1000)
})

onBeforeUnmount(() => {
  disconnect(false)
  clearInterval(staleTimer)
  for (const timer of actionMessageTimers.values()) clearTimeout(timer)
  actionMessageTimers.clear()
})
</script>

<template>
  <div class="app-stage">
    <div class="preview-canvas">
      <div class="app" :class="{ 'connection-screen': showConnectionScreen }">
        <main>
          <template v-if="showConnectionScreen">
            <h1 class="connection-project-title">{{ config.title }}</h1>
            <ConnectionPanel
              :connecting="isConnecting"
              :address="address"
              :password="password"
              :remember="remember"
              :show-password="showPassword"
              @connect="connect()"
              @forget="forgetPassword"
              @update-address="address = $event"
              @update-password="password = $event"
              @update-remember="((remember = $event), updateRemember())"
              @toggle-password="showPassword = !showPassword"
            />
          </template>

          <p v-if="storageMessage" class="message warning" role="alert">{{ storageMessage }}</p>
          <p v-if="errorMessage" class="message error" role="alert">{{ errorMessage }}</p>

          <div
            v-if="!showConnectionScreen"
            class="workspace"
            :class="{ 'actions-workspace': tab === 'actions' }"
            :style="tab === 'actions' ? profileGridStyle : undefined"
          >
            <nav class="sidebar" aria-label="Navigation principale">
              <div class="sidebar-top">
                <AppHeader :language="language" />
                <span class="sidebar-status" :class="connection">
                  <span class="status-dot" />
                  {{ statusText }}
                </span>
                <select
                  v-model="language"
                  class="sidebar-language"
                  :aria-label="language === 'fr' ? 'Langue' : 'Language'"
                >
                  <option value="fr">FR</option>
                  <option value="en">EN</option>
                </select>
              </div>

              <span class="sidebar-caption">MENU</span>
              <button
                v-for="item in mainTabs"
                :key="item.id"
                type="button"
                :class="{ selected: tab === item.id }"
                :aria-current="tab === item.id ? 'page' : undefined"
                @click="tab = item.id"
              >
                <span class="nav-icon" aria-hidden="true">{{ item.icon }}</span>
                <span class="sidebar-label">{{ item.label }}</span>
              </button>

              <div class="sidebar-top"></div>

              <button
                type="button"
                :class="{ selected: tab === 'options' }"
                :aria-current="tab === 'options' ? 'page' : undefined"
                @click="tab = 'options'"
              >
                <span class="nav-icon" aria-hidden="true">⚙</span>
                <span class="sidebar-label">Options</span>
              </button>
              <button
                v-if="tab !== 'options'"
                type="button"
                class="sidebar-customize"
                :aria-label="customizing ? labels.done : labels.personalize"
                :aria-pressed="customizing"
                @click="customizing = !customizing"
              >
                {{ customizing ? 'Terminé' : 'Éditer' }}
              </button>
              <div class="sidebar-bottom">
                <button type="button" class="sidebar-bottom-button" @click="aboutOpen = true">
                  <span aria-hidden="true">ⓘ</span>
                  <span>À propos</span>
                </button>
                <button type="button" class="sidebar-bottom-button logout-button" @click="disconnect()">
                  <span aria-hidden="true">↪</span>
                  <span>Déconnexion</span>
                </button>
              </div>
            </nav>

            <div class="workspace-content">
              <template v-if="tab === 'telemetry'">
                <p v-if="customizing" class="hint">
                  Glissez les cartes ou leurs valeurs pour les réorganiser ou utilisez les flèches.
                </p>
                <TelemetryDashboard
                  v-model:filter="telemetryFilter"
                  v-model:widget-order="widgetOrder"
                  v-model:hidden-widgets="hiddenWidgets"
                  v-model:metric-order="metricOrder"
                  v-model:hidden-metrics="hiddenMetrics"
                  :frame="frame"
                  :event-history="eventHistory"
                  :customizing="customizing"
                />
              </template>
              <ActionsDashboard
                v-else-if="tab === 'actions'"
                v-model:search="actionSearch"
                :connection="connection"
                :actions="debugMode ? actions : profileActions"
                :groups="actionGroups"
                :loaded="actionsLoaded"
                :loading="actionsLoading"
                :error="actionError"
                :customizing="customizing"
                :hidden-actions="hiddenActions"
                :action-categories="actionCategories"
                :collapsed-categories="collapsedCategories"
                :action-busy="actionBusy"
                :action-messages="actionMessages"
                :hold-durations="holdDurations"
                :debug-mode="debugMode"
                @debug-mode="debugMode = $event"
                @refresh="loadActions"
                @toggle-category="toggleCategory"
                @drop-category="(_event, category) => dropOnCategory(category)"
                @start-drag="(event, actionName) => startDrag(event, 'actions', actionName)"
                @end-drag="dragged = null"
                @drop-action="(_event, actionName) => dropItem('actions', actionName)"
                @set-visible="(actionName, visible) => setHidden('actions', actionName, !visible)"
                @move="(actionName, offset) => moveBy('actions', actionName, offset)"
                @restore-category="restoreActionCategory"
                @hold-duration="(actionName, value) => (holdDurations[actionName] = value)"
                @run="runAction"
              />
              <section v-else-if="tab === 'options'" class="options-view">
                <div class="options-heading">
                  <span class="options-kicker">PRÉFÉRENCES</span>
                  <h2>Options</h2>
                  <p>Gérez vos profils, leurs couleurs et le comportement de l’application.</p>
                </div>
                <ProfileToolbar
                  :profiles="profiles"
                  :active-profile-id="activeProfileId"
                  :active-profile-name="activeProfileName"
                  :wake-lock-supported="wakeLockSupported"
                  :keep-screen-awake="keepScreenAwake"
                  :wake-lock-message="wakeLockMessage || ''"
                  :profile-message="profileMessage"
                  @select="selectProfile"
                  @create="createProfile"
                  @rename="renameProfile"
                  @edit="editActiveProfileLayout"
                  @import="importProfiles"
                  @export="exportProfile"
                  @delete="deleteActiveProfile"
                  @reset="resetToDefault"
                  @update:keep-screen-awake="keepScreenAwake = $event"
                />
                <div class="action-color-settings">
                  <h3>Couleurs des profils d’actions</h3>
                  <button type="button" class="secondary" @click="restoreActionProfileOrder">
                    Rétablir l’ordre des profils
                  </button>
                  <div v-for="profile in actionProfiles" :key="profile.id" class="action-color-row">
                    <span
                      class="action-profile-swatch"
                      :style="{ '--profile-color': actionProfileColors[profile.id] }"
                    ></span>
                    <span>{{ profile.label }}</span>
                    <input
                      type="color"
                      :value="actionProfileColors[profile.id]"
                      :aria-label="`Couleur du profil ${profile.label}`"
                      @change="updateActionProfileColor(profile.id, ($event.target as HTMLInputElement).value)"
                    />
                  </div>
                </div>
              </section>
            </div>

            <nav v-if="tab === 'actions'" class="action-profile-rail" aria-label="Profils d’actions">
              <span class="sidebar-caption">PROFILS</span>
              <button
                v-for="profile in orderedProfiles"
                :key="profile.id"
                type="button"
                class="action-profile-button"
                :class="{ selected: actionProfile === profile.id }"
                :style="{ '--profile-color': actionProfileColors[profile.id] }"
                :aria-pressed="actionProfile === profile.id"
                draggable="true"
                :data-action-profile="profile.id"
                @dragstart="draggedActionProfile = profile.id"
                @dragend="draggedActionProfile = null"
                @dragover.prevent
                @drop.prevent="reorderActionProfile(profile.id)"
                @click="draggedActionProfile ? reorderActionProfile(profile.id) : selectActionProfile(profile.id)"
                @touchstart.passive="beginProfileTouchDrag(profile.id, $event)"
                @touchmove.passive="handleProfileTouchMove"
                @touchend="endProfileTouchDrag"
                @touchcancel="endProfileTouchDrag"
              >
                <span class="action-profile-swatch" aria-hidden="true"></span>
                <span>{{ profile.label }}</span>
              </button>

              <label class="debug-mode-toggle rail-debug-toggle">
                <input v-model="debugMode" type="checkbox" />
                <span>Mode debug</span>
              </label>
            </nav>

            <nav v-if="tab === 'hybrid'" class="hybrid" aria-label="Hybrid">
              <HybridDashboard />
            </nav>

            <nav v-if="tab === 'mining'" class="mining" aria-label="Mining">
              <MiningDashboard />
            </nav>
          </div>
        </main>

        <div v-if="aboutOpen" class="about-backdrop" @click.self="aboutOpen = false" @keydown.esc="aboutOpen = false">
          <section class="about-dialog card" role="dialog" aria-modal="true" aria-labelledby="about-title">
            <button type="button" class="about-close" aria-label="Fermer" @click="aboutOpen = false">×</button>
            <span class="options-kicker">{{ config.title }}</span>
            <h2 id="about-title">À propos</h2>
            <p>{{ config.title }} · Projet communautaire non officiel</p>
            <p>Les données restent sur cet appareil et le jeu local.</p>
            <button type="button" class="secondary" @click="aboutOpen = false">Fermer</button>
          </section>
        </div>
      </div>
    </div>
  </div>
</template>
