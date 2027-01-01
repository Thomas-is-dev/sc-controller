<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { t } from '../../i18n'

type Vector = [number, number, number]

interface Body {
  e: string
  n: string
  p: Vector
  axis?: Vector
  spin?: number
  pr?: number
  sun?: { p: Vector }
}

interface WorldLocation {
  n: string
  body: string
  b: Vector
  fix?: number
  orb?: number
}

interface WorldSystem {
  n: string
  star: string
  bodies: Body[]
  locs: WorldLocation[]
}

interface Location {
  name: string
  system: string
  position: Vector
  body?: Body
  sun?: Vector
  space: boolean
}

const locations = ref<Location[]>([])
const query = ref('')
const selected = ref<Location | null>(null)
const loading = ref(false)
const failed = ref(false)
const suggestionsOpen = ref(false)
const activeIndex = ref(0)
const now = ref(0)
let clockTimer: ReturnType<typeof setInterval> | undefined

const label = (location: Location) => [location.name, location.body?.n, location.system].filter(Boolean).join(' — ')

const suggestions = computed(() => {
  const search = query.value.trim().toLocaleLowerCase()
  if (!search) return []
  return locations.value
    .filter((location) => label(location).toLocaleLowerCase().includes(search))
    .sort((a, b) => Number(b.name.toLocaleLowerCase() === search) - Number(a.name.toLocaleLowerCase() === search))
    .slice(0, 20)
})

async function loadLocations() {
  loading.value = true
  failed.value = false
  try {
    const world = await $fetch<{ systems: WorldSystem[] }>('/api/test-world')
    if (!Array.isArray(world?.systems)) throw new Error('Invalid world data')
    locations.value = world.systems.flatMap((system) => {
      if (!Array.isArray(system.bodies) || !Array.isArray(system.locs)) throw new Error('Invalid system data')
      const bodies = new Map(system.bodies.map((body) => [body.e, body]))
      const star = bodies.get(system.star)
      const sun = star?.sun?.p ?? star?.p
      return system.locs.map((location) => ({
        name: location.n,
        system: system.n,
        position: location.b,
        body: bodies.get(location.body),
        sun,
        space: !!location.fix || !!location.orb || location.body === system.star,
      }))
    })
  } catch (error) {
    console.error('Unable to load locations from Loot Verse:', error)
    failed.value = true
  } finally {
    loading.value = false
  }
}

function choose(location: Location) {
  selected.value = location
  query.value = label(location)
  suggestionsOpen.value = false
}

function editQuery() {
  selected.value = null
  activeIndex.value = 0
  suggestionsOpen.value = true
}

function moveSelection(direction: number) {
  if (!suggestions.value.length) return
  suggestionsOpen.value = true
  activeIndex.value = (activeIndex.value + direction + suggestions.value.length) % suggestions.value.length
}

function selectActive() {
  const location = suggestions.value[activeIndex.value]
  if (suggestionsOpen.value && location) choose(location)
}

