import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { compileScript, parse } from '@vue/compiler-sfc'
import { renderToString } from '@vue/server-renderer'
import { transformSync } from 'esbuild'
import { createSSRApp } from 'vue'

const source = readFileSync(new URL('../components/actions/ActionProfileRail.vue', import.meta.url), 'utf8')
const descriptor = parse(source, { filename: 'components/actions/ActionProfileRail.vue' }).descriptor
const script = compileScript(descriptor, { id: 'action-profile-rail-test', inlineTemplate: true }).content
const compiled = transformSync(script, { loader: 'ts', format: 'cjs' }).code
const require = createRequire(import.meta.url)

async function render(editing, count) {
  const profiles = [
    { id: 'pilot', label: 'Pilote' },
    { id: 'ship', label: 'Vaisseau' },
  ].slice(0, count)
  const state = {
    layout: { customizing: editing },
    actionProfiles: {
      ordered: profiles,
      selected: 'pilot',
      colors: { pilot: '#fff', ship: '#fff' },
      debugMode: false,
      message: '',
    },
  }
  const modules = {
    '../../composables/useAppState': { useAppState: () => state },
    '../../composables/useCardDrag': { useCardDrag: () => ({ dragged: null }) },
    '../../i18n': { t: (text, params = {}) => text.replace(/\{(\w+)\}/g, (_match, key) => params[key]) },
  }
  const module = { exports: {} }
  new Function('require', 'module', 'exports', compiled)((id) => modules[id] ?? require(id), module, module.exports)
  return renderToString(createSSRApp(module.exports.default))
}

test('profile removal is available only in edit mode when another profile remains', async () => {
  assert.doesNotMatch(await render(false, 2), /Supprimer le profil/)
  assert.match(await render(true, 2), /Supprimer le profil Pilote/)
  assert.match(await render(true, 2), /Supprimer le profil Vaisseau/)
  assert.doesNotMatch(await render(true, 1), /Supprimer le profil/)
})
