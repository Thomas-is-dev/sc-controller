import test from 'node:test'
import assert from 'node:assert/strict'
import { nextTick, reactive } from 'vue'
import { load, mount, storage, stubGlobals } from './helpers.mjs'

const { useActionBoard, useActionProfiles, useDashboardLayout } = load(
  'composables/useActionBoard',
  'composables/useActionProfiles',
  'composables/useDashboardLayout',
)

const action = (actionName, category = 'Flight') => ({ actionName, category })
const names = (actions) => actions.map((item) => item.actionName)

function board() {
  const list = [action('v_flightready'), action('v_toggle_landing_system'), action('v_eject', 'Ship')]
  const layout = reactive({
    actionOrder: names(list),
    hiddenActions: [],
    actionCategories: {},
    actionProfileAdditions: {},
    actionProfileRemovals: {},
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

test('adding an action keeps its original profile and restores a hidden action', () => {
  const { layout, profiles, board: state } = board()
  state.setVisible('v_eject', false)
  state.addToProfile('v_eject', 'v_flightready')
  state.addToProfile('v_eject')
  assert.deepEqual(names(state.profileActions), ['v_eject', 'v_flightready', 'v_toggle_landing_system'])
  assert.deepEqual(layout.actionProfileAdditions, { pilot: ['v_eject'] })
  assert.deepEqual(layout.hiddenActions, [])
  profiles.selected = 'ship'
  assert.deepEqual(names(state.profileActions), ['v_eject'])
})

test('catalog insertion previews match the final order without changing the profile', () => {
  for (const [source, target, position] of [
    ['v_eject', 'v_flightready', 'before'],
    ['v_eject', 'v_toggle_landing_system', 'after'],
    ['v_flightready', 'v_toggle_landing_system', 'before'],
    ['v_toggle_landing_system', 'v_flightready', 'after'],
    ['v_eject', undefined, undefined],
  ]) {
    const { layout, board: state } = board()
    const initialOrder = [...layout.actionOrder]
    const preview = names(state.previewProfileActions(source, target, position))
    assert.deepEqual(layout.actionOrder, initialOrder)
    assert.deepEqual(layout.actionProfileAdditions, {})
    assert.deepEqual(names(state.profileActions), ['v_flightready', 'v_toggle_landing_system'])
    state.addToProfile(source, target, position)
    assert.deepEqual(names(state.profileActions), preview)
  }
  const { board: state } = board()
  assert.deepEqual(names(state.previewProfileActions('v_flightready', 'v_toggle_landing_system', 'before')), [
    'v_flightready',
    'v_toggle_landing_system',
  ])
  assert.deepEqual(names(state.previewProfileActions('v_eject', 'v_flightready', 'before')), [
    'v_eject',
    'v_flightready',
    'v_toggle_landing_system',
  ])
})

test('multi-selection removes only selected actions from the active profile and clears on profile changes', () => {
  const { layout, profiles, board: state } = board()
  layout.customizing = true
  state.toggleActionSelection('v_flightready')
  state.toggleActionSelection('v_toggle_landing_system')
  assert.deepEqual(state.selectedActions, ['v_flightready', 'v_toggle_landing_system'])
  state.removeDroppedActions('v_flightready')
  assert.deepEqual(names(state.profileActions), [])
  assert.deepEqual(state.selectedActions, [])
  assert.deepEqual(layout.actionProfileRemovals.pilot.sort(), ['v_flightready', 'v_toggle_landing_system'])
  profiles.selected = 'ship'
  assert.deepEqual(names(state.profileActions), ['v_eject'])
  state.toggleActionSelection('v_eject')
  state.selectActions(['v_eject', 'not-an-action'], true)
  assert.deepEqual(state.selectedActions, ['v_eject'])
  profiles.selected = 'pilot'
  assert.deepEqual(state.selectedActions, [])
})

test('removing and restoring actions affects only the selected profile, including predefined actions', () => {
  const { layout, profiles, board: state } = board()
  state.addToProfile('v_eject')
  state.removeFromProfile('v_eject')
  state.removeFromProfile('v_flightready')
  assert.deepEqual(names(state.profileActions), ['v_toggle_landing_system'])
  assert.deepEqual(layout.actionProfileRemovals.pilot, ['v_flightready'])
  assert.deepEqual(layout.actionProfileAdditions.pilot, [])
  layout.customizing = true
  assert.deepEqual(names(state.profileActions), ['v_toggle_landing_system'])
  profiles.selected = 'ship'
  assert.deepEqual(names(state.profileActions), ['v_eject'])
  profiles.selected = 'pilot'
  state.addToProfile('v_flightready')
  state.addToProfile('v_eject')
  assert.deepEqual(names(state.profileActions), ['v_flightready', 'v_toggle_landing_system', 'v_eject'])
  profiles.debugMode = true
  state.removeFromProfile('v_flightready')
  profiles.debugMode = false
  assert.ok(names(state.profileActions).includes('v_flightready'))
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

test('resetting action profiles restores colors, order, visibility and selection after reload', (t) => {
  stubGlobals(t, { localStorage: storage() })
  const state = mount(t, useActionProfiles)
  const defaults = state.ordered.map(({ id, color }) => [id, color])
  state.setColor('pilot', '#123456')
  state.reorder('mining', 'pilot')
  state.remove('pilot')
  state.select('mining')
  state.debugMode = true

  state.resetAll()
  assert.deepEqual(
    state.ordered.map(({ id }) => [id, state.colors[id]]),
    defaults,
  )
  assert.deepEqual(state.hidden, [])
  assert.equal(state.selected, 'pilot')
  assert.equal(state.debugMode, false)

  const reloaded = mount(t, useActionProfiles)
  assert.deepEqual(
    reloaded.ordered.map(({ id }) => [id, reloaded.colors[id]]),
    defaults,
  )
  assert.deepEqual(reloaded.hidden, [])
  assert.equal(reloaded.selected, 'pilot')
})

test('resetting every profile restores predefined actions and their original order', async (t) => {
  stubGlobals(t, { localStorage: storage() })
  const { layout, profiles, state } = mount(t, () => {
    const layout = useDashboardLayout()
    const profiles = useActionProfiles()
    const gameActions = reactive({
      list: [action('v_flightready'), action('v_toggle_landing_system'), action('v_eject', 'Ship')],
    })
    return { layout, profiles, state: useActionBoard(layout, gameActions, profiles) }
  })
  layout.actionOrder = ['v_flightready', 'v_toggle_landing_system', 'v_eject']
  layout.profiles.createNew('Combat')
  const savedId = layout.profiles.activeProfileId
  await nextTick()
  state.addToProfile('v_eject', 'v_flightready', 'before')
  state.removeFromProfile('v_toggle_landing_system')
  await nextTick()
  assert.deepEqual(names(state.profileActions), ['v_eject', 'v_flightready'])

  layout.profiles.resetAll()
  profiles.resetAll()
  await nextTick()
  assert.deepEqual(names(state.profileActions), ['v_flightready', 'v_toggle_landing_system'])

  layout.profiles.select(savedId)
  assert.deepEqual(names(state.profileActions), ['v_flightready', 'v_toggle_landing_system'])
})

test('a failed action profile reset save is reported', (t) => {
  const data = storage()
  stubGlobals(t, {
    localStorage: {
      ...data,
      setItem() {
        throw new Error('Storage unavailable')
      },
    },
  })
  const state = mount(t, useActionProfiles)
  state.resetAll()
  assert.notEqual(state.message, '')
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

test('removing a profile persists, selects a remaining profile and can be restored', (t) => {
  stubGlobals(t, { localStorage: storage() })
  const state = mount(t, useActionProfiles)
  state.debugMode = true
  state.remove('pilot')
  assert.equal(state.selected, 'ship')
  assert.equal(state.debugMode, true)
  assert.ok(!state.ordered.some((profile) => profile.id === 'pilot'))
  assert.deepEqual(JSON.parse(localStorage.getItem('hidden-action-profiles')), ['pilot'])
  state.select('pilot')
  assert.equal(state.selected, 'ship')

  const reloaded = mount(t, useActionProfiles)
  assert.equal(reloaded.selected, 'ship')
  assert.ok(!reloaded.ordered.some((profile) => profile.id === 'pilot'))
  reloaded.restoreProfiles()
  assert.ok(reloaded.ordered.some((profile) => profile.id === 'pilot'))
  assert.deepEqual(JSON.parse(localStorage.getItem('hidden-action-profiles')), [])
})

test('the last action profile cannot be removed and corrupted hidden lists leave one visible', (t) => {
  const ids = ['pilot', 'ship', 'foot', 'gunner', 'salvage', 'mining', 'social', 'emotes']
  stubGlobals(t, { localStorage: storage({ 'hidden-action-profiles': JSON.stringify(ids) }) })
  const state = mount(t, useActionProfiles)
  assert.equal(state.ordered.length, 1)
  const remaining = state.ordered[0].id
  state.remove(remaining)
  assert.equal(state.ordered.length, 1)
  assert.equal(state.selected, remaining)
})

test('a failed profile removal save is reported even if the fallback selection saves', (t) => {
  const data = storage()
  stubGlobals(t, {
    localStorage: {
      ...data,
      setItem(key, value) {
        if (key === 'hidden-action-profiles') throw new Error('Storage unavailable')
        data.setItem(key, value)
      },
    },
  })
  const state = mount(t, useActionProfiles)
  state.remove('pilot')
  assert.notEqual(state.message, '')
})
