import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { compileScript, parse } from '@vue/compiler-sfc'
import { buildSync } from 'esbuild'
import { createRenderer, h } from 'vue'

const componentPath = fileURLToPath(new URL('../components/connection/ConnectionPanel.vue', import.meta.url))
const descriptor = parse(readFileSync(componentPath, 'utf8'), { filename: componentPath }).descriptor
const source = compileScript(descriptor, { id: 'connection-test', inlineTemplate: true }).content
const code = buildSync({
  stdin: {
    contents: source,
    loader: 'ts',
    resolveDir: fileURLToPath(new URL('../components/connection/', import.meta.url)),
  },
  bundle: true,
  platform: 'node',
  format: 'cjs',
  external: ['vue'],
  write: false,
}).outputFiles[0].text
const module = { exports: {} }
new Function('require', 'module', 'exports', code)(createRequire(import.meta.url), module, module.exports)
const ConnectionPanel = module.exports.default

const renderer = createRenderer({
  createElement: (type) => ({
    type,
    props: {},
    children: [],
    getBoundingClientRect: () => ({ left: 0, top: 0, right: 100, bottom: 40 }),
    click() {
      if (this.props.disabled) return
      this.props.onClick?.({})
      if (this.props.type === 'submit') {
        let parent = this.parent
        while (parent && parent.type !== 'form') parent = parent.parent
        parent?.props.onSubmit({ preventDefault() {} })
      }
    },
  }),
  createText: (text) => ({ text }),
  createComment: (text) => ({ text }),
  setText: (node, text) => (node.text = text),
  setElementText: (node, text) => (node.text = text),
  patchProp: (node, key, _old, value) => (node.props[key] = value),
  insert(node, parent) {
    node.parent = parent
    parent.children.push(node)
  },
  remove() {},
  parentNode: (node) => node.parent,
  nextSibling: () => null,
})

function setup(t) {
  const events = { toggle: 0, connect: 0 }
  const root = { children: [] }
  const app = renderer.createApp({
    render: () =>
      h(ConnectionPanel, {
        address: '127.0.0.1:2942',
        password: 'synthetic',
        remember: true,
        showPassword: false,
        connecting: false,
        onTogglePassword: () => events.toggle++,
        onConnect: () => events.connect++,
      }),
  })
  app.mount(root)
  t.after(() => app.unmount())
  const find = (node, predicate) =>
    predicate(node) ? node : node.children?.map((child) => find(child, predicate)).find(Boolean)
  const password = find(root, (node) => node.type === 'span' && node.props.class === 'password-field')
  const show = find(password, (node) => node.type === 'button')
  const submit = find(root, (node) => node.type === 'button' && node.props.class === 'primary connection-submit')
  return { show, submit, events }
}

function touch(button, handler, x, y, active = true) {
  const point = { identifier: 1, clientX: x, clientY: y }
  const event = {
    currentTarget: button,
    touches: active ? [point] : [],
    changedTouches: [point],
    preventDefault() {
      this.defaultPrevented = true
    },
  }
  button.props[handler](event)
  return event
}

test('touching either connection button activates it once without relying on a native click', (t) => {
  const { show, submit, events } = setup(t)
  for (const button of [show, submit]) {
    assert.equal(touch(button, 'onTouchstart', 10, 10).defaultPrevented, true)
    assert.equal(touch(button, 'onTouchend', 10, 10, false).defaultPrevented, true)
  }
  assert.deepEqual(events, { toggle: 1, connect: 1 })
})

test('moving, cancelling or releasing outside a button does not activate it', (t) => {
  const { show, submit, events } = setup(t)
  touch(show, 'onTouchstart', 10, 10)
  touch(show, 'onTouchmove', 30, 10)
  touch(show, 'onTouchend', 10, 10, false)
  touch(submit, 'onTouchstart', 10, 10)
  submit.props.onTouchcancel()
  touch(submit, 'onTouchend', 10, 10, false)
  touch(submit, 'onTouchstart', 95, 10)
  touch(submit, 'onTouchend', 105, 10, false)
  assert.deepEqual(events, { toggle: 0, connect: 0 })
})

test('ordinary button activation still works', (t) => {
  const { show, submit, events } = setup(t)
  show.click()
  submit.click()
  assert.deepEqual(events, { toggle: 1, connect: 1 })
})
