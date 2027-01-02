import test from 'node:test'
import assert from 'node:assert/strict'
import { reactive } from 'vue'
import { load, mount, stubGlobals } from './helpers.mjs'

const { useActionSelection } = load('composables/useActionSelection')

test('a mouse rectangle selects intersecting cards and Escape restores the previous selection', (t) => {
  class Element {
    closest() {
      return null
    }
  }
  const window = new EventTarget()
  stubGlobals(t, { window, Element })
  const state = reactive({
    selectedActions: ['existing'],
    selectActions(names) {
      state.selectedActions = names
    },
    removeSelectedActions() {},
  })
  const marquee = mount(t, () => useActionSelection(state, () => true))
  const card = (name, left, top) => ({
    dataset: { action: name },
    getBoundingClientRect: () => ({ left, top, right: left + 40, bottom: top + 40 }),
  })
  const grid = { querySelectorAll: () => [card('first', 10, 10), card('second', 60, 10)] }
  const start = (shiftKey = false) =>
    marquee.start({
      button: 0,
      isPrimary: true,
      pointerType: 'mouse',
      pointerId: 1,
      target: new Element(),
      currentTarget: grid,
      clientX: 0,
      clientY: 0,
      shiftKey,
      preventDefault() {},
    })
  const pointer = (type, x, y) => {
    const event = new Event(type)
    Object.assign(event, { pointerId: 1, clientX: x, clientY: y })
    window.dispatchEvent(event)
  }

  start()
  pointer('pointermove', 55, 55)
  assert.deepEqual(state.selectedActions, ['first'])
  assert.equal(marquee.box.width, '55px')
  const escape = new Event('keydown')
  Object.assign(escape, { key: 'Escape' })
  window.dispatchEvent(escape)
  assert.deepEqual(state.selectedActions, ['existing'])
  assert.equal(marquee.box, null)

  start(true)
  pointer('pointermove', 110, 55)
  pointer('pointerup', 110, 55)
  assert.deepEqual(state.selectedActions, ['existing', 'first', 'second'])
  assert.equal(marquee.box, null)
})

test('Delete removes the selection only in edit mode and outside editable fields', (t) => {
  class Element {
    constructor(blocked = false) {
      this.blocked = blocked
    }
    closest() {
      return this.blocked ? this : null
    }
  }
  class HTMLElement extends Element {
    isContentEditable = false
  }
  const handlers = new Map()
  const window = {
    addEventListener: (type, handler) => handlers.set(type, handler),
    removeEventListener: (type) => handlers.delete(type),
  }
  stubGlobals(t, { window, Element, HTMLElement })
  let enabled = true
  let removed = 0
  const state = reactive({
    selectedActions: ['first', 'second'],
    selectActions(names) {
      state.selectedActions = names
    },
    removeSelectedActions() {
      removed++
    },
  })
  mount(t, () => useActionSelection(state, () => enabled))
  const press = (target, modifiers = {}) => {
    let prevented = false
    handlers.get('keydown')({
      key: 'Delete',
      target,
      preventDefault: () => (prevented = true),
      ...modifiers,
    })
    return prevented
  }
  assert.equal(press(new HTMLElement(true)), false)
  assert.equal(press(new HTMLElement(), { ctrlKey: true }), false)
  enabled = false
  assert.equal(press(new HTMLElement()), false)
  enabled = true
  assert.equal(press(new HTMLElement()), true)
  assert.equal(removed, 1)
  state.selectedActions = []
  assert.equal(press(new HTMLElement()), false)
  assert.equal(removed, 1)
})
