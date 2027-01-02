import test from 'node:test'
import assert from 'node:assert/strict'
import { load, mount, stubGlobals } from './helpers.mjs'

const { useCardDrag } = load('composables/useCardDrag')

test('dragging to a destination or trash works and escape cancels it', async (t) => {
  const window = new EventTarget()
  window.innerHeight = 800
  const element = () => ({
    style: { setProperty() {} },
    classList: { add() {}, remove() {} },
    setAttribute() {},
    appendChild(child) {
      return child
    },
    remove() {},
  })
  const panel = { closest: () => panel }
  let hit = null
  const document = {
    body: element(),
    createElement: element,
    elementFromPoint: () => hit,
    querySelector: () => null,
    scrollingElement: null,
  }
  stubGlobals(t, {
    window,
    document,
    navigator: {},
    CSS: { escape: (value) => value },
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    requestAnimationFrame: () => 1,
    cancelAnimationFrame: () => {},
  })
  const drops = []
  const hovers = []
  const drag = mount(t, () =>
    useCardDrag(
      { move() {}, snapshot: () => () => {} },
      {
        itemAttribute: 'data-action',
        resolveId: (id) => id,
        externalDrop: {
          selector: '.destination',
          hover: (...args) => hovers.push(args),
          drop: (...args) => drops.push(args),
        },
      },
    ),
  )
  const card = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 40 }), parentElement: null }
  const start = () =>
    drag.press(
      {
        button: 0,
        isPrimary: true,
        pointerId: 1,
        pointerType: 'mouse',
        clientX: 10,
        clientY: 10,
        currentTarget: card,
        target: { closest: () => null },
      },
      'v_eject',
      'Éjection',
    )
  const pointer = (type) => {
    const event = new Event(type)
    Object.assign(event, { pointerId: 1, clientX: 100, clientY: 100 })
    window.dispatchEvent(event)
  }

  start()
  pointer('pointermove')
  pointer('pointerup')
  assert.equal(drops.length, 0)

  hit = panel
  start()
  pointer('pointermove')
  assert.equal(drag.target, 'external')
  assert.deepEqual(hovers.at(-1), ['v_eject', panel, 100, 100])
  pointer('pointerup')
  assert.deepEqual(drops[0], ['v_eject', panel, 100, 100])
  assert.deepEqual(hovers.at(-1), ['v_eject', null, 100, 100])

  start()
  pointer('pointermove')
  const escape = new Event('keydown')
  Object.assign(escape, { key: 'Escape' })
  window.dispatchEvent(escape)
  assert.equal(drops.length, 1)
  assert.equal(drag.target, '')
  assert.deepEqual(hovers.at(-1), ['v_eject', null, 100, 100])

  const removed = []
  const cardDrag = mount(t, () =>
    useCardDrag(
      { move() {}, snapshot: () => () => {} },
      {
        itemAttribute: 'data-action',
        resolveId: (id) => id,
        dropZone: { selector: '.trash', drop: (id) => removed.push(id) },
      },
    ),
  )
  const trash = { closest: (selector) => (selector === '.trash' ? trash : null) }
  hit = trash
  const startCard = () =>
    cardDrag.press(
      {
        button: 0,
        isPrimary: true,
        pointerId: 1,
        pointerType: 'mouse',
        clientX: 10,
        clientY: 10,
        currentTarget: card,
        target: { closest: () => null },
      },
      'v_eject',
      'Éjection',
    )
  startCard()
  pointer('pointermove')
  assert.equal(cardDrag.target, 'drop-zone')
  window.dispatchEvent(escape)
  assert.deepEqual(removed, [])
  startCard()
  pointer('pointermove')
  pointer('pointerup')
  assert.deepEqual(removed, ['v_eject'])
  await new Promise((resolve) => setTimeout(resolve, 80))
})
