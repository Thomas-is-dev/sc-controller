import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { parse, compileScript } from '@vue/compiler-sfc'
import { buildSync } from 'esbuild'
import { createRenderer } from 'vue'

const root = fileURLToPath(new URL('..', import.meta.url))
const source = readFileSync(new URL('../app.vue', import.meta.url), 'utf8')
const script = compileScript(parse(source).descriptor, { id: 'reconnection-test' }).content
const compiled = buildSync({
  stdin: {
    contents: `import { ref, reactive, computed, watch, onMounted, onBeforeUnmount } from 'vue'\n${script}`,
    resolveDir: root,
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['vue'],
  write: false,
}).outputFiles[0].text
const module = { exports: {} }
new Function('require', 'module', 'exports', compiled)(createRequire(import.meta.url), module, module.exports)
const component = module.exports.default
component.render = () => null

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

function mount(t, fetch, layout) {
  const keys = ['fetch', 'sessionStorage', 'localStorage']
  const previous = keys.map((key) => Object.getOwnPropertyDescriptor(globalThis, key))
  for (const [key, value] of Object.entries({ fetch, sessionStorage: storage(), localStorage: storage() })) {
    Object.defineProperty(globalThis, key, { value, writable: true, configurable: true })
  }
  sessionStorage.setItem(
    'sc-controller-session',
    JSON.stringify({
      address: '127.0.0.1:2942',
      password: 'correct',
      remember: false,
      tab: 'telemetry',
    }),
  )
  if (layout) localStorage.setItem('sc-controller-layout', JSON.stringify(layout))
  const app = renderer.createApp(component)
  app.mount({})
  t.after(() => {
    app.unmount()
    keys.forEach((key, index) => {
      if (previous[index]) Object.defineProperty(globalThis, key, previous[index])
      else delete globalThis[key]
    })
  })
  return app._instance.setupState
}

test('restoring retries transient failures without losing the saved session', async (t) => {
  let attempts = 0
  const state = mount(t, async () => {
    attempts++
    assert.ok(sessionStorage.getItem('sc-controller-session'))
    return attempts === 1
      ? response('error', { message: 'Service indisponible.', retryable: true })
      : response('frame', {})
  })
  await waitFor(() => state.connection === 'connected')
  assert.equal(attempts, 2)
  assert.equal(state.errorMessage, '')
  assert.ok(sessionStorage.getItem('sc-controller-session'))
  assert.equal(localStorage.getItem('sc-controller-passphrase'), null)
})

test('authentication failure keeps the session but does not retry, and logout clears it', async (t) => {
  let attempts = 0
  const state = mount(t, async () => {
    attempts++
    return response('error', { message: 'Phrase secrète incorrecte.', retryable: false })
  })
  await waitFor(() => state.connection === 'disconnected')
  assert.equal(attempts, 1)
  assert.equal(state.errorMessage, 'Phrase secrète incorrecte.')
  assert.ok(sessionStorage.getItem('sc-controller-session'))
  state.disconnect()
  assert.equal(sessionStorage.getItem('sc-controller-session'), null)
  assert.equal(state.errorMessage, '')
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
  await waitFor(() => state.connection === 'connected')
  stream.error(new Error('Connexion interrompue.'))
  await waitFor(() => state.connection === 'disconnected')
  assert.equal(state.errorMessage, 'Connexion interrompue.')
  assert.ok(sessionStorage.getItem('sc-controller-session'))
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
  assert.equal(sessionStorage.getItem('sc-controller-session'), null)
})

test('telemetry filters reflect received modules and keep old layouts customizable', async (t) => {
  const state = mount(
    t,
    async () =>
      response('frame', {
        game: { state: 3 },
        actor: { state: { playerName: 'Citizen', locomotion: 3, crewRole: 2, seatName: 'Seat' } },
        turret: { lightAmplification: true },
        events: { events: [{ type: 1 }, { type: 3 }] },
      }),
    { widgetOrder: ['vehicle', 'player'], hiddenWidgets: ['player'] },
  )
  await waitFor(() => state.connection === 'connected')
  assert.equal(state.widgetOrder.length, 11)
  assert.equal(state.widgetOrder[0], 'vehicle')
  assert.deepEqual(
    state.eventHistory.map((event) => event.type),
    [3, 1],
  )
  state.telemetryFilter = 'available'
  assert.ok(state.arrangedWidgets.some((widget) => widget.id === 'turret'))
  assert.ok(!state.arrangedWidgets.some((widget) => widget.id === 'vehicle' || widget.id === 'player'))
  state.telemetryFilter = 'unavailable'
  assert.ok(state.arrangedWidgets.some((widget) => widget.id === 'vehicle'))
  assert.ok(!state.arrangedWidgets.some((widget) => widget.id === 'turret'))
  state.customizing = true
  assert.equal(state.arrangedWidgets.length, 11)
})
