import test from 'node:test'
import assert from 'node:assert/strict'
import { nextTick, ref } from 'vue'
import { createProfile, parseProfile, uniqueProfileName } from '../utils/layout-profiles.mjs'
import { load, mount, storage, stubGlobals } from './helpers.mjs'

const { useLayoutProfiles } = load('composables/useLayoutProfiles')
const keys = { library: 'profiles', active: 'active-profile', legacyLayout: 'legacy-layout' }
const widgets = ['game-session', 'actor-vitals', 'vehicle-fuel']

function setup(t, saved = {}) {
  stubGlobals(t, { localStorage: storage(saved) })
  const layout = Object.fromEntries(Object.keys(createProfile({}).layout).map((key) => [key, ref([])]))
  const profiles = mount(t, () => useLayoutProfiles(keys, widgets, layout))
  return { layout, profiles }
}

const file = (name, content) => ({ name, text: async () => content })

test('profile names stay unique, ignoring case', () => {
  assert.equal(uniqueProfileName('Combat', ['Mining']), 'Combat')
  assert.equal(uniqueProfileName('Combat', ['combat', 'Combat (2)']), 'Combat (3)')
  assert.equal(uniqueProfileName('a'.repeat(100), ['a'.repeat(72)]).length, 76)
})

test('exported profiles can be imported again, including older exports', () => {
  const profile = createProfile(
    {
      widgetOrder: ['vehicle-fuel', 42],
      actionCategories: [],
      actionProfileAdditions: { pilot: ['v_eject'] },
      actionProfileRemovals: { pilot: ['v_flightready'] },
    },
    'Combat',
  )
  assert.deepEqual(profile.layout.widgetOrder, ['vehicle-fuel'])
  assert.deepEqual(profile.layout.actionCategories, {})
  assert.deepEqual(parseProfile(JSON.stringify(profile)).layout, profile.layout)
  assert.deepEqual(parseProfile(JSON.stringify(profile)).layout.actionProfileAdditions, { pilot: ['v_eject'] })
  assert.deepEqual(parseProfile(JSON.stringify(profile)).layout.actionProfileRemovals, { pilot: ['v_flightready'] })
  assert.equal(parseProfile({ ...profile, format: 'legacy-app-profile' }).name, 'Combat')
})

test('profile action additions are saved and restored with the layout', async (t) => {
  const { layout, profiles } = setup(t)
  profiles.createNew('Combat')
  await nextTick()
  layout.actionProfileAdditions.value = { pilot: ['v_eject'] }
  layout.actionProfileRemovals.value = { pilot: ['v_flightready'] }
  await nextTick()
  const saved = JSON.parse(localStorage.getItem('profiles'))[0]
  assert.deepEqual(saved.layout.actionProfileAdditions, { pilot: ['v_eject'] })
  assert.deepEqual(saved.layout.actionProfileRemovals, { pilot: ['v_flightready'] })
  profiles.resetToDefault()
  assert.deepEqual(layout.actionProfileAdditions.value, {})
  assert.deepEqual(layout.actionProfileRemovals.value, {})
  profiles.select(saved.id)
  assert.deepEqual(layout.actionProfileAdditions.value.pilot, ['v_eject'])
  assert.deepEqual(layout.actionProfileRemovals.value.pilot, ['v_flightready'])
})

