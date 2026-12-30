import test from 'node:test'
import assert from 'node:assert/strict'
import { actionCategory, moveAction, originalActionCategory } from '../utils/action-layout.mjs'

const flight = { actionName: 'landing', category: 'flight' }
const combat = { actionName: 'fire', category: 'combat' }
const flightOther = { actionName: 'lights', category: 'flight' }

test('moving an action across categories updates its local group and order', () => {
  const initial = ['landing', 'fire', 'lights']
  const moved = moveAction(initial, flight, combat, {})
  assert.deepEqual(initial, ['landing', 'fire', 'lights'])
  assert.deepEqual(moved.order, ['fire', 'landing', 'lights'])
  assert.equal(actionCategory(flight, moved.overrides), 'combat')
  assert.equal(originalActionCategory(flight), 'flight')

  const restored = moveAction(moved.order, flight, flightOther, moved.overrides)
  assert.equal(actionCategory(flight, restored.overrides), 'flight')
  assert.equal(Object.hasOwn(restored.overrides, 'landing'), false)
})

test('reordering within a category preserves overrides and ignores invalid targets', () => {
  const overrides = { landing: 'combat' }
  const reordered = moveAction(['landing', 'fire'], flight, combat, overrides)
  assert.deepEqual(reordered.order, ['fire', 'landing'])
  assert.equal(actionCategory(flight, reordered.overrides), 'combat')
  assert.deepEqual(moveAction(['landing'], flight, combat, overrides).order, ['landing'])
})

test('unknown categories and unusual action names remain safe', () => {
  const action = { actionName: '__proto__', category: '' }
  const moved = moveAction(['__proto__', 'fire'], action, combat, {})
  assert.equal(originalActionCategory(action), 'Autre')
  assert.equal(actionCategory(action, moved.overrides), 'combat')
  assert.equal(Object.getPrototypeOf(moved.overrides), Object.prototype)
})
