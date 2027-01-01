import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { compileScript, parse } from '@vue/compiler-sfc'
import { transformSync } from 'esbuild'
import { computed, createRenderer, h, nextTick, reactive, ref } from 'vue'

const source = readFileSync(new URL('../layouts/default.vue', import.meta.url), 'utf8')
const descriptor = parse(source, { filename: 'layouts/default.vue' }).descriptor
const script = compileScript(descriptor, { id: 'app-navigation-test', inlineTemplate: true }).content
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

function setup(t, status, tab, languageReady = true) {
  const state = reactive({ connection: { status }, languageReady })
  const route = reactive({ params: { tab } })
  const component = (name) => ({ render: () => h('div', { 'data-test': name }) })
  const stub = (name) => ({ __esModule: true, default: component(name) })
  const language = ref('fr')
  let head
  const modules = {
    '#imports': {
      useRouter: () => ({ currentRoute: computed(() => route) }),
      useHead: (getHead) => {
        head = computed(getHead)
      },
    },
    '../components/connection/ConnectionPanel.vue': stub('connection'),
    '../components/layout/AboutDialog.vue': stub('about'),
    '../components/layout/AppSidebar.vue': stub('sidebar'),
    '../components/layout/LanguageSelect.vue': stub('language'),
    '../composables/useAppState': { provideAppState: () => state },
    '../config/app': { config: { title: 'Title' } },
    '../config/tabs': {
      tabs: [
        { id: 'telemetry', label: 'Télém.', title: 'Télémétrie', component: component('telemetry') },
        { id: 'actions', label: 'Actions', component: component('actions') },
      ],
    },
    '../i18n': {
      language,
      t: (text) =>
        language.value === 'en' ? ({ Connexion: 'Connection', Télémétrie: 'Telemetry' }[text] ?? text) : text,
    },
  }
  const module = { exports: {} }
  new Function('require', 'module', 'exports', compiled)((id) => modules[id] ?? require(id), module, module.exports)
  const root = { children: [] }
  const app = renderer.createApp({
    render: () => h(module.exports.default, null, { default: () => h('div', { 'data-test': 'page' }) }),
  })
  app.component('NuxtLink', {
    props: { to: { type: String, required: true } },
    setup(props, { slots }) {
      return () =>
        h(
          'a',
          {
            href: props.to,
            onClick: () => {
              route.params.tab = props.to === '/' ? undefined : props.to.slice(1)
            },
          },
          slots.default?.(),
        )
    },
  })
  app.mount(root)
  t.after(() => app.unmount())
  const find = (predicate, node = root) =>
    predicate(node) ? node : node.children?.map((child) => find(predicate, child)).find(Boolean)
  return { state, route, find, head, language }
}

test('a direct tab link stays selected while waiting for a connection', async (t) => {
  const { state, route, find } = setup(t, 'disconnected', 'actions')
  assert.ok(find((node) => node.props?.['data-test'] === 'connection'))
  state.connection.status = 'connected'
  await nextTick()
  assert.equal(route.params.tab, 'actions')
  assert.ok(find((node) => node.props?.['data-test'] === 'sidebar'))
  assert.ok(find((node) => node.props?.['data-test'] === 'page'))
})

test('the connection screen waits until the saved language is restored', async (t) => {
  const { state, find, language } = setup(t, 'disconnected', 'actions', false)
  assert.equal(
    find((node) => node.props?.['data-test'] === 'connection'),
    undefined,
  )
  assert.equal(
    find((node) => node.props?.['data-test'] === 'language'),
    undefined,
  )
  language.value = 'en'
  state.languageReady = true
  await nextTick()
  assert.ok(find((node) => node.props?.['data-test'] === 'connection'))
  assert.ok(find((node) => node.props?.['data-test'] === 'language'))
})

test('the title follows the visible screen and language', async (t) => {
  const { state, route, head, language } = setup(t, 'disconnected', 'actions')
  assert.equal(head.value.title, 'Connexion')
  state.connection.status = 'connected'
  await nextTick()
  assert.equal(head.value.title, 'Actions')
  route.params.tab = 'telemetry'
  await nextTick()
  assert.equal(head.value.title, 'Télémétrie')
  language.value = 'en'
  await nextTick()
  assert.equal(head.value.title, 'Telemetry')
  state.connection.status = 'disconnected'
  await nextTick()
  assert.equal(head.value.title, 'Connection')
})
