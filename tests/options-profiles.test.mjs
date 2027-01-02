import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { compileScript, parse } from '@vue/compiler-sfc'
import { transformSync } from 'esbuild'
import { createRenderer, h, nextTick, reactive } from 'vue'

const source = readFileSync(new URL('../components/tabs/OptionsTab.vue', import.meta.url), 'utf8')
const descriptor = parse(source, { filename: 'components/tabs/OptionsTab.vue' }).descriptor
const script = compileScript(descriptor, { id: 'options-profiles-test', inlineTemplate: true }).content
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

test('action profile colors follow visible profile order and restored profiles retain their colors', async (t) => {
  const ship = { id: 'ship', label: 'Vaisseau' }
  const pilot = { id: 'pilot', label: 'Pilote' }
  const actionProfiles = reactive({
    ordered: [ship],
    hidden: ['pilot'],
    colors: { pilot: '#123456', ship: '#abcdef' },
    message: '',
    restoreOrder() {},
    restoreProfiles() {
      this.ordered.push(pilot)
      this.hidden = []
    },
    setColor(id, color) {
      this.colors[id] = color
    },
  })
  const modules = {
    '#imports': { useRouter: () => ({}) },
    '../../composables/useAppState': {
      useAppState: () => ({ layout: { profiles: {} }, actionProfiles, wakeLock: {} }),
    },
    '../../i18n': { t: (text, params = {}) => text.replace(/\{(\w+)\}/g, (_match, key) => params[key]) },
    '../layout-profiles/LayoutProfileToolbar.vue': { __esModule: true, default: { render: () => null } },
  }
  const module = { exports: {} }
  new Function('require', 'module', 'exports', compiled)((id) => modules[id] ?? require(id), module, module.exports)
  const root = { children: [] }
  const app = renderer.createApp(module.exports.default)
  app.mount(root)
  t.after(() => app.unmount())
  const findAll = (predicate, node = root) => [
    ...(predicate(node) ? [node] : []),
    ...(node.children?.flatMap((child) => findAll(predicate, child)) ?? []),
  ]
  const colorInputs = () => findAll((node) => node.type === 'input' && node.props.type === 'color')

  assert.deepEqual(
    colorInputs().map((input) => input.props['aria-label']),
    ['Couleur du profil Vaisseau'],
  )
  const restore = findAll((node) => node.type === 'button' && node.text === 'Rétablir les profils supprimés')[0]
  restore.props.onClick()
  await nextTick()
  assert.deepEqual(
    colorInputs().map((input) => [input.props['aria-label'], input.props.value]),
    [
      ['Couleur du profil Vaisseau', '#abcdef'],
      ['Couleur du profil Pilote', '#123456'],
    ],
  )
  assert.equal(findAll((node) => node.type === 'button' && node.text === 'Rétablir les profils supprimés').length, 0)
  colorInputs()[1].props.onChange({ target: { value: '#654321' } })
  assert.equal(actionProfiles.colors.pilot, '#654321')
})

test('the reset button resets both layout and action profiles', (t) => {
  const calls = []
  const modules = {
    '#imports': { useRouter: () => ({}) },
    '../../composables/useAppState': {
      useAppState: () => ({
        layout: { profiles: { resetAll: () => calls.push('layouts') } },
        actionProfiles: { ordered: [], hidden: [], colors: {}, resetAll: () => calls.push('actions') },
        wakeLock: {},
      }),
    },
    '../../i18n': { t: (text) => text },
    '../layout-profiles/LayoutProfileToolbar.vue': {
      __esModule: true,
      default: {
        emits: ['reset'],
        render() {
          return h('button', { onClick: () => this.$emit('reset') }, 'Reset')
        },
      },
    },
  }
  const module = { exports: {} }
  new Function('require', 'module', 'exports', compiled)((id) => modules[id] ?? require(id), module, module.exports)
  const root = { children: [] }
  const app = renderer.createApp(module.exports.default)
  app.mount(root)
  t.after(() => app.unmount())
  const find = (node) =>
    node.type === 'button' && node.text === 'Reset' ? node : node.children?.map(find).find(Boolean)
  find(root).props.onClick()
  assert.deepEqual(calls, ['layouts', 'actions'])
})
