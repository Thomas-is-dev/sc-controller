import { computed, onMounted, reactive, ref } from 'vue'
import { actionProfiles, type ActionProfileId } from '../config/action-profiles'

const keys = {
  colors: 'action-profile-colors',
  order: 'action-profile-order',
  last: 'last-action-profile',
}

const defaultOrder: ActionProfileId[] = actionProfiles.map((profile) => profile.id)

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* Storage unavailable: the value is only kept in memory. */
  }
}

/** Selected action profile, profile colors and order of the profile rail. */
export function useActionProfiles() {
  const selected = ref<ActionProfileId>('pilot')
  const debugMode = ref(false)
  const order = ref([...defaultOrder])
  const colors = ref(
    Object.fromEntries(actionProfiles.map((profile) => [profile.id, profile.color])) as Record<ActionProfileId, string>,
  )
  const ordered = computed(() => order.value.flatMap((id) => actionProfiles.find((profile) => profile.id === id) ?? []))

  function select(id: ActionProfileId) {
    selected.value = id
    debugMode.value = false
    save(keys.last, id)
  }

  function setColor(id: ActionProfileId, color: string) {
    colors.value = { ...colors.value, [id]: color }
    save(keys.colors, JSON.stringify(colors.value))
  }

  function setOrder(value: ActionProfileId[]) {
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

      const last = localStorage.getItem(keys.last) as ActionProfileId
      selected.value = defaultOrder.includes(last) ? last : order.value[0] || 'pilot'
    } catch {
      /* Unreadable preferences: keep the defaults. */
    }
  })

  return reactive({ selected, debugMode, colors, ordered, select, setColor, reorder, snapshot, restoreOrder })
}
