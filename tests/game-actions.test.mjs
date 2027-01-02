import test from 'node:test'
import assert from 'node:assert/strict'
import { load, mount, stubGlobals } from './helpers.mjs'

const { useGameActions, language } = load('composables/useGameActions', 'i18n/index')

function setup(t, fetch, status = 'connected') {
  const calls = []
  stubGlobals(t, {
    $fetch: async (url, options) => {
      calls.push({ url, body: options.body, headers: options.headers })
      return fetch()
    },
  })
  const connection = { status, address: ' 127.0.0.1:2942 ', password: 'secret' }
  const loaded = []
  const state = mount(t, () =>
    useGameActions(
      () => connection,
      (list) => loaded.push(list),
    ),
  )
  return { state, calls, loaded }
}

const action = { actionName: 'v_eject', holdable: true }

test('actions are loaded with the trimmed address', async (t) => {
  const { state, calls, loaded } = setup(t, () => ({ actions: [action] }))
  await state.load()
  assert.equal(calls[0].body.address, '127.0.0.1:2942')
  assert.equal(state.loaded, true)
  assert.equal(state.list.length, 1)
  assert.equal(loaded.length, 1)
})

test('nothing is sent while disconnected', async (t) => {
  const { state, calls } = setup(t, () => ({}), 'disconnected')
  await state.load()
  await state.run(action)
  assert.equal(calls.length, 0)
})

test('the hold duration is validated and ignored for non-holdable actions', async (t) => {
  const { state, calls } = setup(t, () => ({ status: 1, message: '' }))
  state.holdDurations.v_eject = 20000
  await state.run(action)
  assert.equal(calls.length, 0)
  assert.notEqual(state.messages.v_eject, '')

  await state.run({ ...action, holdable: false })
  assert.equal(calls[0].body.holdMs, 0)
  assert.equal(state.messages.v_eject, 'Action envoyée.')
  assert.equal(state.busy.v_eject, false)
})

test('a configured hold duration is sent for holdable actions', async (t) => {
  const { state, calls } = setup(t, () => ({ status: 1, message: '' }))
  state.holdDurations.v_eject = 1250
  await state.run(action)
  assert.equal(calls[0].body.holdMs, 1250)
  assert.equal(state.holdDurations.v_eject, 1250)
})

test('server errors are shown and release the action', async (t) => {
  const { state } = setup(t, () => {
    throw { data: { statusMessage: 'Échec de l’appel gRPC.' } }
  })
  await state.run(action)
  assert.equal(state.messages.v_eject, 'Échec de l’appel gRPC.')
  assert.equal(state.busy.v_eject, false)
  await state.load()
  assert.equal(state.error, 'Échec de l’appel gRPC.')
  assert.equal(state.loading, false)
})

test('action requests send the selected language and display localized server errors', async (t) => {
  language.value = 'en'
  t.after(() => {
    language.value = 'fr'
  })
  const { state, calls } = setup(t, () => {
    throw { data: { statusMessage: 'Service unavailable. Check the game and telemetry.' } }
  })
  await state.load()
  await state.run(action)
  assert.deepEqual(
    calls.map((call) => call.headers['X-App-Language']),
    ['en', 'en'],
  )
  assert.equal(state.error, 'Service unavailable. Check the game and telemetry.')
  assert.equal(state.messages.v_eject, 'Service unavailable. Check the game and telemetry.')
})
