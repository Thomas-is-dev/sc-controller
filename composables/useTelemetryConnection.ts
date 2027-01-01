import { onBeforeUnmount, onMounted, reactive, ref, watch, type Ref } from 'vue'
import { intlLocale, language, t } from '../i18n'
import type { TelemetryFrame } from '../types/telemetry'

type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'stale'
type EventEntry = { type: number; time: string }

const storageKey = 'passphrase'
const sessionKey = 'session'

export function useTelemetryConnection(
  defaults: { address: string; password: string },
  tab: Ref<string>,
  onReset: () => void,
) {
  const address = ref(defaults.address)
  const password = ref(defaults.password)
  const remember = ref(true)
  const showPassword = ref(false)
  const status = ref<ConnectionStatus>('disconnected')
  const frame = ref<TelemetryFrame | null>(null)
  const errorMessage = ref('')
  const storageMessage = ref('')
  const eventHistory = ref<EventEntry[]>([])
  let lastFrameAt: number | null = null
  let controller: AbortController | null = null
  let staleTimer: ReturnType<typeof setInterval> | undefined

  const isLive = () => status.value === 'connected' || status.value === 'stale'

  function disconnect(clearSession = true) {
    controller?.abort()
    controller = null
    onReset()
    status.value = 'disconnected'
    frame.value = null
    eventHistory.value = []
    lastFrameAt = null
    if (clearSession) {
      errorMessage.value = ''
      try {
        sessionStorage.removeItem(sessionKey)
      } catch {
        storageMessage.value = t('Impossible de supprimer la session enregistrée dans cet onglet.')
      }
    }
  }

  function savePreference() {
    try {
      if (remember.value && password.value) localStorage.setItem(storageKey, password.value)
      else localStorage.removeItem(storageKey)
      storageMessage.value = ''
    } catch {
      storageMessage.value = t('Impossible de modifier la phrase secrète enregistrée dans ce navigateur.')
    }
  }

  function saveSession() {
    try {
      sessionStorage.setItem(
        sessionKey,
        JSON.stringify({
          address: address.value.trim(),
          password: password.value,
          remember: remember.value,
          tab: tab.value,
        }),
      )
    } catch {
      storageMessage.value = t(
        'La reconnexion après actualisation est impossible : le stockage de session est inaccessible.',
      )
    }
  }

  function forgetPassword() {
    disconnect()
    password.value = ''
    remember.value = false
    savePreference()
  }

  function updateRemember(value: boolean) {
    remember.value = value
    savePreference()
    if (isLive()) saveSession()
  }

  async function connect(restoring = false) {
    if (status.value === 'connecting') return
    disconnect(!restoring)
    errorMessage.value = ''
    savePreference()
    const active = new AbortController()
    controller = active
    status.value = 'connecting'

    // Retries only apply when restoring a session that has not received any frame yet
    for (let attempt = 0; ; attempt++) {
      let receivedFrame = false
      let retryable = true
      try {
        const response = await fetch('/api/connect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-App-Language': language.value },
          body: JSON.stringify({
            address: address.value.trim(),
            password: password.value,
          }),
          signal: active.signal,
        })
        if (!response.ok) {
          retryable = false
          const body = await response.json()
          throw new Error(t(body.statusMessage || 'Connexion impossible.'))
        }
        if (!response.body) {
          retryable = false
          throw new Error(t('Le navigateur ne permet pas de lire le flux.'))
        }

        // Server-sent events are separated by a blank line and may be split across chunks
        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let pending = ''
        while (true) {
          const { value, done } = await reader.read()
          if (done) break
          pending += decoder.decode(value, { stream: true })
          const events = pending.split('\n\n')
          pending = events.pop() || ''
          for (const event of events) {
            const type = event
              .split('\n')
              .find((line) => line.startsWith('event: '))
              ?.slice(7)
            const data = event
              .split('\n')
              .find((line) => line.startsWith('data: '))
              ?.slice(6)
            if (!data) continue
            const payload = JSON.parse(data)
            if (type === 'frame') {
              if (!receivedFrame) {
                receivedFrame = true
                errorMessage.value = ''
                saveSession()
              }
              const received = payload as TelemetryFrame
              frame.value = received
              if (received.events?.events?.length) {
                const time = new Intl.DateTimeFormat(intlLocale(), {
                  timeStyle: 'medium',
                }).format(new Date())
                eventHistory.value = [
                  ...received.events.events.map((event) => ({ type: event.type, time })).reverse(),
                  ...eventHistory.value,
                ].slice(0, 20)
              }
              lastFrameAt = Date.now()
              status.value = 'connected'
            } else if (type === 'error') {
              retryable = payload.retryable === true
              throw new Error(t(payload.messageKey || payload.message || 'Le flux a été interrompu.'))
            }
          }
        }
        throw new Error(t('Le flux de télémétrie a été interrompu.'))
      } catch (error: unknown) {
        if (active.signal.aborted || controller !== active) return
        const message = error instanceof Error ? error.message : t('Connexion impossible.')
        if (!restoring || receivedFrame || !retryable || attempt >= 2) {
          errorMessage.value = message
          disconnect(false)
          return
        }
        errorMessage.value = `${message} ${t('Nouvelle tentative de reconnexion…')}`
        await new Promise<void>((resolve) => {
          const finish = () => {
            clearTimeout(timer)
            active.signal.removeEventListener('abort', finish)
            resolve()
          }
          const timer = setTimeout(finish, 1000)
          active.signal.addEventListener('abort', finish, { once: true })
        })
        if (active.signal.aborted || controller !== active) return
      }
    }
  }

  function restoreSession() {
    try {
      password.value = localStorage.getItem(storageKey) || password.value
    } catch {
      storageMessage.value = t('Impossible de lire la phrase secrète enregistrée dans ce navigateur.')
    }

    try {
      const session = JSON.parse(sessionStorage.getItem(sessionKey) || 'null')
      if (session && typeof session.address === 'string' && typeof session.password === 'string' && session.password) {
        address.value = session.address
        password.value = session.password
        remember.value = session.remember !== false
        if (typeof session.tab === 'string') tab.value = session.tab
        connect(true)
      }
    } catch {
      storageMessage.value = t('Impossible de restaurer la session de cet onglet.')
    }
  }

  watch(tab, () => {
    if (isLive()) saveSession()
  })

  onMounted(() => {
    restoreSession()
    // Flag the data as stale after 10 s without a frame
    staleTimer = setInterval(() => {
      if (status.value === 'connected' && lastFrameAt && Date.now() - lastFrameAt > 10000) status.value = 'stale'
    }, 1000)
  })

  onBeforeUnmount(() => {
    disconnect(false)
    clearInterval(staleTimer)
  })

  return reactive({
    address,
    password,
    remember,
    showPassword,
    status,
    frame,
    errorMessage,
    storageMessage,
    eventHistory,
    connect,
    disconnect,
    forgetPassword,
    updateRemember,
  })
}
