import type { Ref } from 'vue'
import type { TelemetryFrame } from '../types/telemetry'

type ConnectionState = 'disconnected' | 'connecting' | 'connected' | 'stale'
type EventEntry = { type: number; time: string }

export function useTelemetryConnection(options: {
  storageKey: string
  sessionKey: string
  address: Ref<string>
  password: Ref<string>
  remember: Ref<boolean>
  tab: Ref<'telemetry' | 'actions' | 'hybrid' | 'mining' | 'options'>
  connection: Ref<ConnectionState>
  frame: Ref<TelemetryFrame | null>
  errorMessage: Ref<string>
  storageMessage: Ref<string>
  lastFrameAt: Ref<number | null>
  eventHistory: Ref<EventEntry[]>
  resetActions: () => void
}) {
  let controller: AbortController | null = null

  function disconnect(clearSession = true) {
    controller?.abort()
    controller = null
    options.resetActions()
    options.connection.value = 'disconnected'
    options.frame.value = null
    options.eventHistory.value = []
    options.lastFrameAt.value = null
    if (clearSession) {
      options.errorMessage.value = ''
      try {
        sessionStorage.removeItem(options.sessionKey)
      } catch {
        options.storageMessage.value = 'Impossible de supprimer la session enregistrée dans cet onglet.'
      }
    }
  }

  function savePreference() {
    try {
      if (options.remember.value && options.password.value)
        localStorage.setItem(options.storageKey, options.password.value)
      else localStorage.removeItem(options.storageKey)
      options.storageMessage.value = ''
    } catch {
      options.storageMessage.value = 'Impossible de modifier la phrase secrète enregistrée dans ce navigateur.'
    }
  }

  function saveSession() {
    try {
      sessionStorage.setItem(
        options.sessionKey,
        JSON.stringify({
          address: options.address.value.trim(),
          password: options.password.value,
          remember: options.remember.value,
          tab: options.tab.value,
        }),
      )
    } catch {
      options.storageMessage.value =
        'La reconnexion après actualisation est impossible : le stockage de session est inaccessible.'
    }
  }

  function forgetPassword() {
    disconnect()
    options.password.value = ''
    options.remember.value = false
    savePreference()
  }

  function updateRemember() {
    savePreference()
    if (options.connection.value === 'connected' || options.connection.value === 'stale') saveSession()
  }

  async function connect(restoring = false) {
    if (options.connection.value === 'connecting') return
    disconnect(!restoring)
    options.errorMessage.value = ''
    savePreference()
    const active = new AbortController()
    controller = active
    options.connection.value = 'connecting'

    for (let attempt = 0; ; attempt++) {
      let receivedFrame = false
      let retryable = true
      try {
        const response = await fetch('/api/connect', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            address: options.address.value.trim(),
            password: options.password.value,
          }),
          signal: active.signal,
        })
        if (!response.ok) {
          retryable = false
          const body = await response.json()
          throw new Error(body.statusMessage || 'Connexion impossible.')
        }
        if (!response.body) {
          retryable = false
          throw new Error('Le navigateur ne permet pas de lire le flux.')
        }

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
                options.errorMessage.value = ''
                saveSession()
              }
              const frame = payload as TelemetryFrame
              options.frame.value = frame
              if (frame.events?.events?.length) {
                const time = new Intl.DateTimeFormat('fr-FR', {
                  timeStyle: 'medium',
                }).format(new Date())
                options.eventHistory.value = [
                  ...frame.events.events.map((event) => ({ type: event.type, time })).reverse(),
                  ...options.eventHistory.value,
                ].slice(0, 20)
              }
              options.lastFrameAt.value = Date.now()
              options.connection.value = 'connected'
            } else if (type === 'error') {
              retryable = payload.retryable === true
              throw new Error(payload.message || 'Le flux a été interrompu.')
            }
          }
        }
        throw new Error('Le flux de télémétrie a été interrompu.')
      } catch (error: unknown) {
        if (active.signal.aborted || controller !== active) return
        const message = error instanceof Error ? error.message : 'Connexion impossible.'
        if (!restoring || receivedFrame || !retryable || attempt >= 2) {
          options.errorMessage.value = message
          disconnect(false)
          return
        }
        options.errorMessage.value = `${message} Nouvelle tentative de reconnexion…`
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

  return { connect, disconnect, forgetPassword, updateRemember, saveSession }
}
