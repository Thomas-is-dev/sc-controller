import test from 'node:test'
import assert from 'node:assert/strict'
import { nextTick, shallowRef } from 'vue'
import { load, mount, stubGlobals } from './helpers.mjs'

const { useCompactGrid } = load('composables/useCompactGrid')

test('compact grid sizes cards again when they resize or the visible cards change', async (t) => {
  const observers = []
  class Element {
    constructor(height) {
      this.height = height
      this.style = {}
    }

    getBoundingClientRect() {
      return { height: this.height }
    }
  }
  class Observer {
    constructor(callback) {
      this.callback = callback
      this.observed = new Set()
      observers.push(this)
    }

    observe(element) {
      this.observed.add(element)
    }

    disconnect() {
      this.observed.clear()
    }

    resize(element) {
      this.callback([{ target: element }])
    }
  }
  stubGlobals(t, {
    HTMLElement: Element,
    ResizeObserver: Observer,
    getComputedStyle: () => ({ gridAutoRows: '4px', columnGap: '16px' }),
  })

  const first = new Element(101)
  const second = new Element(204)
  const classes = new Set()
  const element = {
    children: [first, second],
    classList: { add: (name) => classes.add(name) },
  }
  first.parentElement = element
  second.parentElement = element
  const grid = shallowRef(null)
  const items = shallowRef(['first', 'second'])
  mount(t, () => useCompactGrid(grid, items))
  grid.value = element
  await nextTick()
  const observer = observers[0]

  assert.ok(classes.has('compact-grid'))
  assert.equal(first.style.gridRowEnd, 'span 30')
  assert.equal(second.style.gridRowEnd, 'span 55')
  assert.deepEqual([...observer.observed], [first, second])

  first.height = 140
  observer.resize(first)
  assert.equal(first.style.gridRowEnd, 'span 39')

  element.children = [second]
  items.value = ['second']
  await nextTick()
  assert.deepEqual([...observer.observed], [second])
})

test('compact grid leaves the regular grid intact without ResizeObserver', async (t) => {
  stubGlobals(t, { ResizeObserver: undefined })
  const grid = shallowRef(null)
  const items = shallowRef([])
  const classes = new Set()
  mount(t, () => useCompactGrid(grid, items))
  grid.value = { classList: { add: (name) => classes.add(name) } }
  await nextTick()
  assert.equal(classes.size, 0)
})
