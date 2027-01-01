<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useAppState } from '../../composables/useAppState'
import { language, t } from '../../i18n'
import type { TelemetryFrame } from '~/types/telemetry'

type Action = { actionName: string; category: string; holdable: boolean }

const MAX_HOLD = 10000
const STATUS: Record<number, string> = {
  1: 'Envoyée',
  2: 'Action inconnue',
  3: 'Inactive dans ce contexte',
  4: 'Trop rapide ou maintien déjà actif',
  5: 'Échec',
  6: 'Maintien non autorisé',
  7: 'Bloquée par le jeu',
}

// Always visible buttons
const QUICK: Action[] = [
  { actionName: 'v_ifcs_speed_limiter_up', category: '', holdable: true },
  { actionName: 'v_ifcs_speed_limiter_down', category: '', holdable: true },
]
const QUICK_LABELS = ['Limite +', 'Limite -']

// ---------- Connection ----------
const { connection } = useAppState()
const address = ref(connection.address)
const password = ref(connection.password)

// ---------- Telemetry ----------
const frame = ref<TelemetryFrame | null>(null)
const frameError = ref('')
const frameLoading = ref(false)
let controller: AbortController | null = null

async function getFrame() {
  controller?.abort()
  const active = new AbortController()
  controller = active
  frame.value = null
  frameError.value = ''
  frameLoading.value = true

  try {
    const response = await fetch('/api/connect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-App-Language': language.value },
      body: JSON.stringify({ address: address.value.trim(), password: password.value }),
      signal: active.signal,
    })
    if (!response.ok || !response.body)
      throw new Error(t('Connexion impossible ({status}).', { status: response.status }))

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let pending = ''

    while (!frame.value) {
      const { value, done } = await reader.read()
      if (done) throw new Error(t('Flux interrompu avant la première trame.'))
      pending += decoder.decode(value, { stream: true })
      const events = pending.split('\n\n')
      pending = events.pop() || ''

      for (const event of events) {
        const lines = event.split('\n')
        const type = lines.find((l) => l.startsWith('event: '))?.slice(7)
        const data = lines.find((l) => l.startsWith('data: '))?.slice(6)
        if (!data) continue
        const payload = JSON.parse(data)
        if (type === 'error') throw new Error(t(payload.messageKey || payload.message))
        if (type === 'frame') {
          frame.value = payload
          break
        }
      }
    }
    active.abort() // a single frame is enough
  } catch (e) {
    if (controller === active) frameError.value = e instanceof Error ? e.message : t('Erreur inconnue.')
  } finally {
    if (controller === active) frameLoading.value = false
  }
}

// ---------- Actions ----------
const actions = ref<Action[]>([])
const search = ref('')
const loading = ref(false)
const error = ref('')
const message = ref('')
const holding = ref('')

const label = (name: string) => name.replace(/^v_/, '').replace(/_/g, ' ')

const groups = computed(() => {
  const query = search.value.trim().toLowerCase()
  const result: Record<string, Action[]> = {}
  for (const a of actions.value) {
    const text = `${a.actionName} ${label(a.actionName)} ${a.category}`.toLowerCase()
    if (text.includes(query)) (result[a.category] ||= []).push(a)
  }
  return result
})

const failure = (e: any) => t(e.data?.statusMessage ?? e.message ?? 'Erreur inconnue.')

async function loadActions() {
  if (loading.value) return
  if (!password.value) {
    error.value = t('Saisis la phrase secrète affichée par le jeu.')
    return
  }
  loading.value = true
  error.value = ''
  try {
    const result = await $fetch<{ actions: Action[] }>('/api/actions/list', {
      method: 'POST',
      headers: { 'X-App-Language': language.value },
      body: { address: address.value.trim(), password: password.value },
    })
    actions.value = result.actions
  } catch (e) {
    error.value = t('Chargement impossible : {message}', { message: failure(e) })
  } finally {
    loading.value = false
  }
}

async function send(actionName: string, holdMs = 0) {
  try {
    const result = await $fetch<{ status: number; message: string }>('/api/actions/trigger', {
      method: 'POST',
      headers: { 'X-App-Language': language.value },
      body: { address: address.value.trim(), password: password.value, actionName, holdMs },
    })
    message.value = `${label(actionName)} : ${t(STATUS[result.status] ?? 'Statut inconnu')}`
  } catch (e) {
    message.value = `${label(actionName)} : ${failure(e)}`
  }
}

