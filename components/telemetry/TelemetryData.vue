<script setup lang="ts">
import { intlLocale, t } from '../../i18n'

const props = defineProps<{ value: unknown }>()

const labels: Record<string, string> = {
  state: 'État',
  settings: 'Réglages',
  instruments: 'Instruments',
  name: 'Nom',
  className: 'Classe',
  manufacturer: 'Fabricant',
  type: 'Type',
  lightsEnabled: 'Éclairage',
  doors: 'Portes',
  openState: 'Ouverture',
  lockState: 'Verrouillage',
  annunciators: 'Alertes',
  flight: 'Vol',
  power: 'Alimentation',
  shields: 'Boucliers',
  level: 'Niveau',
  faces: 'Faces',
  health: 'Santé',
  masterMode: 'Mode principal',
  mode: 'Mode',
  spooled: 'Chargé',
  quantumTravel: 'Voyage quantique',
  spoolRatio: 'Charge',
  calibrationRatio: 'Calibration',
  destination: 'Destination',
  etaSeconds: 'Temps restant (s)',
  remainingDistanceM: 'Distance restante (m)',
  isLanded: 'Au sol',
  gear: 'Train d’atterrissage',
  vtol: 'VTOL',
  transformation: 'Transformation',
  enabled: 'Disponible',
  active: 'Actif',
  speed: 'Vitesse (m/s)',
  hydrogenFuel: 'Hydrogène',
  quantumFuel: 'Carburant quantique',
  gMeter: 'Accélération (G)',
  boost: 'Boost',
  engaged: 'Engagé',
  output: 'Puissance',
  reserves: 'Réserves',
  critical: 'Critique',
  altitude: 'Altitude (m)',
  radarAltitude: 'Altitude radar (m)',
  verticalSpeedIndicator: 'Vitesse verticale (m/s)',
  atmosphericDensity: 'Densité atmosphérique',
  heading: 'Cap',
  current: 'Valeur',
  max: 'Maximum',
  vitals: 'Signes vitaux',
  oxygen: 'Oxygène',
  hunger: 'Nutrition',
  thirst: 'Hydratation',
  bodyTemperature: 'Température corporelle',
  heartRate: 'Fréquence cardiaque',
  gravity: 'Gravité',
  pressure: 'Pression',
  intoxicationLevel: 'Intoxication',
  environment: 'Environnement',
  externalTemperature: 'Température extérieure',
  ambientRadiationRate: 'Radiation ambiante',
  breathableAtmosphere: 'Atmosphère respirable',
  locomotion: 'Déplacement',
  crewRole: 'Rôle',
  seatName: 'Siège',
  operatorMode: 'Mode opérateur',
  uecBalance: 'Crédits',
  location: 'Position',
  hierarchy: 'Lieux',
  jurisdiction: 'Juridiction',
  armisticeZone: 'Zone d’armistice',
  trackedContract: 'Contrat suivi',
  playerName: 'Joueur',
  crimeStat: 'CrimeStat',
  displayName: 'Nom affiché',
  details: 'Détails',
  title: 'Titre',
  giverName: 'Donneur',
  currentObjective: 'Objectif',
  text: 'Texte',
  objectivesCompleted: 'Objectifs terminés',
  objectivesTotal: 'Objectifs totaux',
  endsAtUnixMs: 'Fin (UTC, ms)',
  presetIndex: 'Groupe',
  presetName: 'Nom du groupe',
  weapons: 'Armes',
  countermeasures: 'Contre-mesures',
  amount: 'Quantité',
  isPowered: 'Alimentée',
  readyToFire: 'Prête à tirer',
  containedInPreset: 'Dans le groupe',
  events: 'Événements',
  angular: 'Rotation',
  linear: 'Translation',
  resistance: 'Résistance',
  damping: 'Amortissement',
  gunfire: 'Recul des tirs',
  stickShaker: 'Vibrations d’alerte',
  lightAmplification: 'Vision nocturne',
  gameMode: 'Mode de jeu',
  menuOpen: 'Menu ouvert',
  debug: 'Diagnostic',
  fps: 'FPS',
  frameTimeMs: 'Temps de trame (ms)',
  mainThreadMs: 'Thread principal (ms)',
  renderThreadMs: 'Rendu (ms)',
  gpuMs: 'GPU (ms)',
  vram: 'Mémoire vidéo',
  usedMb: 'Utilisée (Mio)',
  budgetMb: 'Budget (Mio)',
  network: 'Réseau',
  server: 'Serveur',
  pingMs: 'Latence (ms)',
  packetLossPercent: 'Perte de paquets (%)',
  shardName: 'Shard',
  sequence: 'Numéro de trame',
  gameTimeUnixMs: 'Heure du jeu (UTC, ms)',
}

const items = computed(() => {
  const result: { id: string; label: string; value: string }[] = []
  function visit(value: unknown, path: string[], id: string) {
    if (value == null) return
    if (Array.isArray(value)) {
      if (!value.length) result.push({ id, label: path.join(' · '), value: t('Aucun élément') })
      else value.forEach((item, index) => visit(item, [...path, String(index + 1)], `${id}.${index}`))
    } else if (typeof value === 'object') {
      for (const [key, item] of Object.entries(value)) {
        const label = labels[key] ? t(labels[key]) : key.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        visit(item, [...path, label], id ? `${id}.${key}` : key)
      }
    } else {
      const formatted =
        typeof value === 'boolean'
          ? t(value ? 'Oui' : 'Non')
          : typeof value === 'number'
            ? new Intl.NumberFormat(intlLocale(), { maximumFractionDigits: 4 }).format(value)
            : String(value) || '—'
      result.push({ id, label: path.join(' · '), value: formatted })
    }
  }
  visit(props.value, [], '')
  return result
})
</script>

<template>
  <p v-if="!items.length" class="empty">{{ t('Aucune donnée transmise pour le moment.') }}</p>
  <dl v-else class="telemetry-data">
    <div v-for="item in items" :key="item.id">
      <dt>{{ item.label }}</dt>
      <dd>{{ item.value }}</dd>
    </div>
  </dl>
</template>

<style scoped>
.telemetry-data {
  display: grid;
  gap: 7px;
  margin: 10px 0 0;
  font-size: 12px;
}
.telemetry-data div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
}
.telemetry-data dt {
  color: #a7b2c0;
  overflow-wrap: anywhere;
}
.telemetry-data dd {
  margin: 0;
  text-align: right;
  overflow-wrap: anywhere;
}
</style>
