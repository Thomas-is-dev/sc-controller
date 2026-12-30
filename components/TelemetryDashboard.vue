<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import TelemetryData from './TelemetryData.vue'
import TelemetryMetrics from './TelemetryMetrics.vue'
import type { TelemetryFrame } from '../types/telemetry'

type TelemetryFilter = 'all' | 'available' | 'unavailable'
type Widget = { id: string; label: string }
type EventEntry = { type: number; time: string }

type Metric = { id: string; label: string; value: string }

const fmt = (v: unknown, unit = '', digits = 0) =>
  typeof v === 'number' && Number.isFinite(v)
    ? `${v.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits })}${unit && ` ${unit}`}`
    : '—'
const pct = (v: unknown) => (typeof v === 'number' ? fmt(Math.max(0, Math.min(1, v)) * 100, '%') : '—')
const gauge = (g: any) => (g && g.max > 0 ? pct(g.current / g.max) : '—')
const yes = (v: unknown, on = 'Oui', off = 'Non') => (v == null ? '—' : v ? on : off)
const text = (v: unknown) => (v == null || v === '' ? '—' : String(v))
const pick = (list: Record<number, string>, v: number | undefined) => (v == null ? '—' : (list[v] ?? `Code ${v}`))

const m = (id: string, label: string, value: string): Metric => ({ id, label, value })

