import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'
import { createRenderer } from 'vue'

const compiled = buildSync({
  stdin: {
    contents: "export * from './composables/useTelemetryConnection'; export * from './i18n/index'",
    resolveDir: fileURLToPath(new URL('..', import.meta.url)),
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['vue'],
  write: false,
}).outputFiles[0].text
const module = { exports: {} }
new Function('require', 'module', 'exports', compiled)(createRequire(import.meta.url), module, module.exports)
const { useTelemetryConnection, language } = module.exports

const renderer = createRenderer({
  createComment: () => ({}),
  insert: () => {},
  remove: () => {},
  parentNode: () => null,
  nextSibling: () => null,
})

function storage() {
  const entries = new Map()
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)),
    removeItem: (key) => entries.delete(key),
  }
}

function response(type, payload) {
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(`event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`))
        if (type === 'error') controller.close()
      },
    }),
  )
}

async function waitFor(condition) {
  const deadline = Date.now() + 4000
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('Timed out waiting for connection state')
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
}

function mount(t, fetch) {
  const keys = ['fetch', 'sessionStorage', 'localStorage']
  const previous = keys.map((key) => Object.getOwnPropertyDescriptor(globalThis, key))
  for (const [key, value] of Object.entries({ fetch, sessionStorage: storage(), localStorage: storage() })) {
    Object.defineProperty(globalThis, key, { value, writable: true, configurable: true })
  }
  sessionStorage.setItem(
    'session',
    JSON.stringify({
      address: '127.0.0.1:2942',
      password: 'correct',
      remember: false,
      tab: 'telemetry',
    }),
  )
  let connection
  const app = renderer.createApp({
    setup() {
      connection = useTelemetryConnection({ address: '', password: '' }, () => {})
      return () => null
    },
  })
  app.mount({})
  t.after(() => {
    app.unmount()
    keys.forEach((key, index) => {
      if (previous[index]) Object.defineProperty(globalThis, key, previous[index])
      else delete globalThis[key]
    })
  })
  return connection
}

test('restoring retries transient failures without losing the saved session', async (t) => {
  let attempts = 0
  const state = mount(t, async () => {
    attempts++
    assert.ok(sessionStorage.getItem('session'))
    return attempts === 1
      ? response('error', { message: 'Service indisponible.', retryable: true })
      : response('frame', {})
  })
  await waitFor(() => state.status === 'connected')
  assert.equal(attempts, 2)
  assert.equal(state.errorMessage, '')
  assert.ok(sessionStorage.getItem('session'))
  assert.equal(localStorage.getItem('passphrase'), null)
})

test('restoring stops after two failed attempts', async (t) => {
  let attempts = 0
  const state = mount(t, async () => {
    attempts++
    return response('error', { message: 'Service indisponible.', retryable: true })
  })

  await waitFor(() => state.status === 'disconnected')
  assert.equal(attempts, 2)
  assert.equal(state.errorMessage, 'Service indisponible.')
  assert.ok(sessionStorage.getItem('session'))
  await new Promise((resolve) => setTimeout(resolve, 1100))
  assert.equal(attempts, 2)
})

test('authentication failure keeps the session but does not retry, and logout clears it', async (t) => {
  let attempts = 0
  const state = mount(t, async () => {
    attempts++
    return response('error', { message: 'Phrase secrète incorrecte.', retryable: false })
  })

  await waitFor(() => state.status === 'disconnected')
  assert.equal(attempts, 1)
  assert.equal(state.errorMessage, 'Phrase secrète incorrecte.')
  assert.ok(sessionStorage.getItem('session'))
  state.disconnect()
  assert.equal(sessionStorage.getItem('session'), null)
  assert.equal(state.errorMessage, '')
})

test('stream errors follow the selected language even when it changes during a request', async (t) => {
  language.value = 'en'
  t.after(() => {
    language.value = 'fr'
  })
  let requestLanguage
  const state = mount(t, async (_url, options) => {
    requestLanguage = options.headers['X-App-Language']
    language.value = 'fr'
    return response('error', {
      message: 'Service unavailable. Start the game and enable telemetry.',
      messageKey: 'Service indisponible. Lancez le jeu et activez la télémétrie.',
      retryable: false,
    })
  })
  await waitFor(() => state.status === 'disconnected')
  assert.equal(requestLanguage, 'en')
  assert.equal(state.errorMessage, 'Service indisponible. Lancez le jeu et activez la télémétrie.')
})

test('a stream interruption after connection keeps the session for a reload', async (t) => {
  let stream
  const state = mount(
    t,
    async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            stream = controller
            controller.enqueue(new TextEncoder().encode('event: frame\ndata: {}\n\n'))
          },
        }),
      ),
  )
  await waitFor(() => state.status === 'connected')
  stream.error(new Error('Connexion interrompue.'))
  await waitFor(() => state.status === 'disconnected')
  assert.equal(state.errorMessage, 'Connexion interrompue.')
  assert.ok(sessionStorage.getItem('session'))
})

test('logging out cancels a pending retry', async (t) => {
  let attempts = 0
  const state = mount(t, async () => {
    attempts++
    return response('error', { message: 'Service indisponible.', retryable: true })
  })
  await waitFor(() => state.errorMessage.includes('Nouvelle tentative'))
  state.disconnect()
  await new Promise((resolve) => setTimeout(resolve, 1100))
  assert.equal(attempts, 1)
  assert.equal(state.errorMessage, '')
  assert.equal(sessionStorage.getItem('session'), null)
})

test('received events are kept in history, newest first', async (t) => {
  const state = mount(t, async () => response('frame', { events: { events: [{ type: 1 }, { type: 3 }] } }))
  await waitFor(() => state.status === 'connected')
  assert.deepEqual(
    state.eventHistory.map((event) => event.type),
    [3, 1],
  )
})
