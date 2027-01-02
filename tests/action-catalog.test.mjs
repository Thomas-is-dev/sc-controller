import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { compileScript, parse } from '@vue/compiler-sfc'
import { renderToString } from '@vue/server-renderer'
import { transformSync } from 'esbuild'
import * as vue from 'vue'
import { actionLabel, matchesActionSearch } from '../utils/action-labels.mjs'
import { stubGlobals } from './helpers.mjs'

const source = readFileSync(new URL('../components/tabs/ActionsTab.vue', import.meta.url), 'utf8')
const descriptor = parse(source, { filename: 'components/tabs/ActionsTab.vue' }).descriptor
const script = compileScript(descriptor, { id: 'action-catalog-test', inlineTemplate: true }).content
const compiled = transformSync(script, { loader: 'ts', format: 'cjs' }).code
const require = createRequire(import.meta.url)

async function render({ editing = true, search = '', lang = 'fr', debug = false, capture } = {}) {
  const actions = [
    { actionName: 'visor_wipe', category: 'Character', holdable: false },
    { actionName: 'v_eject', category: 'Ship', holdable: false },
    { actionName: 'v_flightready', category: 'Flight', holdable: false },
  ]
  const state = {
    connection: { status: 'connected' },
    layout: { customizing: editing },
    gameActions: { list: actions, loaded: true },
    actionProfiles: { debugMode: debug, selected: 'pilot', colors: { pilot: '#fff' } },
    board: { groups: [], selectedActions: [], profileActions: [actions[1]], ...capture?.board },
    cardDrag: {},
  }
  const stub = { __esModule: true, default: { render: () => vue.h('div', 'Existing panel') } }
  const modules = {
    vue: { ...vue, ref: (value) => vue.ref(value === '' ? search : value) },
    '../../composables/useAppState': { useAppState: () => state },
    '../../composables/useActionSelection': { useActionSelection: () => ({ box: null }) },
    '../../composables/useCardDrag': {
      useCardDrag: (_board, options) => {
        if (capture) capture.drop = options.externalDrop.drop
        if (capture?.initialHover) options.externalDrop.hover('visor_wipe', capture.initialHover, 10, 20)
        return { dragged: null, target: '' }
      },
    },
    '../../i18n': { language: vue.ref(lang), t: (text) => text },
    '../../utils/action-labels.mjs': { actionLabel, matchesActionSearch },
    '../actions/ActionCard.vue': stub,
    '../actions/ActionProfileRail.vue': stub,
  }
  const module = { exports: {} }
  new Function('require', 'module', 'exports', compiled)((id) => modules[id] ?? require(id), module, module.exports)
  return renderToString(vue.createSSRApp(module.exports.default))
}

test('the catalog appears only while editing and includes actions outside the current profile', async () => {
  const normal = await render({ editing: false })
  assert.doesNotMatch(normal, /action-catalog/)
  assert.doesNotMatch(normal, /data-remove-action/)
  assert.match(normal, /Existing panel/)

  const editing = await render()
  assert.match(editing, /Nettoyer la visière/)
  assert.match(editing, /visor_wipe/)
  assert.match(editing, /Éjection/)
  assert.ok(editing.indexOf('v_eject') < editing.indexOf('v_flightready'))
  assert.ok(editing.indexOf('v_flightready') < editing.indexOf('visor_wipe'))
  assert.match(editing, /Existing panel/)
  assert.match(editing, /data-remove-action/)
  assert.doesNotMatch(await render({ debug: true }), /data-remove-action/)
})

test('an empty profile displays a centered message and an edit-mode hint', async () => {
  const capture = { board: { profileActions: [] } }
  const normal = await render({ editing: false, capture })
  assert.match(normal, /action-profile-empty/)
  assert.match(normal, /Aucune action affichée dans ce profil/)
  assert.doesNotMatch(normal, /Glissez une action ici pour l’ajouter/)
  const editing = await render({ capture })
  assert.match(editing, /Glissez une action ici pour l’ajouter/)
  assert.doesNotMatch(await render(), /action-profile-empty/)
  assert.doesNotMatch(await render({ debug: true, capture }), /action-profile-empty/)
})

