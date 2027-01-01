import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { transform } from 'esbuild'

const root = fileURLToPath(new URL('..', import.meta.url))
const sources = (folder) =>
  readdirSync(`${root}${folder}`, { recursive: true })
    .filter((file) => /\.(vue|ts|mjs)$/.test(file))
    .map((file) => `${folder}/${file.replaceAll('\\', '/')}`)

const { code } = await transform(readFileSync(`${root}i18n/en.ts`, 'utf8'), { loader: 'ts' })
const { en } = await import(`data:text/javascript,${encodeURIComponent(code)}`)

// t('…') calls, m('id', '…') metrics, config labels and server errors
const patterns = [
  /(?<![\w.])t\(\s*'([^'\n]+)'/g,
  /(?<![\w.])m\(\s*'[^'\n]+',\s*'([^'\n]+)'/g,
  /\blabel: '([^'\n]+)'/g,
  /\b(?:statusMessage|message): '([^'\n]+)'/g,
]
const serverErrors = /new Error\(\s*'([^'\n]+)'/g
const serverMessages = [
  /\bserverMessage\(event,\s*'([^'\n]+)'/g,
  /\bsendError\(\s*'([^'\n]+)'/g,
  /\bmessage\s*=\s*'([^'\n]+)'/g,
]

test('every French text has an English translation', () => {
  const files = ['app.vue', ...['components', 'composables', 'config', 'layouts', 'pages', 'server'].flatMap(sources)]
  const missing = new Set()
  for (const file of files) {
    const content = readFileSync(`${root}${file}`, 'utf8')
    const filePatterns = file.startsWith('server/') ? [...patterns, serverErrors, ...serverMessages] : patterns
    if (file === 'server/utils/telemetry.mjs') filePatterns.push(/\breturn\s+'([^'\n]+)'/g)
    for (const pattern of filePatterns) {
      for (const [, text] of content.matchAll(pattern)) if (!Object.hasOwn(en, text)) missing.add(`${file}: ${text}`)
    }
  }
  assert.deepEqual([...missing], [])
})