function buildModules(frame: TelemetryFrame | null): Record<string, Metric[]> {
  // « any » : la trame contient des champs que le type ne déclare peut-être pas
  const f: any = frame
  if (!f) return {}

  const out: Record<string, Metric[]> = {}
  const v = f.vehicle?.state
  const flight = v?.flight
  const ins = flight?.instruments
  const actor = f.actor?.state
  const vit = f.actor?.vitals
  const env = f.actor?.environment
  const loc = actor?.location
  const game = f.game
  const dbg = game?.debug

  if (game) {
    out['game-session'] = [
      m('state', 'État', pick({ 0: 'Inconnu', 1: 'Menu principal', 2: 'Chargement', 3: 'En jeu' }, game.state)),
      m('mode', 'Mode', text(game.gameMode)),
      m('menu', 'Menu ouvert', yes(game.menuOpen)),
    ]
  }

  if (dbg) {
    out['game-debug'] = [
      m('clientFps', 'FPS client', fmt(dbg.fps, 'fps', 1)),
      m('frameTime', 'Temps de trame', fmt(dbg.frameTimeMs, 'ms', 2)),
      m('mainThread', 'Thread principal', fmt(dbg.mainThreadMs, 'ms', 2)),
      m('renderThread', 'Thread rendu', fmt(dbg.renderThreadMs, 'ms', 2)),
      m('gpu', 'Temps GPU', fmt(dbg.gpuMs, 'ms', 2)),
      m('vram', 'VRAM', dbg.vram ? `${fmt(dbg.vram.usedMb)} / ${fmt(dbg.vram.budgetMb, 'Mio')}` : '—'),
      m('serverFps', 'FPS serveur', fmt(dbg.server?.fps, 'fps', 1)),
      m('serverMin', 'Trame serveur min.', fmt(dbg.server?.minFrameTimeMs, 'ms', 2)),
      m('serverMax', 'Trame serveur max.', fmt(dbg.server?.maxFrameTimeMs, 'ms', 2)),
      m('hitches', 'Hitches serveur', text(dbg.server?.hitchCount)),
      m('ping', 'Latence', fmt(dbg.network?.pingMs, 'ms', 1)),
      m('loss', 'Perte de paquets', fmt(dbg.network?.packetLossPercent, '%', 1)),
      m('incoming', 'Débit reçu', fmt(dbg.network && dbg.network.bitsPerSecondIn / 1000, 'kbit/s', 1)),
      m('outgoing', 'Débit envoyé', fmt(dbg.network && dbg.network.bitsPerSecondOut / 1000, 'kbit/s', 1)),
      m('shard', 'Shard', text(dbg.shardName || dbg.shardId)),
    ]
  }

  if (v) {
    out['vehicle-info'] = [
      m('name', 'Nom', text(v.name)),
      m('manufacturer', 'Constructeur', text(v.manufacturer)),
      m('type', 'Type', pick({ 1: 'Vaisseau', 2: 'Véhicule terrestre', 3: 'Gravlev', 4: 'Bateau' }, v.type)),
      m('lights', 'Feux extérieurs', yes(v.lightsEnabled, 'Allumés', 'Éteints')),
      m('doorsOpen', 'Portes (état)', text(v.doors?.openState)),
      m('doorsLock', 'Verrouillage (état)', text(v.doors?.lockState)),
    ]
    out['vehicle-shields'] = [
      m('shields', 'Boucliers', pct(v.shields?.level)),
      m('faces', 'Faces', v.shields?.faces?.map(pct).join(' · ') || '—'),
      m('hull', 'Coque', pct(v.health)),
      m('masterMode', 'Mode de pilotage', pick({ 1: 'Navigation', 2: 'SCM', 3: 'Furtif' }, v.masterMode?.mode)),
      m('spooled', 'Mode chargé', yes(v.masterMode?.spooled)),
    ]
  }

  if (ins) {
    out['flight-instruments'] = [
      m('speed', 'Vitesse', fmt(ins.speed == null ? null : ins.speed * 3.6, 'km/h', 1)),
      m('vertical', 'Vitesse verticale', fmt(ins.verticalSpeedIndicator, 'm/s', 1)),
      m('heading', 'Cap', fmt(ins.heading, '°', 1)),
      m('altitude', 'Altitude', fmt(ins.altitude, 'm')),
      m('radarAltitude', 'Altitude radar', text(distanceConvert(ins.radarAltitude))),
      m('density', 'Densité atmosphérique', fmt(ins.atmosphericDensity, '', 2)),
      m('landed', 'Au sol', yes(flight.state?.isLanded)),
      m('gear', 'Train (état)', text(flight.state?.gear)),
    ]
    out['vehicle-fuel'] = [
      m('hydrogen', 'Hydrogène', pct(ins.hydrogenFuel)),
      m('quantum', 'Quantique', pct(ins.quantumFuel)),
    ]
    out['vehicle-boost'] = [
      m('engaged', 'Boost engagé', yes(ins.boost?.engaged)),
      m('output', 'Puissance', pct(ins.boost?.output)),
      m('reserves', 'Réserve', pct(ins.boost?.reserves)),
      m('critical', 'Critique', yes(ins.boost?.critical)),
    ]
    out['g-meter-hybrid'] = [
      m('current', 'G actuel', fmt(ins.gMeter?.current, 'G', 2)),
      m('max', 'G maximum', fmt(ins.gMeter?.max, 'G', 2)),
    ]
  }

  if (flight?.settings) {
    const labels: Record<string, string> = {
      ifcsCoupled: 'Mode couplé',
      ifcsEsp: 'ESP',
      ifcsGravityCompensation: 'Compensation gravité',
      ifcsGSafe: 'G-Safe',
      ifcsCruiseMode: 'Croisière',
      ifcsSpacebreakEnablesBoost: 'Spacebrake active le boost',
      ifcsSpeedLimiter: 'Limiteur de vitesse',
      ifcsProximityAssist: 'Aide de proximité',
      ifcsProximityAssistLanding: 'Aide à l’atterrissage',
      ifcsStability: 'Stabilité',
      ifcsCore: 'IFCS principal',
      advancedHudEnabledScm: 'HUD avancé SCM',
      advancedHudEnabledNav: 'HUD avancé NAV',
      advancedHudLabels: 'Libellés HUD',
      coursePrediction: 'Prédiction de trajectoire',
      ifcsWindCompensation: 'Compensation du vent',
      ifcsGSafeDisabledByBoost: 'Boost désactive G-Safe',
      ifcsCommandBehaviour: 'Comportement des commandes',
      flightLightAmplification: 'Amplification lumineuse',
    }
    out['vehicle-ifcs'] = Object.entries(flight.settings).map(([key, s]: [string, any]) =>
      m(
        key,
        labels[key] ?? key,
        typeof s === 'boolean' ? yes(s) : !s.enabled ? 'Désactivé' : s.active ? 'Actif' : 'En veille',
      ),
    )
  }

  if (v?.quantumTravel) {
    const q = v.quantumTravel
    out['vehicle-quantum'] = [
      m(
        'state',
        'État',
        pick({ 1: 'Éteint', 2: 'Prêt', 3: 'Alignement', 4: 'En voyage', 5: 'Refroidissement' }, q.state),
      ),
      m('spoolRatio', 'Charge', pct(q.spoolRatio)),
      m('calibrationRatio', 'Calibrage', pct(q.calibrationRatio)),
      m('destination', 'Destination', text(q.destination?.displayName ?? q.destination)),
      m('etaSeconds', 'Temps restant estimé', text(timeConvert(q.etaSeconds))),
      m('remainingDistanceM', 'Distance restante', text(distanceConvert(q.remainingDistanceM))),
    ]
  }

  if (v?.power) {
    const labels: Record<string, string> = {
      powerplants: 'Powerplants',
      engines: 'Engines',
      weapons: 'Weapons',
      coolers: 'Coolers',
      lifeSupport: 'Life Support',
      gravityGenerators: 'Gravity Generators',
      sensors: 'Sensors',
      shieldGenerators: 'Shield Generators',
      shieldEmitters: 'Shield Emitters',
    }
    out['vehicle-power'] = Object.entries(v.power).map(([key, on]) => m(key, labels[key] ?? key, yes(on, 'ON', 'OFF')))
  }

  if (v?.annunciators) {
    out['vehicle-annunciators'] = Object.entries(v.annunciators).map(([key, val]) =>
      m(key, key.toUpperCase(), text(val)),
    )
  }

  if (f.weapons) {
    const w = f.weapons
    out['vehicle-weapons'] = [
      m('preset', 'Groupe', w.presetName || `Groupe ${w.presetIndex + 1}`),
      m('presetName', 'Nom du groupe', w.presetName || `Groupe ${w.presetIndex + 1}`),
      ...w.weapons.map((gun: any, i: number) =>
        m(
          `weapon-${i}`,
          gun.name.replace(/_\d{6,}$/, '').replaceAll('_', ' '),
          gun.readyToFire ? 'Prête' : gun.isPowered ? 'Pas prête' : 'Sans alimentation',
        ),
      ),
      ...w.countermeasures.map((c: any) =>
        m(`cm-${c.type}`, pick({ 1: 'Leurres infrarouges', 2: 'Paillettes radar' }, c.type), text(c.amount)),
      ),
      m('fallbackConvergenceDistance', 'Fallback Convergence Distance', yes(w.settings.fallbackConvergenceDistance)),
      m('magnifiedUi', 'Magnified UI', yes(w.settings.magnifiedUi)),
      m('precisionLines', 'Precision Lines', yes(w.settings.precisionLines)),
      m('staggeredFire', 'Staggered Fire', yes(w.settings.staggeredFire)),
      m('useLagPips', 'Use Lag Pips', yes(w.settings.useLagPips)),
      m('useSinglePips', 'Use Single Pips', yes(w.settings.useSinglePips)),
      m('useFadingPips', 'Use Fading Pips', yes(w.settings.useFadingPips)),
      m('gimbalsLocked', 'Gimbals Locked', yes(w.settings.gimbalsLocked)),
    ]
  }

  if (vit) {
    out['actor-vitals'] = [
      m('health', 'Santé', gauge(vit.health)),
      m('oxygen', 'Oxygène', gauge(vit.oxygen)),
      m('hunger', 'Nutrition', gauge(vit.hunger)),
      m('thirst', 'Hydratation', gauge(vit.thirst)),
      m('heart', 'Rythme cardiaque', fmt(vit.heartRate, 'bpm')),
      m('temperature', 'Température corporelle', fmt(vit.bodyTemperature?.current, '°C', 1)),
      m('intoxication', 'Intoxication', text(vit.intoxicationLevel)),
    ]
  }

  if (actor) {
    out['actor-status'] = [
      m('name', 'Nom', text(actor.playerName)),
      m('locomotion', 'Déplacement', pick({ 1: 'À pied', 2: 'EVA', 3: 'Assis' }, actor.locomotion)),
      m('role', 'Rôle', pick({ 0: 'Non précisé', 1: 'Pilote', 2: 'Tireur', 3: 'Équipage' }, actor.crewRole)),
      m(
        'operatorMode',
        'Mode opérateur',
        pick(
          {
            1: 'Inactif',
            2: 'Navigation',
            3: 'Combat',
            4: 'Tourelle',
            5: 'Missiles',
            6: 'Scan',
            7: 'Minage',
            8: 'Quantique',
            9: 'Ravitaillement',
            11: 'Salvage',
          },
          actor.operatorMode,
        ),
      ),
      m('seat', 'Siège', text(actor.seatName?.replace(/_\d{6,}$/, '').replaceAll('_', ' '))),
      m('credits', 'Crédits', actor.uecBalance != null ? `${fmt(Number(actor.uecBalance))} aUEC` : '—'),
    ]
    out['pilot-law'] = [
      m('location', 'Position', loc?.hierarchy?.map((p: any) => p.displayName || p.id).join(' · ') || '—'),
      m('jurisdiction', 'Juridiction', text(loc?.jurisdiction?.displayName)),
      m('armistice', 'Zone d’armistice', yes(loc?.armisticeZone)),
      m('crime', 'CrimeStat', text(actor.crimeStat)),
    ]
    const c = actor.trackedContract?.details
    if (c) {
      out['actor-contract'] = [
        m('title', 'Titre', text(c.title)),
        m('giver', 'Donneur', text(c.giverName)),
        m('objective', 'Objectif', text(c.currentObjective?.text)),
        m('progress', 'Progression', `${c.objectivesCompleted} / ${c.objectivesTotal}`),
      ]
    }
  }

  if (env) {
    const time = Number(dbg?.universeTimeUnixMs)
    out['environment'] = [
      // Heure universelle en UTC ; disponible seulement avec les infos de debug
      m(
        'verseTime',
        'Heure du Verse (UTC)',
        time ? new Date(time).toLocaleTimeString('fr-FR', { timeZone: 'UTC' }) : '—',
      ),
      m('temperature', 'Température extérieure', fmt(env.externalTemperature, '°C', 1)),
      m('radiation', 'Radiation', fmt(env.ambientRadiationRate, 'µSv/h', 3)),
      m('breathable', 'Atmosphère respirable', yes(env.breathableAtmosphere)),
      m('gravity', 'Gravité', fmt(vit?.gravity, 'G', 2)),
      m('pressure', 'Pression', fmt(vit?.pressure, 'atm', 2)),
    ]
  }

  return out
}

