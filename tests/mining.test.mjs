import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { mkdtemp, rmdir, unlink } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { compileScript, parse } from '@vue/compiler-sfc'
import { renderToString } from '@vue/server-renderer'
import { transformSync } from 'esbuild'
import { createStorage } from 'unstorage'
import fsLite from 'unstorage/drivers/fs-lite'
import { computed, createSSRApp, ref } from 'vue'

const source = readFileSync(new URL('../server/api/mining.get.ts', import.meta.url), 'utf8')
const compiled = transformSync(source, { loader: 'ts', format: 'cjs' }).code
const mining = JSON.parse(readFileSync(new URL('../zData/Mining.json', import.meta.url), 'utf8'))
const require = createRequire(import.meta.url)
const day = 24 * 60 * 60 * 1000
const indexUrl = 'https://scmdb.net/data/latest.json'
const file = `mining_data-${mining.version}.json`
const fileUrl = new URL(file, indexUrl).href

async function createDiskStorage(t) {
  const dir = await mkdtemp(join(tmpdir(), 'sc-mining-cache-'))
  const storage = createStorage({ driver: fsLite({ base: dir }) })
  t.after(async () => {
    await storage.dispose()
    await unlink(join(dir, 'mining-cache', 'mining')).catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
    await rmdir(join(dir, 'mining-cache')).catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
    await rmdir(dir)
  })
  return { storage, dir }
}

function createEndpoint(storage, fetch, clock) {
  const module = { exports: {} }
  class Clock extends Date {
    static now() {
      return clock.now
    }
  }
  new Function(
    'require',
    'module',
    'exports',
    'useStorage',
    '$fetch',
    'setHeader',
    'defineEventHandler',
    'createError',
    'Date',
    compiled,
  )(
    (id) => (id === '../utils/messages' ? { serverMessage: (event) => event.language } : require(id)),
    module,
    module.exports,
    (mount) => {
      assert.equal(mount, 'data')
      return storage
    },
    fetch,
    (event, name, value) => (event.headers[name] = value),
    (handler) => handler,
    (info) => Object.assign(new Error(info.statusMessage), info),
    Clock,
  )
  return module.exports.default
}

function index(version = mining.version, path = file) {
  return { channels: { live: { version, files: { mining_data: path } } } }
}

function event(language = 'fr') {
  return { headers: {}, language }
}

async function renderMiningTab(data) {
  const componentSource = readFileSync(new URL('../components/tabs/MiningTab.vue', import.meta.url), 'utf8')
  const descriptor = parse(componentSource, { filename: 'MiningTab.vue' }).descriptor
  const script = compileScript(descriptor, { id: 'mining-test', inlineTemplate: true }).content
  const componentCode = transformSync(script, { loader: 'ts', format: 'cjs' }).code
  const module = { exports: {} }
  const modules = {
    '#imports': { computed, useAsyncData: async () => ({ data: ref(data), error: ref(null) }) },
    '../../i18n': { t: (text) => text, intlLocale: () => 'fr-FR' },
  }
  new Function('require', 'module', 'exports', componentCode)(
    (id) => modules[id] ?? require(id),
    module,
    module.exports,
  )
  return renderToString(createSSRApp(module.exports.default))
}

test('mining tab displays the version returned by the API', async () => {
  const html = await renderMiningTab(mining)
  assert.ok(html.includes(`Version : ${mining.version}`))
})

function miningRows(html) {
  const tables = [...html.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)].map((table) =>
    [...table[1].matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((row) =>
      [...row[1].matchAll(/<td>([\s\S]*?)<\/td>/g)].map((cell) => cell[1]),
    ),
  )
  assert.deepEqual(
    tables.map((table) => table.length),
    [13, 13, 7, 8],
  )
  return [[...tables[0], ...tables[1]], tables[2], tables[3]]
}

