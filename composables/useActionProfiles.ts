import { computed, onMounted, reactive, ref } from 'vue'
import { actionProfiles, type ActionProfileId } from '../config/action-profiles'
import { t } from '../i18n'

const keys = {
  colors: 'action-profile-colors',
  order: 'action-profile-order',
  last: 'last-action-profile',
  hidden: 'hidden-action-profiles',
}

const defaultOrder: ActionProfileId[] = actionProfiles.map((profile) => profile.id)
const defaultColors = () =>
  Object.fromEntries(actionProfiles.map((profile) => [profile.id, profile.color])) as Record<ActionProfileId, string>

/** Selected action profile, profile colors and order of the profile rail. */
export function useActionProfiles() {
  const selected = ref<ActionProfileId>('pilot')
  const debugMode = ref(false)
  const order = ref([...defaultOrder])
  const hidden = ref<ActionProfileId[]>([])
  const message = ref('')
  const colors = ref(defaultColors())
  const ordered = computed(() =>
    order.value.flatMap((id) =>
      hidden.value.includes(id) ? [] : (actionProfiles.find((profile) => profile.id === id) ?? []),
    ),
  )

  function save(key: string, value: string) {
    try {
      localStorage.setItem(key, value)
    } catch {
      message.value = t('Impossible d’enregistrer les profils d’actions dans ce navigateur.')
    }
  }

  function select(id: ActionProfileId) {
    if (!ordered.value.some((profile) => profile.id === id)) return
    message.value = ''
    selected.value = id
    debugMode.value = false
    save(keys.last, id)
  }

  function setColor(id: ActionProfileId, color: string) {
    message.value = ''
    colors.value = { ...colors.value, [id]: color }
    save(keys.colors, JSON.stringify(colors.value))
  }

  function setOrder(value: ActionProfileId[]) {
    message.value = ''
    order.value = value
    save(keys.order, JSON.stringify(value))
  }

  function reorder(source: ActionProfileId, target: ActionProfileId) {
    const next = [...order.value]
    const from = next.indexOf(source)
    const to = next.indexOf(target)
    if (from === to || from < 0 || to < 0) return
    next.splice(from, 1)
    next.splice(to, 0, source)
    setOrder(next)
  }

  function snapshot() {
    const previous = [...order.value]
    return () => setOrder(previous)
  }

  const restoreOrder = () => setOrder([...defaultOrder])

  function remove(id: ActionProfileId) {
    const visible = ordered.value.map((profile) => profile.id)
    const index = visible.indexOf(id)
    if (index < 0 || visible.length <= 1) return
    message.value = ''
    hidden.value = [...hidden.value, id]
    save(keys.hidden, JSON.stringify(hidden.value))
    if (selected.value === id) {
      selected.value = visible[index + 1] ?? visible[index - 1]!
      save(keys.last, selected.value)
    }
  }

  function restoreProfiles() {
    message.value = ''
    hidden.value = []
    save(keys.hidden, JSON.stringify(hidden.value))
  }

  function resetAll() {
    message.value = ''
    colors.value = defaultColors()
    order.value = [...defaultOrder]
    hidden.value = []
    selected.value = defaultOrder[0] ?? 'pilot'
    debugMode.value = false
    try {
      localStorage.setItem(keys.colors, JSON.stringify(colors.value))
      localStorage.setItem(keys.order, JSON.stringify(order.value))
      localStorage.setItem(keys.hidden, JSON.stringify(hidden.value))
      localStorage.setItem(keys.last, selected.value)
    } catch {
      message.value = t('Impossible d’enregistrer les profils d’actions dans ce navigateur.')
    }
  }

  onMounted(() => {
    try {
      const savedColors = JSON.parse(localStorage.getItem(keys.colors) || '{}')
      if (savedColors && typeof savedColors === 'object') {
        colors.value = {
          ...colors.value,
          ...Object.fromEntries(
            Object.entries(savedColors).filter(
              ([key, value]) => key in colors.value && typeof value === 'string' && /^#[\da-f]{6}$/i.test(value),
            ),
          ),
        }
      }

      const savedOrder = JSON.parse(localStorage.getItem(keys.order) || 'null')
      if (Array.isArray(savedOrder)) {
        const valid = savedOrder.filter((id): id is ActionProfileId => defaultOrder.includes(id))
        order.value = [...new Set([...valid, ...defaultOrder])]
      }

      const savedHidden = JSON.parse(localStorage.getItem(keys.hidden) || '[]')
      if (Array.isArray(savedHidden)) {
        const valid = [...new Set(savedHidden.filter((id): id is ActionProfileId => defaultOrder.includes(id)))]
        hidden.value = valid.length < defaultOrder.length ? valid : valid.filter((id) => id !== order.value[0])
      }

      const last = localStorage.getItem(keys.last) as ActionProfileId
      selected.value = ordered.value.some((profile) => profile.id === last) ? last : (ordered.value[0]?.id ?? 'pilot')
    } catch {
      /* Unreadable preferences: keep the defaults. */
    }
  })

  return reactive({
    selected,
    debugMode,
    colors,
    ordered,
    hidden,
    message,
    select,
    setColor,
    reorder,
    snapshot,
    restoreOrder,
    remove,
    restoreProfiles,
    resetAll,
  })
}