test('the empty message gives way to the insertion preview', async (t) => {
  const capture = {
    initialHover: { contains: () => true },
    board: {
      profileActions: [],
      previewProfileActions: (name) => [{ actionName: name, category: 'Character', holdable: false }],
    },
  }
  stubGlobals(t, { document: { elementFromPoint: () => ({ closest: () => null }) } })
  const html = await render({ capture })
  assert.match(html, /data-catalog-slot/)
  assert.doesNotMatch(html, /action-profile-empty/)
})

test('dragging over a profile shows an insertion slot and dropping on it keeps the previewed target', async (t) => {
  const calls = []
  const capture = {
    initialHover: { contains: () => true },
    board: {
      previewProfileActions: (name, target, position) => {
        assert.equal(name, 'visor_wipe')
        assert.equal(target, 'v_eject')
        assert.equal(position, 'before')
        return [
          { actionName: name, category: 'Character', holdable: false },
          { actionName: target, category: 'Ship', holdable: false },
        ]
      },
      addToProfile: (...args) => calls.push(args),
    },
  }
  let hit = {
    dataset: { action: 'v_eject' },
    hasAttribute: () => false,
    getBoundingClientRect: () => ({ left: 0, width: 40 }),
  }
  stubGlobals(t, {
    document: {
      elementFromPoint: () => ({
        closest: (selector) => (selector === '[data-remove-action]' ? null : hit),
      }),
    },
  })
  const html = await render({ capture })
  assert.match(html, /data-catalog-slot/)
  assert.match(html, /data-catalog-target="v_eject"/)
  assert.match(html, /data-catalog-position="before"/)
  assert.ok(html.indexOf('catalog-insertion-slot') < html.lastIndexOf('Existing panel'))
  hit = { dataset: { catalogTarget: 'v_eject', catalogPosition: 'before' }, hasAttribute: () => true }
  capture.drop('visor_wipe', capture.initialHover, 10, 20)
  assert.deepEqual(calls, [['visor_wipe', 'v_eject', 'before']])
})

test('the catalog searches translated names and identifiers independently of the current profile', async () => {
  const translated = await render({ search: 'visiere' })
  assert.match(translated, /visor_wipe/)
  assert.doesNotMatch(translated, /v_eject/)
  assert.match(translated, /Existing panel/)

  const identifier = await render({ search: 'EJECT', lang: 'en' })
  assert.match(identifier, /Eject/)
  assert.match(identifier, /v_eject/)
  assert.doesNotMatch(identifier, /visor_wipe/)
  assert.match(await render({ search: 'not-found' }), /Aucune action trouvée/)
})

test('dropping on a profile or debug category invokes the corresponding board operation', async (t) => {
  const calls = []
  const capture = {
    board: {
      addToProfile: (...args) => calls.push(['add', ...args]),
      moveToCategory: (...args) => calls.push(['category', ...args]),
      setVisible: (...args) => calls.push(['visible', ...args]),
    },
  }
  let hit = {
    dataset: { action: 'v_eject' },
    hasAttribute: () => false,
    getBoundingClientRect: () => ({ left: 0, width: 40 }),
  }
  let overTrash = false
  const panel = { contains: () => true }
  stubGlobals(t, {
    document: {
      elementFromPoint: () => ({
        closest: (selector) => (selector === '[data-remove-action]' ? (overTrash ? {} : null) : hit),
      }),
    },
  })

  await render({ capture })
  capture.drop('visor_wipe', panel, 10, 20)
  assert.deepEqual(calls, [['add', 'visor_wipe', 'v_eject', 'before']])
  overTrash = true
  capture.drop('visor_wipe', panel, 10, 20)
  assert.equal(calls.length, 1)
  overTrash = false

  hit = { dataset: { dropCategory: 'Ship' }, hasAttribute: () => false }
  await render({ capture, debug: true })
  capture.drop('visor_wipe', panel, 10, 20)
  assert.deepEqual(calls.slice(1), [
    ['category', 'visor_wipe', 'Ship'],
    ['visible', 'visor_wipe', true],
  ])
})
