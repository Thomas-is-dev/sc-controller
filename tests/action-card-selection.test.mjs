import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { compileScript, parse } from '@vue/compiler-sfc'
import { transformSync } from 'esbuild'
import { createRenderer, h, nextTick, reactive, ref } from 'vue'
import { actionLabel } from '../utils/action-labels.mjs'
import { originalActionCategory } from '../utils/action-layout.mjs'

const source = readFileSync(new URL('../components/actions/ActionCard.vue', import.meta.url), 'utf8')
const descriptor = parse(source, { filename: 'components/actions/ActionCard.vue' }).descriptor
const script = compileScript(descriptor, { id: 'action-card-selection-test', inlineTemplate: true }).content
const compiled = transformSync(script, { loader: 'ts', format: 'cjs' }).code
const require = createRequire(import.meta.url)
const renderer = createRenderer({
  createElement: (type) => ({ type, props: {}, children: [] }),
  createText: (text) => ({ text }),
  createComment: (text) => ({ text }),
  setText: (node, text) => (node.text = text),
  setElementText: (node, text) => {
    node.text = text
    node.children = []
  },
  patchProp: (node, key, _old, value) => (node.props[key] = value),
  insert(node, parent, anchor) {
    if (node.parent) this.remove(node)
    node.parent = parent
    const index = anchor ? parent.children.indexOf(anchor) : -1
    parent.children.splice(index < 0 ? parent.children.length : index, 0, node)
  },
  remove(node) {
    if (!node.parent) return
    const index = node.parent.children.indexOf(node)
    if (index >= 0) node.parent.children.splice(index, 1)
    node.parent = null
  },
  parentNode: (node) => node.parent,
  nextSibling: (node) => node.parent?.children[node.parent.children.indexOf(node) + 1] ?? null,
})

function setup(t) {
  let drags = 0
  const runs = []
  const state = reactive({
    connection: { status: 'connected' },
    layout: { customizing: true, hiddenActions: [] },
    gameActions: {
      messages: {},
      busy: {},
      holdDurations: {},
      run(action) {
        runs.push({ action, holdMs: this.holdDurations[action.actionName] })
      },
    },
    actionProfiles: { debugMode: false },
    board: {
      selectedActions: [],
      toggleActionSelection(name) {
        this.selectedActions = this.selectedActions.includes(name) ? [] : [name]
      },
    },
    cardDrag: { dragged: null, target: '', press: () => drags++ },
  })
  const modules = {
    '../../composables/useAppState': { useAppState: () => state },
    '../../i18n': {
      language: ref('fr'),
      t: (text, params = {}) => text.replace(/\{(\w+)\}/g, (_match, key) => params[key]),
    },
    '../../utils/action-labels.mjs': { actionLabel },
    '../../utils/action-layout.mjs': { originalActionCategory },
  }
  const module = { exports: {} }
  new Function('require', 'module', 'exports', compiled)((id) => modules[id] ?? require(id), module, module.exports)
  const root = { children: [] }
  const app = renderer.createApp({
    render: () => h(module.exports.default, { action: { actionName: 'v_eject', category: 'Ship', holdable: true } }),
  })
  app.mount(root)
  t.after(() => app.unmount())
  const find = (predicate, node = root) =>
    predicate(node) ? node : node.children?.map((child) => find(predicate, child)).find(Boolean)
  return { state, find, runs, dragCount: () => drags }
}

test('shift-click and the selection checkbox toggle a card without starting a drag', async (t) => {
  const { state, find, dragCount } = setup(t)
  const article = find((node) => node.type === 'article')
  const event = { shiftKey: true, target: { closest: () => null }, preventDefault() {} }
  article.props.onPointerdown(event)
  article.props.onClick(event)
  assert.equal(dragCount(), 0)
  assert.deepEqual(state.board.selectedActions, ['v_eject'])
  await nextTick()
  assert.match(article.props.class, /action-selected/)

  const checkbox = find((node) => node.props?.['aria-label'] === 'Sélectionner Éjection')
  checkbox.props.onChange()
  assert.deepEqual(state.board.selectedActions, [])
  article.props.onPointerdown({ shiftKey: false })
  assert.equal(dragCount(), 1)
})

test('triggering an action preserves its configured hold duration', async (t) => {
  const { state, find, runs } = setup(t)
  state.layout.customizing = false
  await nextTick()
  const hold = find((node) => node.type === 'input' && node.props?.type === 'number')
  hold.props.onInput({ target: { value: '1250' } })
  const trigger = find((node) => node.props?.['aria-label'] === 'Déclencher Éjection')
  trigger.props.onClick()
  assert.equal(runs[0].holdMs, 1250)
  assert.equal(state.gameActions.holdDurations.v_eject, 1250)
})