const widgets: Widget[] = [
  { id: 'game-session', label: 'Session' },
  { id: 'game-debug', label: 'Performances et réseau' },
  { id: 'vehicle-info', label: 'Véhicule' },
  { id: 'flight-instruments', label: 'Instruments de vol' },
  { id: 'vehicle-fuel', label: 'Carburant' },
  { id: 'vehicle-boost', label: 'Boost' },
  { id: 'vehicle-shields', label: 'Boucliers et coque' },
  { id: 'vehicle-quantum', label: 'Quantum drive' },
  { id: 'vehicle-annunciators', label: 'Annunciators' },
  { id: 'vehicle-ifcs', label: 'IFCS' },
  { id: 'vehicle-power', label: 'Power' },
  { id: 'vehicle-weapons', label: 'Armement' },
  { id: 'g-meter-hybrid', label: 'G-Meter' },
  { id: 'actor-vitals', label: 'Signes vitaux' },
  { id: 'actor-status', label: 'Joueur' },
  { id: 'pilot-law', label: 'Position et loi' },
  { id: 'actor-contract', label: 'Contrat suivi' },
  { id: 'force-feedback', label: 'Force feedback' },
  { id: 'environment', label: 'Environnement' },
  { id: 'turret', label: 'Tourelle' },
  { id: 'events', label: 'Événements' },
]
// Les modules listés ici passent par items-custom, les autres par items
const CUSTOM = new Set(['vehicle-power', 'vehicle-annunciators'])
const eventNames = [
  'Événement inconnu',
  'Apparition du personnage',
  'Mort du personnage',
  'Entrée dans un siège',
  'Sortie d’un siège',
  'Réapparition du personnage',
  'Personnage neutralisé',
]

