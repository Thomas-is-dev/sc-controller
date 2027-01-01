import { onBeforeUnmount, reactive, ref } from 'vue'
import { language, t } from '../i18n'
import type { TriggerableAction } from '../types/actions'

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

function requestError(error: unknown, fallback: string) {
  if (typeof error === 'object' && error !== null && 'data' in error) {
    const data = error.data
    if (
      typeof data === 'object' &&
      data !== null &&
      'statusMessage' in data &&
      typeof data.statusMessage === 'string'
    ) {
      return t(data.statusMessage)
    }
  }
  return t(fallback)
}

/** Loads and triggers the game actions. */
export function useGameActions(
  getConnection: () => { status: string; address: string; password: string },
  onLoaded: (actions: TriggerableAction[]) => void,
) {
  const list = ref<TriggerableAction[]>([])
  const loaded = ref(false)
  const loading = ref(false)
  const error = ref('')
  const messages = reactive<Record<string, string>>({})
  const busy = reactive<Record<string, boolean>>({})
  const holdDurations = reactive<Record<string, number>>({})
  const messageTimers = new Map<string, ReturnType<typeof setTimeout>>()
  let controller: AbortController | null = null

  const credentials = () => {
    const { address, password } = getConnection()
    return { address: address.trim(), password }
  }

  function reset() {
    controller?.abort()
    controller = null
    list.value = []
    loaded.value = false
    loading.value = false
    error.value = ''
  }

  async function load() {
    if (getConnection().status !== 'connected' || loading.value) return
    controller?.abort()
    const active = new AbortController()
    controller = active
    loading.value = true
    error.value = ''
    try {
      const result = await $fetch<{ actions: TriggerableAction[] }>('/api/actions/list', {
        method: 'POST',
        headers: { 'X-App-Language': language.value },
        body: credentials(),
        signal: active.signal,
      })
      if (active.signal.aborted) return
      list.value = result.actions
      onLoaded(result.actions)
      loaded.value = true
    } catch (cause: unknown) {
      if (!active.signal.aborted) error.value = requestError(cause, 'Impossible de charger les actions.')
    } finally {
      if (controller === active) {
        loading.value = false
        controller = null
      }
    }
  }

  function clearMessage(actionName: string) {
    clearTimeout(messageTimers.get(actionName))
    messageTimers.delete(actionName)
    messages[actionName] = ''
  }

  function setMessage(actionName: string, message: string) {
    clearMessage(actionName)
    messages[actionName] = message
    messageTimers.set(
      actionName,
      setTimeout(() => clearMessage(actionName), 5000),
    )
  }

  async function run({ actionName, holdable }: TriggerableAction) {
    if (getConnection().status !== 'connected' || busy[actionName]) return
    const holdMs = holdable ? holdDurations[actionName] || 0 : 0
    if (!Number.isInteger(holdMs) || holdMs < 0 || holdMs > 10000) {
      setMessage(actionName, t('La durée doit être comprise entre 0 et 10 000 ms.'))
      return
    }
    busy[actionName] = true
    clearMessage(actionName)
    try {
      const result = await $fetch<{ status: number; message: string }>('/api/actions/trigger', {
        method: 'POST',
        headers: { 'X-App-Language': language.value },
        body: { ...credentials(), actionName, holdMs },
      })
      setMessage(
        actionName,
        `${t(statusLabels[result.status] || 'Statut inconnu.')}${result.message ? ` ${result.message}` : ''}`,
      )
    } catch (cause: unknown) {
      setMessage(actionName, requestError(cause, 'Impossible d’envoyer cette action.'))
    } finally {
      busy[actionName] = false
    }
  }

  onBeforeUnmount(() => {
    for (const timer of messageTimers.values()) clearTimeout(timer)
    messageTimers.clear()
  })

  return reactive({ list, loaded, loading, error, messages, busy, holdDurations, load, reset, run })
}
