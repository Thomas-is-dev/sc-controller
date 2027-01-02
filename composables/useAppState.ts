import { inject, onMounted, provide, reactive, ref, type InjectionKey } from 'vue'
import { restoreLanguage } from '../i18n'
import { useActionBoard } from './useActionBoard'
import { useActionProfiles } from './useActionProfiles'
import { useCardDrag } from './useCardDrag'
import { useDashboardLayout } from './useDashboardLayout'
import { useGameActions } from './useGameActions'
import { useTelemetryConnection } from './useTelemetryConnection'
import { useWakeLock } from './useWakeLock'

function createAppState() {
  const { public: env } = useRuntimeConfig()
  const languageReady = ref(false)
  // Registered first: the language must be ready before the session is restored.
  onMounted(() => {
    restoreLanguage()
    languageReady.value = true
  })

  const layout = useDashboardLayout()
  const actionProfiles = useActionProfiles()
  const connection = useTelemetryConnection(
    { address: `${env.SC_IP}:${env.SC_PORT}`, password: String(env.SC_PASSPHRASE ?? '') },
    () => gameActions.reset(),
  )
  const gameActions = useGameActions(
    () => connection,
    (loaded) => {
      const known = new Set(layout.actionOrder)
      layout.actionOrder = [
        ...layout.actionOrder,
        ...loaded.map((action) => action.actionName).filter((id) => !known.has(id)),
      ]
    },
  )
  const board = useActionBoard(layout, gameActions, actionProfiles)
  const cardDrag = useCardDrag(board, {
    itemAttribute: 'data-action',
    resolveId: (id) => id,
    dropZone: { selector: '[data-remove-action]', drop: board.removeDroppedActions },
  })
  const wakeLock = reactive(useWakeLock())

  return reactive({ languageReady, connection, layout, actionProfiles, gameActions, board, cardDrag, wakeLock })
}

const key: InjectionKey<ReturnType<typeof createAppState>> = Symbol('app-state')

/** Call only once, from app.vue. */
export function provideAppState() {
  const state = createAppState()
  provide(key, state)
  return state
}

export function useAppState() {
  const state = inject(key)
  if (!state) throw new Error('provideAppState() doit être appelé dans app.vue.')
  return state
}