// ---------- Press / hold ----------
// Short press = tap, long press = hold (sent on release)
let start = 0
let pointer = -1
let timer: ReturnType<typeof setTimeout> | undefined

function press(e: PointerEvent, a: Action) {
  if (!a.holdable || e.button !== 0 || holding.value) return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  pointer = e.pointerId
  holding.value = a.actionName
  start = performance.now()
  timer = setTimeout(finish, MAX_HOLD)
}

function release(e: PointerEvent) {
  if (e.pointerId === pointer) finish()
}

function finish() {
  const name = holding.value
  if (!name) return
  const duration = Math.min(Math.round(performance.now() - start), MAX_HOLD)
  cancel()
  send(name, duration < 300 ? 0 : duration)
}

function cancel() {
  clearTimeout(timer)
  holding.value = ''
  pointer = -1
}

// Holdable buttons are handled by pointer events; detail === 0 means keyboard activation
function click(e: MouseEvent, a: Action) {
  if (!a.holdable || e.detail === 0) send(a.actionName)
}

onMounted(() => {
  if (password.value) getFrame()
  loadActions()
})

function refresh() {
  getFrame()
  loadActions()
}

onBeforeUnmount(() => {
  controller?.abort()
  cancel()
})
</script>

<template>
  <section class="panel">
    <div class="bar">
      <input v-model="address" :aria-label="t('Adresse du jeu')" placeholder="127.0.0.1:2942" />
      <input v-model="password" type="password" :aria-label="t('Phrase secrète')" :placeholder="t('Phrase secrète')" />
      <button type="button" :disabled="loading" @click="refresh">
        {{ t(loading || frameLoading ? 'Actualisation…' : 'Actualiser') }}
      </button>
    </div>

    <div class="grid">
      <button
        v-for="(a, i) in QUICK"
        :key="a.actionName"
        type="button"
        class="hold"
        :class="{ active: holding === a.actionName }"
        @pointerdown="press($event, a)"
        @pointerup="release"
        @pointercancel="cancel"
        @click="click($event, a)"
        @contextmenu.prevent
      >
        {{ t(QUICK_LABELS[i]!) }}
      </button>
    </div>

    <input
      v-model="search"
      type="search"
      :aria-label="t('Rechercher')"
      :placeholder="t('Rechercher : porte, vtol, power…')"
    />

    <p v-if="error" role="alert">{{ error }}</p>
    <p class="status" aria-live="polite">{{ message || t('Appui long pour maintenir les boutons marqués ●') }}</p>

    <details v-for="(items, category) in groups" :key="category" :open="!!search">
      <summary>{{ t(String(category)) }} ({{ items.length }})</summary>
      <div class="grid">
        <button
          v-for="a in items"
          :key="a.actionName"
          type="button"
          :class="{ hold: a.holdable, active: holding === a.actionName }"
          :title="a.actionName"
          @pointerdown="press($event, a)"
          @pointerup="release"
          @pointercancel="cancel"
          @click="click($event, a)"
          @contextmenu.prevent
        >
          {{ label(a.actionName) }}
          <span v-if="a.holdable" aria-hidden="true">●</span>
        </button>
      </div>
    </details>

    <p v-if="frameError" role="alert">{{ t('Télémétrie : {message}', { message: frameError }) }}</p>
    <p v-if="frame">
      {{ t('Lieu : {place}', { place: frame.actor?.state?.location?.hierarchy?.[3]?.displayName ?? t('inconnu') }) }}
    </p>
    <details v-if="frame">
      <summary>{{ t('Trame complète') }}</summary>
      <pre>{{ JSON.stringify(frame, null, 2) }}</pre>
    </details>
  </section>
</template>

<style scoped>
.panel {
  display: grid;
  gap: 0.75rem;
  padding: 1rem;
}

.bar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.bar input {
  flex: 1 1 12rem;
}

input,
button {
  font: inherit;
  min-height: 2.75rem;
  padding: 0.5rem 0.75rem;
}

.status {
  margin: 0;
  min-height: 1.5rem;
}

summary {
  cursor: pointer;
  padding: 0.5rem 0;
  font-weight: 600;
}

.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
  gap: 0.5rem;
}

pre {
  max-height: 24rem;
}

.grid button {
  user-select: none;
  -webkit-touch-callout: none;
  overflow-wrap: anywhere;
}

.grid button.hold {
  touch-action: pan-y;
}

.grid button.active {
  outline: 3px solid currentColor;
}
</style>