function formatHour(hour: number) {
  const minutes = Math.floor(((((hour % 24) + 24) % 24) * 60) % 1440)
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

function formatDuration(seconds: number) {
  const remaining = Math.ceil(seconds)
  return [Math.floor(remaining / 3600), Math.floor((remaining % 3600) / 60), remaining % 60]
    .map((value) => String(value).padStart(2, '0'))
    .join(':')
}

function solarState(location: Location, timestamp: number) {
  const { body, position, sun } = location
  if (
    location.space ||
    !body ||
    !Array.isArray(position) ||
    !Array.isArray(sun) ||
    !Array.isArray(body.p) ||
    !Array.isArray(body.axis) ||
    body.axis[0] !== 0 ||
    body.axis[1] !== 0 ||
    body.axis[2] !== 1 ||
    typeof body.spin !== 'number' ||
    typeof body.pr !== 'number' ||
    body.spin < 0 ||
    body.pr <= 0 ||
    ![...position, ...sun, ...body.p, body.spin, body.pr].every(Number.isFinite) ||
    (position[0] === 0 && position[1] === 0) ||
    (sun[0] === body.p[0] && sun[1] === body.p[1])
  )
    return null

  let turn = 0
  let radiansPerSecond = 0
  if (body.spin !== 0) {
    // The game uses single-precision operations when deriving the rotation rate.
    const f = Math.fround
    const circumference = f(f(body.pr) * f(2 * Math.PI))
    const perSecond = [24, 60, 60].reduce((value, divisor) => f(value / f(divisor)), circumference)
    const perDegree = f(circumference / f(360))
    radiansPerSecond = f(f(24 / f(body.spin)) * f(f(f(perSecond / perDegree) * f(Math.PI)) / f(180)))
    if (!Number.isFinite(radiansPerSecond) || radiansPerSecond <= 0) return null

    // Universe time advances six times faster than real time from these sync points.
    const universeTicks =
      BigInt(Date.UTC(2950, 0, 1)) * 10000n + BigInt(Math.trunc(timestamp - Date.UTC(2020, 0, 1))) * 60000n
    const rotationTicks = universeTicks / 6n
    const periodTicks = BigInt(Math.trunc(((2 * Math.PI) / radiansPerSecond) * 10000000))
    if (periodTicks <= 0n) return null
    turn = (f(Number(rotationTicks % periodTicks) / 10000000) * radiansPerSecond * 180) / Math.PI
  }

  const longitude = (Math.atan2(position[1], position[0]) * 180) / Math.PI
  const sunDirection = (Math.atan2(sun[1] - body.p[1], sun[0] - body.p[0]) * 180) / Math.PI
  const angle = ((turn + longitude - sunDirection) * Math.PI) / 180
  const time = formatHour(12 + (angle * 12) / Math.PI)

  if (![position[2], sun[2], body.p[2]].every(Number.isFinite)) return { time, daylight: null }

  const horizontal = Math.hypot(position[0], position[1]) * Math.hypot(sun[0] - body.p[0], sun[1] - body.p[1])
  const vertical = position[2] * (sun[2] - body.p[2])
  const day = horizontal * Math.cos(angle) + vertical > 0
  const horizon = -vertical / horizontal

  if (horizon <= -1 || horizon >= 1) {
    return { time, daylight: { day: horizon <= -1, remaining: null } }
  }
  if (!radiansPerSecond) {
    return { time, daylight: { day, remaining: null } }
  }

  const horizonAngle = Math.acos(horizon)
  const nextAngle = day ? horizonAngle : -horizonAngle
  const distance = (((nextAngle - angle) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)
  return {
    time,
    daylight: {
      day,
      remaining: formatDuration(distance / radiansPerSecond),
    },
  }
}

const selectedSolarState = computed(() => (selected.value ? solarState(selected.value, now.value) : null))

onMounted(() => {
  now.value = Date.now()
  clockTimer = setInterval(() => {
    now.value = Date.now()
  }, 1000)
  void loadLocations()
})

onUnmounted(() => {
  if (clockTimer) clearInterval(clockTimer)
})
</script>

<template>
  <section class="location-test">
    <h1>Test</h1>
    <label for="location-search">{{ t('Rechercher un lieu') }}</label>
    <input
      id="location-search"
      v-model="query"
      type="search"
      autocomplete="off"
      :placeholder="t('Ex. Lorville, Area18…')"
      :disabled="loading || failed"
      role="combobox"
      aria-controls="location-suggestions"
      :aria-expanded="suggestionsOpen && suggestions.length > 0"
      :aria-activedescendant="suggestionsOpen && suggestions.length ? `location-option-${activeIndex}` : undefined"
      @input="editQuery"
      @focus="suggestionsOpen = !selected"
      @keydown.down.prevent="moveSelection(1)"
      @keydown.up.prevent="moveSelection(-1)"
      @keydown.enter.prevent="selectActive"
      @keydown.esc="suggestionsOpen = false"
    />

    <p v-if="loading" role="status">{{ t('Chargement des lieux…') }}</p>
    <div v-else-if="failed" role="alert">
      <p>{{ t('Impossible de charger les lieux depuis Loot Verse.') }}</p>
      <button type="button" class="secondary" @click="loadLocations">{{ t('Réessayer') }}</button>
    </div>
    <template v-else-if="suggestionsOpen && query.trim()">
      <div v-if="suggestions.length" id="location-suggestions" class="location-suggestions" role="listbox">
        <button
          v-for="(location, index) in suggestions"
          :id="`location-option-${index}`"
          :key="`${location.system}-${location.name}-${index}`"
          type="button"
          role="option"
          :aria-selected="index === activeIndex"
          tabindex="-1"
          @mouseenter="activeIndex = index"
          @click="choose(location)"
        >
          {{ label(location) }}
        </button>
      </div>
      <p v-else role="status">{{ t('Aucun lieu trouvé.') }}</p>
    </template>

    <div v-if="selected" class="location-time">
      <h2>{{ label(selected) }}</h2>
      <p>
        {{ t('Heure locale estimée') }} :
        <strong>{{ selectedSolarState?.time ?? t('Indisponible pour ce lieu') }}</strong>
      </p>
      <p v-if="selectedSolarState?.daylight?.remaining">
        {{ selectedSolarState.daylight.day ? t('Nuit dans') : t('Jour dans') }} :
        <strong>{{ selectedSolarState.daylight.remaining }}</strong>
      </p>
      <p v-else-if="selectedSolarState?.daylight">
        {{ selectedSolarState.daylight.day ? t('Jour (aucun coucher prévu)') : t('Nuit (aucun lever prévu)') }}
      </p>
      <p v-else-if="selectedSolarState">{{ t('Cycle jour/nuit') }} : {{ t('Indisponible pour ce lieu') }}</p>
      <p>{{ t('Estimation basée sur les données et le modèle temporel de Loot Verse.') }}</p>
    </div>
  </section>
</template>

<style scoped>
.location-test {
  max-width: 42rem;
  margin-top: 1.5rem;
}

.location-test label,
.location-test input {
  display: block;
  width: 100%;
}

.location-test input {
  margin-top: 0.5rem;
  padding: 0.7rem;
}

.location-suggestions {
  display: grid;
  max-height: 20rem;
  overflow-y: auto;
}

.location-suggestions button {
  padding: 0.65rem;
  text-align: left;
}

.location-suggestions button[aria-selected='true'] {
  outline: 2px solid currentColor;
  outline-offset: -2px;
}

.location-time {
  margin-top: 1.5rem;
}
</style>
