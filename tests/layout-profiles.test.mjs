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
  const profile = createProfile({ widgetOrder: ['vehicle-fuel', 42], actionCategories: [] }, 'Combat')
  assert.deepEqual(profile.layout.widgetOrder, ['vehicle-fuel'])
  assert.deepEqual(profile.layout.actionCategories, {})
  assert.deepEqual(parseProfile(JSON.stringify(profile)).layout, profile.layout)
  assert.equal(parseProfile({ ...profile, format: 'legacy-app-profile' }).name, 'Combat')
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
