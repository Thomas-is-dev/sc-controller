export interface Gauge {
  current: number
  max: number
}

export interface LocationName {
  id: string
  displayName: string
}

export interface TelemetryFrame {
  header?: { sequence: string; gameTimeUnixMs: string } | null
  game?: {
    state: number
    menuOpen: boolean
    gameMode: string
    debug?: GameDebugInfo | null
  } | null
  actor?: {
    vitals?: ActorVitals | null
    state?: ActorState | null
    environment?: {
      externalTemperature: number
      ambientRadiationRate: number
      breathableAtmosphere: boolean
    } | null
  } | null
  vehicle?: { state?: VehicleState | null } | null
  weapons?: WeaponsFrame | null
  events?: { events: { type: number }[] } | null
  forceFeedback?: {
    angular?: FeedbackAxes | null
    linear?: FeedbackAxes | null
    gunfire: number
    stickShaker: number
  } | null
  turret?: { lightAmplification: boolean } | null
}

export interface ActorVitals {
  health?: Gauge | null
  oxygen?: Gauge | null
  hunger?: Gauge | null
  thirst?: Gauge | null
  bodyTemperature?: Gauge | null
  heartRate: number
  gravity: number
  pressure: number
  intoxicationLevel: number
}

export interface ActorState {
  locomotion: number
  crewRole: number
  seatName: string
  uecBalance: string
  operatorMode?: number
  location?: {
    hierarchy: LocationName[]
    jurisdiction?: LocationName | null
    armisticeZone: boolean
  } | null
  trackedContract?: {
    revision: number
    details?: {
      contractId: string
      title: string
      giverName: string
      currentObjective?: { text: string } | null
      objectivesCompleted: number
      objectivesTotal: number
      endsAtUnixMs?: string
    } | null
  } | null
  crimeStat: number
  playerName: string
}

export interface Availability {
  enabled: boolean
  active: boolean
}

export interface VehicleState {
  name: string
  className: string
  manufacturer: string
  type: number
  lightsEnabled: boolean
  doors?: { openState: number; lockState: number } | null
  annunciators?: Record<string, number> | null
  flight?: {
    state?: {
      isLanded: boolean
      gear?: number
      vtol?: number
      transformation?: number
    } | null
    settings?: {
      ifcsCoupled?: Availability | null
      ifcsEsp?: Availability | null
      ifcsGravityCompensation?: Availability | null
      ifcsGSafe?: Availability | null
      ifcsCruiseMode?: Availability | null
      ifcsSpeedLimiter?: Availability | null
      ifcsProximityAssist?: Availability | null
      ifcsProximityAssistLanding?: Availability | null
      ifcsStability?: Availability | null
      ifcsCore?: Availability | null
      ifcsWindCompensation?: Availability | null
      ifcsCommandBehaviour?: Availability | null
      [key: string]: unknown
    } | null
    instruments?: {
      speed: number
      hydrogenFuel: number
      quantumFuel?: number
      gMeter?: Gauge | null
      boost?: { engaged: boolean; output: number; reserves: number; critical: boolean } | null
      altitude?: number
      radarAltitude: number
      verticalSpeedIndicator: number
      atmosphericDensity: number
      heading: number
    } | null
  } | null
  power?: Record<string, boolean> | null
  shields?: { level: number; faces: number[] } | null
  health?: number
  masterMode?: { mode: number; spooled: boolean } | null
  quantumTravel?: {
    state: number
    spoolRatio: number
    calibrationRatio: number
    destination?: LocationName | null
    etaSeconds?: number
    remainingDistanceM?: number
  } | null
}

export interface WeaponsFrame {
  settings?: Record<string, boolean> | null
  presetIndex: number
  presetName: string
  weapons: { name: string; isPowered: boolean; readyToFire: boolean; containedInPreset: boolean }[]
  countermeasures: { type: number; amount: number }[]
}

export interface FeedbackAxes {
  x?: { resistance: number; damping: number } | null
  y?: { resistance: number; damping: number } | null
  z?: { resistance: number; damping: number } | null
}

export interface GameDebugInfo {
  fps: number
  frameTimeMs: number
  mainThreadMs: number
  renderThreadMs: number
  gpuMs?: number
  vram?: { usedMb: number; budgetMb: number } | null
  network?: {
    pingMs: number
    packetLossPercent: number
    bitsPerSecondIn: number
    bitsPerSecondOut: number
  } | null
  server?: { fps: number; minFrameTimeMs: number; maxFrameTimeMs: number; hitchCount: number } | null
  universeTimeUnixMs: string
  shardId?: string
  shardName?: string
}
