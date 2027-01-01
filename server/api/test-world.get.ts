import { serverMessage } from '../utils/messages'

class InvalidWorldDataError extends Error {}

interface WorldData {
  systems: unknown[]
  game?: string
  made?: string
}

interface WorldCache {
  world: WorldData
  etag: string | null
  checkedAt: number
}

const sourceUrl = 'https://loot-verse.com/map/data/world.json'
const maxAge = 24 * 60 * 60 * 1000
let pending: Promise<WorldData> | undefined

function isWorldData(value: unknown): value is WorldData {
  return (
    !!value &&
    typeof value === 'object' &&
    'systems' in value &&
    Array.isArray(value.systems) &&
    value.systems.every(
      (system: unknown) =>
        !!system &&
        typeof system === 'object' &&
        'bodies' in system &&
        Array.isArray(system.bodies) &&
        'locs' in system &&
        Array.isArray(system.locs),
    ) &&
    (!('game' in value) || typeof value.game === 'string') &&
    (!('made' in value) || typeof value.made === 'string')
  )
}

function isWorldCache(value: unknown): value is WorldCache {
  return (
    !!value &&
    typeof value === 'object' &&
    'world' in value &&
    isWorldData(value.world) &&
    'etag' in value &&
    (value.etag === null || typeof value.etag === 'string') &&
    'checkedAt' in value &&
    typeof value.checkedAt === 'number' &&
    Number.isFinite(value.checkedAt)
  )
}

async function loadWorld() {
  const storage = useStorage('world-cache')
  const stored = await storage.getItem<unknown>('world')
  if (stored !== null && !isWorldCache(stored)) console.warn('[world-cache] Invalid cache; fetching fresh data.')
  const cached = isWorldCache(stored) ? stored : null
  const age = cached ? Date.now() - cached.checkedAt : -1
  if (cached && age >= 0 && age < maxAge) return cached.world

  const response = await $fetch.raw<unknown>(sourceUrl, {
    headers: cached?.etag ? { 'If-None-Match': cached.etag } : {},
    responseType: 'json',
    timeout: 15_000,
    retry: 0,
  })

  let world: WorldData
  if (response.status === 304 && cached?.etag) {
    world = cached.world
  } else if (response.status === 200 && isWorldData(response._data)) {
    world = response._data
    if (cached && (cached.world.game !== world.game || cached.world.made !== world.made)) {
      console.info(
        `[world-cache] Game: ${cached.world.game ?? 'unknown'} -> ${world.game ?? 'unknown'}; ` +
          `made: ${cached.world.made ?? 'unknown'} -> ${world.made ?? 'unknown'}.`,
      )
    }
  } else {
    throw new InvalidWorldDataError()
  }

  await storage.setItem<WorldCache>('world', {
    world,
    etag: response.headers.get('etag') ?? (response.status === 304 ? cached?.etag : null) ?? null,
    checkedAt: Date.now(),
  })
  return world
}

export default defineEventHandler(async (event) => {
  setHeader(event, 'Cache-Control', 'no-store')
  pending ??= loadWorld().finally(() => {
    pending = undefined
  })
  try {
    return await pending
  } catch (error) {
    if (error instanceof InvalidWorldDataError) {
      throw createError({ statusCode: 502, statusMessage: serverMessage(event, 'Données des lieux invalides.') })
    }
    throw error
  }
})