test('mining tables keep distinct signatures and do not mix Carinite variants', async () => {
  const html = await renderMiningTab({
    version: 'test',
    mineableElements: {
      first: { name: 'Agricium (Ore)', scanSignature: 0, groundScanSignature: 4000 },
      duplicate: { name: ' agricium (raw) ', scanSignature: 100, groundScanSignature: 4000 },
      aphorite: { name: 'Aphorite', groundScanSignature: 0 },
      'c793af1c-7dab-457e-a74d-88c435c9708b': { name: 'Carinite', groundScanSignature: 5000 },
      '169ed316-3944-432f-88fa-0a39c5e6d2de': { name: 'Carinite', groundScanSignature: 4000, fpsScanSignature: 3000 },
      pure: { name: 'Carinite (Pure)' },
    },
  })
  const rows = miningRows(html)
  assert.deepEqual(
    rows[0].find(([name]) => name === 'Agricium'),
    ['Agricium', '0 / 100'],
  )
  assert.deepEqual(
    rows[1].find(([name]) => name === 'Aphorite'),
    ['Aphorite', '0'],
  )
  assert.deepEqual(
    rows[2].find(([name]) => name === 'Aphorite'),
    ['Aphorite', '—'],
  )
  for (const table of [rows[1], rows[2]]) {
    assert.deepEqual(
      table.find(([name]) => name === 'Carinite'),
      ['Carinite', '3000'],
    )
    assert.equal(table.filter(([name]) => name === 'Carinite').length, 1)
  }
})

test('mining tables show the requested materials and their source signatures', async () => {
  const rows = miningRows(await renderMiningTab(mining))
  assert.deepEqual(
    rows.map((table) => table.map(([name]) => name)),
    [
      [
        'Agricium',
        'Aluminium',
        'Aslarite',
        'Beryl',
        'Bexalite',
        'Borase',
        'Copper',
        'Corundum',
        'Gold',
        'Hephaestanite',
        'Ice',
        'Iron',
        'Laranite',
        'Lindinium',
        'Ouratite',
        'Quantainium',
        'Quartz',
        'Riccite',
        'Savrilium',
        'Silicon',
        'Stileron',
        'Taranite',
        'Tin',
        'Titanium',
        'Torite',
        'Tungsten',
      ],
      ['Aphorite', 'Beradom', 'Carinite', 'Dolivine', 'Feynmaline', 'Glacosite', 'Hadanite'],
      ['Aphorite', 'Carinite', 'Dolivine', 'Hadanite', 'Jaclium', 'Janalite', 'Sadaryx', 'Saldynium'],
    ],
  )
  assert.deepEqual(
    rows[0].find(([name]) => name === 'Agricium'),
    ['Agricium', '3885'],
  )
  assert.deepEqual(
    rows[0].find(([name]) => name === 'Aslarite'),
    ['Aslarite', '3840'],
  )
  assert.deepEqual(
    rows[1].find(([name]) => name === 'Beradom'),
    ['Beradom', '4000'],
  )
  for (const table of [rows[1], rows[2]]) {
    assert.deepEqual(
      table.find(([name]) => name === 'Carinite'),
      ['Carinite', '3000'],
    )
  }
  for (const [index, table] of rows.entries()) {
    for (const [name, signature, ...extra] of table) {
      const element =
        name === 'Carinite'
          ? mining.mineableElements['169ed316-3944-432f-88fa-0a39c5e6d2de']
          : Object.values(mining.mineableElements).find(
              (item) => item.name.replace(/\s*\((?:Ore|Raw)\)$/i, '') === name,
            )
      assert.ok(element, `missing source for ${name}`)
      const value = [
        element.scanSignature,
        element.fpsScanSignature ?? element.groundScanSignature,
        element.fpsScanSignature,
      ][index]
      assert.equal(signature, value === undefined ? '—' : String(value), name)
      assert.deepEqual(extra, [])
    }
  }
})

test('mining cache persists, shares concurrent downloads and returns the complete data', async (t) => {
  const { storage, dir } = await createDiskStorage(t)
  const clock = { now: 1_000_000 }
  let indexCalls = 0
  let fileCalls = 0
  const fetch = Object.assign(
    async (url) => {
      assert.equal(url, indexUrl)
      indexCalls++
      return index()
    },
    {
      raw: async (url) => {
        assert.equal(url, fileUrl)
        fileCalls++
        return { status: 200, headers: new Headers({ etag: '"a"' }), _data: mining }
      },
    },
  )
  const first = createEndpoint(storage, fetch, clock)
  const request = event()
  const results = await Promise.all([first(request), first(event())])
  assert.deepEqual(results, [mining, mining])
  assert.equal(request.headers['Cache-Control'], 'no-store')
  assert.equal(indexCalls, 1)
  assert.equal(fileCalls, 1)

  clock.now += day - 1
  const restartedStorage = createStorage({ driver: fsLite({ base: dir }) })
  try {
    const afterRestart = createEndpoint(restartedStorage, fetch, clock)
    assert.deepEqual(await afterRestart(event()), mining)
  } finally {
    await restartedStorage.dispose()
  }
  assert.equal(indexCalls, 1)
  assert.equal(fileCalls, 1)
})