const props = defineProps<{
  frame: TelemetryFrame | null
  eventHistory: EventEntry[]
  customizing: boolean
  filter: TelemetryFilter
  widgetOrder: string[]
  hiddenWidgets: string[]
  metricOrder: Record<string, string[]>
  hiddenMetrics: Record<string, string[]>
}>()
const emit = defineEmits<{
  'update:filter': [value: TelemetryFilter]
  'update:widgetOrder': [value: string[]]
  'update:hiddenWidgets': [value: string[]]
  'update:metricOrder': [value: Record<string, string[]>]
  'update:hiddenMetrics': [value: Record<string, string[]>]
}>()

const modules = computed(() => buildModules(props.frame))
const widgetData = computed<Record<string, unknown>>(() => {
  const f: any = props.frame
  return {
    'game-session': f?.game,
    'game-debug': f?.game?.debug,
    'vehicle-info': f?.vehicle?.state,
    'vehicle-weapons': f?.weapons,
    'actor-vitals': f?.actor?.vitals,
    'actor-status': f?.actor?.state,
    'actor-contract': f?.actor?.state?.trackedContract,
    environment: f?.actor?.environment,
    'force-feedback': f?.forceFeedback,
    turret: f?.turret,
  }
})
const gameState = computed(() => modules.value['game-session']?.[0]?.value ?? 'Inconnu')

