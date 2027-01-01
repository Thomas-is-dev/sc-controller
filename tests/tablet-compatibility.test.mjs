import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createContext, runInContext } from 'node:vm'
import { transformSync } from 'esbuild'

const source = readFileSync(new URL('../nuxt.config.ts', import.meta.url), 'utf8')
const compiled = transformSync(source, { loader: 'ts', format: 'cjs' }).code
const configContext = createContext({
  module: { exports: {} },
  exports: {},
  process: { env: {} },
  defineNuxtConfig: (config) => config,
})
configContext.exports = configContext.module.exports
runInContext(compiled, configContext)
const script = configContext.module.exports.default.app.head.script[0].innerHTML

test('the early compatibility script supports browsers without Object.hasOwn', () => {
  const context = createContext({})
  runInContext('delete Object.hasOwn', context)
  runInContext(script, context)
  assert.equal(runInContext("Object.hasOwn({ value: 1 }, 'value')", context), true)
  assert.equal(runInContext("Object.hasOwn(Object.create({ value: 1 }), 'value')", context), false)
  assert.equal(runInContext("Object.hasOwn(Object.create(null), 'value')", context), false)
  assert.equal(runInContext("Object.hasOwn('abc', 1)", context), true)
  assert.throws(() => runInContext("Object.hasOwn(null, 'value')", context), { name: 'TypeError' })
})

test('the early compatibility script preserves a native Object.hasOwn', () => {
  const context = createContext({})
  runInContext('globalThis.originalHasOwn = Object.hasOwn', context)
  runInContext(script, context)
  assert.equal(runInContext('Object.hasOwn === globalThis.originalHasOwn', context), true)
})
