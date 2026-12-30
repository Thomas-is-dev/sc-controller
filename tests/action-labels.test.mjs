import test from 'node:test'
import assert from 'node:assert/strict'
import { actionLabel, matchesActionSearch } from '../utils/action-labels.mjs'

test('labels documented actions and keeps unknown identifiers readable', () => {
  assert.equal(actionLabel('visor_wipe'), 'Nettoyer la visière')
  assert.equal(actionLabel('v_toggle_landing_system'), 'Déployer ou rentrer le train d’atterrissage')
  assert.equal(actionLabel('unknown_new_action'), 'Unknown new action')
  assert.equal(actionLabel('constructor'), 'Constructor')
})

test('search finds French labels without accents, identifiers, and categories', () => {
  assert.equal(matchesActionSearch('visor_wipe', 'character', 'visiere'), true)
  assert.equal(matchesActionSearch('visor_wipe', 'character', 'WIPE'), true)
  assert.equal(matchesActionSearch('visor_wipe', 'character', 'character'), true)
  assert.equal(matchesActionSearch('visor_wipe', 'character', 'wipe character'), true)
  assert.equal(matchesActionSearch('visor_wipe', 'character', 'landing'), false)
  assert.equal(matchesActionSearch('unknown_new_action', 'other', 'new action'), true)
})