test('expired mining cache revalidates the file and switches to newly published versions', async (t) => {
  const { storage } = await createDiskStorage(t)
  const clock = { now: day }
  await storage.setItem('mining-cache:mining', { data: mining, url: fileUrl, etag: '"a"', checkedAt: 0 })
  let currentIndex = index()
  let fileResponse = { status: 304, headers: new Headers({ etag: '"a"' }) }
  let requestOptions
  let requestedUrl
  const fetch = Object.assign(async () => currentIndex, {
    raw: async (url, options) => {
      requestedUrl = url
      requestOptions = options
      return fileResponse
    },
  })
  const endpoint = createEndpoint(storage, fetch, clock)
  assert.deepEqual(await endpoint(event()), mining)
  assert.equal(requestOptions.headers['If-None-Match'], '"a"')
  assert.equal((await storage.getItem('mining-cache:mining')).checkedAt, day)

  clock.now += day
  const updated = { ...mining, version: 'next-live' }
  currentIndex = index(updated.version, 'mining-next.json')
  fileResponse = { status: 200, headers: new Headers({ etag: '"b"' }), _data: updated }
  assert.deepEqual(await endpoint(event()), updated)
  assert.equal(requestedUrl, 'https://scmdb.net/data/mining-next.json')
  assert.equal(requestOptions.headers['If-None-Match'], undefined)
  assert.equal((await storage.getItem('mining-cache:mining')).url, 'https://scmdb.net/data/mining-next.json')

  clock.now += day
  const corrected = { ...updated, mineableElements: { ...updated.mineableElements, extra: { name: 'New ore' } } }
  fileResponse = { status: 200, headers: new Headers({ etag: '"c"' }), _data: corrected }
  assert.deepEqual(await endpoint(event()), corrected)
  assert.equal(requestOptions.headers['If-None-Match'], '"b"')
})

test('invalid or inconsistent mining data is rejected without replacing the cache', async (t) => {
  const { storage } = await createDiskStorage(t)
  const clock = { now: day }
  const saved = { data: mining, url: fileUrl, etag: '"a"', checkedAt: 0 }
  await storage.setItem('mining-cache:mining', saved)
  let currentIndex = index('new-version')
  let fileData = mining
  let offline = false
  let rawCalls = 0
  const fetch = Object.assign(
    async () => {
      if (offline) throw new Error('SCMDB offline')
      return currentIndex
    },
    {
      raw: async () => {
        rawCalls++
        return { status: 200, headers: new Headers(), _data: fileData }
      },
    },
  )
  const endpoint = createEndpoint(storage, fetch, clock)
  const errors = await Promise.allSettled([endpoint(event('fr')), endpoint(event('en'))])
  assert.deepEqual(
    errors.map((result) => (result.status === 'rejected' ? [result.reason.statusCode, result.reason.message] : null)),
    [
      [502, 'fr'],
      [502, 'en'],
    ],
  )
  assert.deepEqual(await storage.getItem('mining-cache:mining'), saved)
  currentIndex = index('new-version', 'https://example.com/mining.json')
  await assert.rejects(endpoint(event('en')), { statusCode: 502, message: 'en' })
  assert.equal(rawCalls, 1)
  assert.deepEqual(await storage.getItem('mining-cache:mining'), saved)

  currentIndex = index()
  fileData = { version: mining.version, mineableElements: { invalid: { name: 123 } } }
  await assert.rejects(endpoint(event('en')), { statusCode: 502, message: 'en' })
  offline = true
  await assert.rejects(endpoint(event('en')), { message: 'SCMDB offline' })
  assert.deepEqual(await storage.getItem('mining-cache:mining'), saved)
})