test('resetting all layouts clears every saved profile while keeping names and persists defaults', async (t) => {
  const { layout, profiles } = setup(t)
  profiles.createNew('Combat')
  await nextTick()
  layout.actionProfileAdditions.value = { pilot: ['v_eject'] }
  layout.actionProfileRemovals.value = { pilot: ['v_flightready'] }
  layout.actionOrder.value = ['v_eject', 'v_flightready']
  layout.hiddenWidgets.value = ['vehicle-fuel']
  await nextTick()
  profiles.createNew('Minage')
  await nextTick()
  layout.hiddenActions.value = ['v_eject']
  layout.actionCategories.value = { v_eject: 'Flight' }
  layout.metricOrder.value = { vehicle: ['fuel'] }
  await nextTick()

  profiles.resetAll()
  await nextTick()
  assert.equal(profiles.activeProfileId.value, 'default')
  assert.deepEqual(
    profiles.profiles.value.map(({ name }) => name),
    ['Combat', 'Minage'],
  )
  const defaults = {
    ...createProfile({}).layout,
    widgetOrder: widgets,
  }
  assert.deepEqual(
    profiles.profiles.value.map(({ layout: saved }) => saved),
    [defaults, defaults],
  )
  assert.deepEqual(JSON.parse(localStorage.getItem('legacy-layout')), defaults)
  assert.deepEqual(
    JSON.parse(localStorage.getItem('profiles')).map(({ layout: saved }) => saved),
    [defaults, defaults],
  )

  const reloadedLayout = Object.fromEntries(Object.keys(createProfile({}).layout).map((key) => [key, ref([])]))
  const reloaded = mount(t, () => useLayoutProfiles(keys, widgets, reloadedLayout))
  for (const profile of reloaded.profiles.value) {
    reloaded.select(profile.id)
    assert.deepEqual(reloadedLayout.widgetOrder.value, widgets)
    assert.deepEqual(reloadedLayout.actionOrder.value, [])
    assert.ok(Object.values(reloadedLayout.actionProfileAdditions.value).every((actions) => actions.length === 0))
    assert.ok(Object.values(reloadedLayout.actionProfileRemovals.value).every((actions) => actions.length === 0))
    assert.deepEqual(reloadedLayout.hiddenActions.value, [])
  }
})

test('a failed layout reset save is reported', (t) => {
  const data = storage()
  stubGlobals(t, {
    localStorage: {
      ...data,
      setItem() {
        throw new Error('Storage unavailable')
      },
    },
  })
  const layout = Object.fromEntries(Object.keys(createProfile({}).layout).map((key) => [key, ref([])]))
  const profiles = mount(t, () => useLayoutProfiles(keys, widgets, layout))
  profiles.resetAll()
  assert.match(profiles.message.value, /Impossible d’enregistrer/)
})

test('invalid profile files are rejected', () => {
  const profile = createProfile({})
  for (const value of ['not json', 'null', { ...profile, format: 'other' }, { ...profile, version: 99 }]) {
    assert.throws(() => parseProfile(value))
  }
})

test('the saved layout is restored with old widget identifiers migrated', (t) => {
  const { layout } = setup(t, {
    'legacy-layout': JSON.stringify({ widgetOrder: ['fuel', 'unknown'], hiddenWidgets: ['vitals'] }),
  })
  assert.deepEqual(layout.widgetOrder.value, ['vehicle-fuel', 'game-session', 'actor-vitals'])
  assert.deepEqual(layout.hiddenWidgets.value, ['actor-vitals'])
})

test('layout changes are saved to the active profile, and deleting it restores the default', async (t) => {
  const { layout, profiles } = setup(t)
  profiles.createNew('Combat')
  await nextTick()
  layout.hiddenActions.value = ['v_eject']
  await nextTick()
  assert.deepEqual(JSON.parse(localStorage.getItem('profiles'))[0].layout.hiddenActions, ['v_eject'])

  profiles.deleteActive()
  assert.equal(profiles.activeProfileId.value, 'default')
  assert.deepEqual(layout.hiddenActions.value, [])
  assert.equal(localStorage.getItem('profiles'), '[]')
})

test('importing keeps the valid files and reports the others', async (t) => {
  const { profiles } = setup(t)
  const valid = JSON.stringify(createProfile({}, 'Combat'))
  const input = { files: [file('a.json', valid), file('b.json', valid), file('broken.json', '{')], value: 'x' }
  await profiles.importFiles({ target: input })
  assert.deepEqual(
    profiles.profiles.value.map((profile) => profile.name),
    ['Combat', 'Combat (2)'],
  )
  assert.equal(profiles.activeProfileId.value, profiles.profiles.value[1].id)
  assert.match(profiles.message.value, /broken\.json/)
  assert.equal(input.value, '')
})

test('corrupted storage is reported without breaking the page', (t) => {
  const { profiles } = setup(t, { profiles: '{' })
  assert.notEqual(profiles.message.value, '')
  assert.deepEqual(profiles.profiles.value, [])
})
