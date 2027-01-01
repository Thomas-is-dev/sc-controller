import type { MiningData } from '../../types/mining'
import { serverMessage } from '../utils/messages'

class InvalidMiningDataError extends Error {}

interface MiningCache {
  data: MiningData
  url: string
  etag: string | null
  checkedAt: number
}

const indexUrl = 'https://scmdb.net/data/latest.json'
const maxAge = 24 * 60 * 60 * 1000
const cacheKey = 'mining-cache:mining'
const numericFields = [
  'density',
  'instability',
  'resistance',
  'fpsScanSignature',
  'scanSignature',
  'groundScanSignature',
]
let pending: Promise<MiningData> | undefined

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function isMiningData(value: unknown): value is MiningData {
  return (
    isRecord(value) &&
    typeof value.version === 'string' &&
    value.version.length > 0 &&
    isRecord(value.mineableElements) &&
    Object.values(value.mineableElements).every(
      (element) =>
        isRecord(element) &&
        typeof element.name === 'string' &&
        (element.rarity === undefined || typeof element.rarity === 'string') &&
        numericFields.every(
          (field) =>
            element[field] === undefined || (typeof element[field] === 'number' && Number.isFinite(element[field])),
        ),
    )
  )
}

function isMiningCache(value: unknown): value is MiningCache {
  return (
    isRecord(value) &&
    isMiningData(value.data) &&
    typeof value.url === 'string' &&
    (value.etag === null || typeof value.etag === 'string') &&
    typeof value.checkedAt === 'number' &&
    Number.isFinite(value.checkedAt)
  )
}

function readLiveIndex(value: unknown) {
  if (!isRecord(value) || !isRecord(value.channels) || !isRecord(value.channels.live)) return null
  const live = value.channels.live
  if (typeof live.version !== 'string' || !live.version || !isRecord(live.files)) return null
  const file = live.files.mining_data
  if (typeof file !== 'string' || !file || !URL.canParse(file, indexUrl)) return null
  const url = new URL(file, indexUrl)
  if (url.origin !== new URL(indexUrl).origin) return null
  return { version: live.version, url: url.href }
}

async function loadMining() {
  const storage = useStorage('data')
  const stored = await storage.getItem<unknown>(cacheKey)
  if (stored !== null && !isMiningCache(stored)) console.warn('[mining-cache] Invalid cache; fetching fresh data.')
  const cached = isMiningCache(stored) ? stored : null
  const age = cached ? Date.now() - cached.checkedAt : -1
  if (cached && age >= 0 && age < maxAge) return cached.data

  const index = await $fetch<unknown>(indexUrl, { responseType: 'json', timeout: 15_000, retry: 0 })
  const live = readLiveIndex(index)
  if (!live) throw new InvalidMiningDataError()

  const etag = cached?.url === live.url ? cached.etag : null
  const response = await $fetch.raw<unknown>(live.url, {
    headers: etag ? { 'If-None-Match': etag } : {},
    responseType: 'json',
    timeout: 15_000,
    retry: 0,
  })

  let data: MiningData
  if (response.status === 304 && cached && etag) {
    data = cached.data
  } else if (response.status === 200 && isMiningData(response._data)) {
    data = response._data
  } else {
    throw new InvalidMiningDataError()
  }
  if (data.version !== live.version) throw new InvalidMiningDataError()

  await storage.setItem<MiningCache>(cacheKey, {
    data,
    url: live.url,
    etag: response.headers.get('etag') ?? (response.status === 304 ? etag : null),
    checkedAt: Date.now(),
  })
  return data
}

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  pending ??= loadMining().finally(() => {
    pending = undefined
  })
  try {
    return await pending
  } catch (error) {
    if (error instanceof InvalidMiningDataError) {
      throw createError({ statusCode: 502, statusMessage: serverMessage(event, 'Données de minage invalides.') })
    }
    throw error
  }
})
