import test from 'node:test'
import assert from 'node:assert/strict'
import { nextTick, reactive } from 'vue'
import { load, mount, storage, stubGlobals } from './helpers.mjs'

const { useActionBoard, useActionProfiles } = load('composables/useActionBoard', 'composables/useActionProfiles')

const action = (actionName, category = 'Flight') => ({ actionName, category })
const names = (actions) => actions.map((item) => item.actionName)

function board() {
  const list = [action('v_flightready'), action('v_toggle_landing_system'), action('v_eject', 'Ship')]
  const layout = reactive({
    actionOrder: names(list),
    hiddenActions: [],
    actionCategories: {},
    collapsedCategories: [],
    customizing: false,
  })
  const profiles = reactive({ selected: 'pilot', debugMode: false })
  return { layout, profiles, board: useActionBoard(layout, reactive({ list }), profiles) }
}

test('a profile lists only its actions, and hidden ones reappear while customizing', () => {
  const { layout, board: state } = board()
  assert.deepEqual(names(state.profileActions), ['v_flightready', 'v_toggle_landing_system'])
  state.setVisible('v_flightready', false)
  assert.deepEqual(names(state.profileActions), ['v_toggle_landing_system'])
  layout.customizing = true
  assert.equal(state.profileActions.length, 2)
  state.setVisible('v_flightready', true)
  assert.deepEqual(layout.hiddenActions, [])
})

test('arrows reorder within a profile and stop at the edges', () => {
  const { layout, board: state } = board()
  state.moveBy('v_flightready', -1)
  assert.deepEqual(names(state.profileActions), ['v_flightready', 'v_toggle_landing_system'])
  state.moveBy('v_flightready', 1)
  assert.deepEqual(names(state.profileActions), ['v_toggle_landing_system', 'v_flightready'])
  assert.deepEqual(layout.actionCategories, {})
})

test('debug mode groups by category, and an action can be dropped on another one', () => {
  const { layout, profiles, board: state } = board()
  assert.deepEqual(state.groups, [])
  profiles.debugMode = true
  assert.deepEqual(
    state.groups.map((group) => group.category),
    ['Flight', 'Ship'],
  )
  state.moveToCategory('v_flightready', 'Ship')
  assert.equal(layout.actionCategories.v_flightready, 'Ship')
  state.restoreCategory(action('v_flightready'))
  assert.deepEqual(layout.actionCategories, {})
})

test('a cancelled drag puts the actions back in place', () => {
  const { layout, profiles, board: state } = board()
  profiles.debugMode = true
  const order = [...layout.actionOrder]
  const restore = state.snapshot()
  state.move('v_eject', 'v_flightready')
  assert.notDeepEqual(layout.actionOrder, order)
  restore()
  assert.deepEqual(layout.actionOrder, order)
  assert.deepEqual(layout.actionCategories, {})
})

test('the debug search is preserved but does not filter profiles', async () => {
  const { profiles, board: state } = board()
  profiles.debugMode = true
  await nextTick()
  state.search = 'eject'
  assert.deepEqual(names(state.groups.flatMap((group) => group.items)), ['v_eject'])

  profiles.debugMode = false
  await nextTick()
  assert.equal(state.search, 'eject')
  assert.deepEqual(names(state.profileActions), ['v_flightready', 'v_toggle_landing_system'])

  profiles.selected = 'ship'
  await nextTick()
  assert.equal(state.search, 'eject')
  assert.deepEqual(names(state.profileActions), ['v_eject'])

  profiles.debugMode = true
  await nextTick()
  assert.equal(state.search, 'eject')
  assert.deepEqual(names(state.groups.flatMap((group) => group.items)), ['v_eject'])
})

test('saved profile preferences are restored and invalid entries ignored', (t) => {
  stubGlobals(t, {
    localStorage: storage({
      'action-profile-colors': JSON.stringify({ pilot: '#000000', ship: 'red', unknown: '#ffffff' }),
      'action-profile-order': JSON.stringify(['mining', 'unknown', 'mining']),
      'last-action-profile': 'unknown',
    }),
  })
  const state = mount(t, useActionProfiles)
  assert.equal(state.colors.pilot, '#000000')
  assert.notEqual(state.colors.ship, 'red')
  assert.equal(state.colors.unknown, undefined)
  assert.equal(state.ordered[0].id, 'mining')
  assert.equal(new Set(state.ordered.map((profile) => profile.id)).size, state.ordered.length)
  assert.equal(state.selected, 'mining')

  state.reorder('pilot', 'mining')
  assert.equal(JSON.parse(localStorage.getItem('action-profile-order'))[0], 'pilot')
  state.restoreOrder()
  assert.equal(state.ordered[0].id, 'pilot')
})

test('cancelling a profile drag restores and persists the previous order', (t) => {
  stubGlobals(t, { localStorage: storage() })
  const state = mount(t, useActionProfiles)
  const original = state.ordered.map((profile) => profile.id)
  const restore = state.snapshot()
  state.reorder('pilot', 'foot')
  assert.notDeepEqual(
    state.ordered.map((profile) => profile.id),
    original,
  )
  restore()
  assert.deepEqual(
    state.ordered.map((profile) => profile.id),
    original,
  )
  assert.deepEqual(JSON.parse(localStorage.getItem('action-profile-order')), original)
})