const timeConvert = (s: number) => {
  if (s == null || !Number.isFinite(Number(s))) return '—'
  const total = Math.max(0, Math.round(Number(s)))
  const h = Math.floor(total / 3600)
  const min = Math.floor((total % 3600) / 60)
  const sec = total % 60
  const mmss = `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
  return h ? `${h}:${mmss}` : mmss
}

const distanceConvert = (d: number) => {
  if (d == null || !Number.isFinite(Number(d))) return '—'
  const m = Number(d)
  const fmt = (v: number) => v.toLocaleString('fr-FR', { maximumFractionDigits: 1 })
  if (m >= 1e9) return `${fmt(m / 1e9)} Gm`
  if (m >= 1e6) return `${fmt(m / 1e6)} Mm`
  if (m >= 1e3) return `${fmt(m / 1e3)} km`
  return `${Math.round(m)} m`
}

// Disponibilité, stabilisée pendant 350 ms pour éviter le clignotement
const has = (id: string) =>
  id === 'events' ? props.eventHistory.length > 0 : Boolean(modules.value[id] || widgetData.value[id])
const signature = computed(() => widgets.map((w) => Number(has(w.id))).join(''))
const snapshot = () => Object.fromEntries(widgets.map((w) => [w.id, has(w.id)])) as Record<string, boolean>
const stable = ref(snapshot())
let timer: ReturnType<typeof setTimeout> | undefined
watch(signature, () => {
  clearTimeout(timer)
  timer = setTimeout(() => (stable.value = snapshot()), 350)
})

const filterOpen = ref(false)
const filterRoot = ref<HTMLElement | null>(null)
const counts = computed(() => {
  const visible = widgets.filter((w) => props.customizing || !props.hiddenWidgets.includes(w.id))
  const available = visible.filter((w) => stable.value[w.id]).length
  return { all: visible.length, available, unavailable: visible.length - available }
})
const frozen = ref({ ...counts.value })
const filterOptions = computed(() => {
  const c = filterOpen.value ? frozen.value : counts.value
  return [
    { value: 'all' as const, label: `Tous les modules (${c.all})` },
    { value: 'available' as const, label: `Disponibles (${c.available})` },
    { value: 'unavailable' as const, label: `Sans données reçues (${c.unavailable})` },
  ]
})
const filterLabel = computed(() => filterOptions.value.find((o) => o.value === props.filter)?.label)
function toggleFilter() {
  if (!filterOpen.value) frozen.value = { ...counts.value }
  filterOpen.value = !filterOpen.value
}
function selectFilter(value: TelemetryFilter) {
  emit('update:filter', value)
  filterOpen.value = false
}
function closeOutside(event: PointerEvent) {
  if (event.target instanceof Node && !filterRoot.value?.contains(event.target)) filterOpen.value = false
}
onMounted(() => window.addEventListener('pointerdown', closeOutside))
onBeforeUnmount(() => {
  clearTimeout(timer)
  window.removeEventListener('pointerdown', closeOutside)
})

const order = computed(() => {
  const saved = props.widgetOrder.filter((id) => widgets.some((w) => w.id === id))
  return [...saved, ...widgets.map((w) => w.id).filter((id) => !saved.includes(id))]
})
const arranged = computed(() =>
  order.value
    .map((id) => widgets.find((w) => w.id === id)!)
    .filter(
      (w) =>
        props.customizing ||
        (!props.hiddenWidgets.includes(w.id) &&
          (props.filter === 'all' || Boolean(stable.value[w.id]) === (props.filter === 'available'))),
    ),
)

function setHidden(id: string, hidden: boolean) {
  emit(
    'update:hiddenWidgets',
    hidden ? [...new Set([...props.hiddenWidgets, id])] : props.hiddenWidgets.filter((i) => i !== id),
  )
}
function moveWidget(id: string, target: string) {
  const ids = [...order.value]
  const from = ids.indexOf(id)
  const to = ids.indexOf(target)
  if (from < 0 || to < 0 || from === to) return
  ids.splice(from, 1)
  ids.splice(to, 0, id)
  emit('update:widgetOrder', ids)
}
function moveBy(id: string, offset: number) {
  const target = order.value[order.value.indexOf(id) + offset]
  if (target) moveWidget(id, target)
}
let dragged: string | null = null
function startDrag(event: DragEvent, id: string) {
  if (!props.customizing || !event.dataTransfer) return
  dragged = id
  event.dataTransfer.setData('text/plain', id)
}
function drop(id: string) {
  if (props.customizing && dragged) moveWidget(dragged, id)
  dragged = null
}
</script>

<template>
  <template v-if="frame">
    <div class="dashboard-title">
      <div>
        <h2>Télémétrie en direct</h2>
        <p>{{ gameState }}</p>
      </div>
      <span class="muted">Trame {{ (frame as any).header?.sequence ?? '—' }}</span>
    </div>
    <div ref="filterRoot" class="telemetry-filter-control">
      <button
        type="button"
        class="telemetry-filter-trigger"
        :disabled="customizing"
        :aria-expanded="filterOpen"
        @click="toggleFilter"
      >
        {{ filterLabel }}
        <span aria-hidden="true">{{ filterOpen ? '▴' : '▾' }}</span>
      </button>
      <div v-show="filterOpen" class="telemetry-filter-options" role="listbox">
        <button
          v-for="option in filterOptions"
          :key="option.value"
          type="button"
          role="option"
          :aria-selected="filter === option.value"
          @click="selectFilter(option.value)"
        >
          {{ option.label }}
        </button>
      </div>
    </div>
    <p v-if="customizing" class="hint">Tous les modules sont affichés pendant la personnalisation.</p>
    <p v-if="!arranged.length" class="empty">Aucun module affiché pour ce filtre.</p>

    <div class="dashboard">
      <section
        v-for="widget in arranged"
        :key="widget.id"
        class="card"
        :class="{ editing: customizing, hiddenItem: hiddenWidgets.includes(widget.id) }"
        :draggable="customizing"
        @dragstart="startDrag($event, widget.id)"
        @dragend="dragged = null"
        @dragover.prevent
        @drop.prevent="drop(widget.id)"
      >
        <div v-if="customizing" class="edit-controls">
          <span class="drag-handle" aria-hidden="true">⋮⋮</span>
          <label class="checkbox">
            <input
              type="checkbox"
              :checked="!hiddenWidgets.includes(widget.id)"
              @change="setHidden(widget.id, !($event.target as HTMLInputElement).checked)"
            />
            Afficher
          </label>
          <span class="spacer" />
          <button
            type="button"
            class="text-button"
            :aria-label="`Déplacer ${widget.label} avant`"
            @click="moveBy(widget.id, -1)"
          >
            ↑
          </button>
          <button
            type="button"
            class="text-button"
            :aria-label="`Déplacer ${widget.label} après`"
            @click="moveBy(widget.id, 1)"
          >
            ↓
          </button>
        </div>

        <h3 class="widget-label">{{ widget.label }}</h3>

        <ul v-if="widget.id === 'events' && eventHistory.length" class="weapons">
          <li v-for="(event, index) in eventHistory" :key="index">
            <span>{{ eventNames[event.type] || `Événement ${event.type}` }}</span>
            <span>{{ event.time }}</span>
          </li>
        </ul>
        <TelemetryMetrics
          v-else-if="modules[widget.id]"
          :items="CUSTOM.has(widget.id) ? undefined : modules[widget.id]"
          :items-custom="CUSTOM.has(widget.id) ? modules[widget.id] : undefined"
          :order="metricOrder[widget.id] || []"
          :hidden="hiddenMetrics[widget.id] || []"
          :customizing="customizing"
          layout="metrics"
          @update:order="emit('update:metricOrder', { ...metricOrder, [widget.id]: $event })"
          @update:hidden="emit('update:hiddenMetrics', { ...hiddenMetrics, [widget.id]: $event })"
        />
        <p v-else-if="!widgetData[widget.id]" class="empty">Aucune donnée reçue pour ce module.</p>

        <details v-if="widgetData[widget.id]" class="telemetry-details">
          <summary>Toutes les données</summary>
          <TelemetryData :value="widgetData[widget.id]" />
        </details>
      </section>
    </div>
  </template>
  <section v-else class="empty-dashboard">
    <h2>Première trame en cours de réception</h2>
    <p>Le tableau s’affichera dès que le jeu enverra sa première trame.</p>
  </section>
</template>

<style scoped>
.widget-label {
  font-size: 1.5rem;
}
</style>
