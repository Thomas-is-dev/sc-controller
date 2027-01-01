import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { buildSync } from 'esbuild'
import { createRenderer } from 'vue'

const require = createRequire(import.meta.url)
const renderer = createRenderer({
  createComment: () => ({}),
  insert: () => {},
  remove: () => {},
  parentNode: () => null,
  nextSibling: () => null,
})

/** Bundles source modules together, so that they share the same state (current language, etc.). */
export function load(...paths) {
  const code = buildSync({
    stdin: {
      contents: paths.map((path) => `export * from './${path}'`).join('\n'),
      resolveDir: fileURLToPath(new URL('..', import.meta.url)),
    },
    bundle: true,
    platform: 'node',
    format: 'cjs',
    external: ['vue', '@grpc/grpc-js', 'protobufjs'],
    write: false,
  }).outputFiles[0].text
  const module = { exports: {} }
  new Function('require', 'module', 'exports', code)(require, module, module.exports)
  return module.exports
}

export function stubGlobals(t, values) {
  for (const [key, value] of Object.entries(values)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, writable: true, configurable: true })
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous)
      else delete globalThis[key]
    })
  }
}

export function storage(initial = {}) {
  const entries = new Map(Object.entries(initial))
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, String(value)),
    removeItem: (key) => entries.delete(key),
  }
}

/** Runs a composable inside a mounted component, so that lifecycle hooks fire. */
export function mount(t, composable) {
  let result
  const app = renderer.createApp({
    setup() {
      result = composable()
      return () => null
    },
  })
  app.mount({})
  t.after(() => app.unmount())
  return result
}
