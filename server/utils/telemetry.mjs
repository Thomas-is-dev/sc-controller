import { Client, credentials, Metadata } from '@grpc/grpc-js'
import protobuf from 'protobufjs'

const servicePath = '/sc.game.telemetry.v1.GameTelemetryService/'

// SDK telemetry v1 wire fields used by the dashboard.

const schemas = protobuf.parse(`
  syntax = "proto3";

  message Availability { bool enabled = 1; bool active = 2; }
  message Gauge { float current = 1; float max = 2; }
  message LocationName { string id = 1; string display_name = 2; }
  message Location { repeated LocationName hierarchy = 1; LocationName jurisdiction = 2; bool armistice_zone = 3; }
  message ContractObjective { string text = 1; }
  message ContractDetails {
    string contract_id = 1;
    string title = 2;
    string giver_name = 3;
    ContractObjective current_objective = 4;
    uint32 objectives_completed = 5;
    uint32 objectives_total = 6;
    optional int64 ends_at_unix_ms = 7;
  }
  message Contract { uint32 revision = 1; ContractDetails details = 2; }

  message ActorState {
    int32 locomotion = 1;
    int32 crew_role = 2;
    string seat_name = 3;
    int64 uec_balance = 4;
    optional int32 operator_mode = 5;
    Location location = 6;
    Contract tracked_contract = 7;
    uint32 crime_stat = 8;
    string player_name = 9;
  }

  message Vitals {
    Gauge health = 1;
    Gauge oxygen = 2;
    Gauge hunger = 3;
    Gauge thirst = 4;
    Gauge body_temperature = 5;
    float heart_rate = 7;
    float gravity = 8;
    float pressure = 9;
    int32 intoxication_level = 10;
  }

  message Environment {
    float external_temperature = 1;
    float ambient_radiation_rate = 2;
    bool breathable_atmosphere = 3;
  }

  message Actor {
    Vitals vitals = 1;
    ActorState state = 2;
    Environment environment = 3;
  }

  message DoorState { int32 open_state = 1; int32 lock_state = 2; }

  message Annunciators {
    int32 pwr = 1;
    int32 wpn = 2;
    int32 thr = 3;
    int32 shld = 4;
    int32 cool = 5;
    int32 qdrv = 6;
    int32 radr = 7;
    int32 prox = 8;
    int32 hit = 9;
    int32 misl = 10;
  }

  message FlightState {
    bool is_landed = 1;
    optional int32 gear = 2;
    optional int32 vtol = 3;
    optional int32 transformation = 4;
  }

  message FlightSettings {
    Availability ifcs_coupled = 1;
    Availability ifcs_esp = 2;
    Availability ifcs_gravity_compensation = 3;
    Availability ifcs_g_safe = 4;
    Availability ifcs_cruise_mode = 5;
    bool ifcs_spacebreak_enables_boost = 6;
    Availability ifcs_speed_limiter = 7;
    Availability ifcs_proximity_assist = 8;
    Availability ifcs_proximity_assist_landing = 9;
    Availability ifcs_stability = 10;
    Availability ifcs_core = 11;
    bool advanced_hud_enabled_scm = 12;
    bool advanced_hud_enabled_nav = 13;
    bool advanced_hud_labels = 14;
    bool course_prediction = 15;
    Availability ifcs_wind_compensation = 16;
    bool ifcs_g_safe_disabled_by_boost = 17;
    Availability ifcs_command_behaviour = 18;
    bool flight_light_amplification = 19;
  }

  message Boost {
    bool engaged = 1;
    float output = 2;
    float reserves = 3;
    bool critical = 4;
  }

  message Instruments {
    float speed = 1;
    float hydrogen_fuel = 2;
    optional float quantum_fuel = 3;
    Gauge g_meter = 4;
    Boost boost = 5;
    optional float altitude = 6;
    float radar_altitude = 7;
    float vertical_speed_indicator = 8;
    float atmospheric_density = 9;
    float heading = 10;
  }

  message Flight {
    FlightState state = 1;
    FlightSettings settings = 2;
    Instruments instruments = 3;
  }

  message Power {
    bool powerplants = 1;
    bool engines = 2;
    bool weapons = 3;
    bool coolers = 4;
    bool life_support = 5;
    bool gravity_generators = 6;
    bool sensors = 7;
    bool shield_generators = 8;
    bool shield_emitters = 9;
  }

  message Shields {
    float level = 1;
    repeated float faces = 2;
  }

  message MasterMode {
    int32 mode = 1;
    bool spooled = 2;
  }

  message QuantumTravel {
    int32 state = 1;
    float spool_ratio = 2;
    float calibration_ratio = 3;
    LocationName destination = 4;
    optional float eta_seconds = 5;
    optional double remaining_distance_m = 6;
  }

  message VehicleState {
    string name = 1;
    string class_name = 2;
    string manufacturer = 3;
    int32 type = 4;
    bool lights_enabled = 5;
    DoorState doors = 6;
    Annunciators annunciators = 7;
    Flight flight = 8;
    Power power = 9;
    Shields shields = 10;
    optional float health = 11;
    MasterMode master_mode = 12;
    QuantumTravel quantum_travel = 13;
  }

  message Vehicle { VehicleState state = 2; }

  message WeaponSettings {
    bool fallback_convergence_distance = 1;
    bool magnified_ui = 2;
    bool precision_lines = 3;
    bool staggered_fire = 4;
    bool use_lag_pips = 5;
    bool use_single_pips = 6;
    bool use_fading_pips = 7;
    bool gimbals_locked = 8;
  }

  message Weapon {
    string name = 1;
    bool is_powered = 2;
    bool ready_to_fire = 3;
    bool contained_in_preset = 4;
  }

  message Countermeasure {
    int32 type = 1;
    uint32 amount = 2;
  }

  message Weapons {
    WeaponSettings settings = 1;
    uint32 preset_index = 2;
    string preset_name = 3;
    repeated Weapon weapons = 4;
    repeated Countermeasure countermeasures = 5;
  }

  message Event { int32 type = 1; }
  message Events { repeated Event events = 1; }

  message AxisFeedback {
    float resistance = 1;
    float damping = 2;
  }

  message FeedbackAxes {
    AxisFeedback x = 1;
    AxisFeedback y = 2;
    AxisFeedback z = 3;
  }

  message ForceFeedback {
    FeedbackAxes angular = 2;
    FeedbackAxes linear = 3;
    float gunfire = 4;
    float stick_shaker = 5;
  }

  message Turret { bool light_amplification = 1; }

  message VideoMemory {
    uint32 used_mb = 1;
    uint32 budget_mb = 2;
  }

  message Network {
    float ping_ms = 1;
    float packet_loss_percent = 2;
    uint32 bits_per_second_in = 3;
    uint32 bits_per_second_out = 4;
  }

  message ServerPerformance {
    float fps = 1;
    float min_frame_time_ms = 2;
    float max_frame_time_ms = 3;
    uint32 hitch_count = 4;
  }

  message Debug {
    float fps = 1;
    float frame_time_ms = 2;
    float main_thread_ms = 3;
    float render_thread_ms = 4;
    optional float gpu_ms = 5;
    VideoMemory vram = 6;
    Network network = 7;
    ServerPerformance server = 8;
    int64 universe_time_unix_ms = 9;
    optional string shard_id = 10;
    optional string shard_name = 11;
  }

  message Game {
    int32 state = 1;
    bool menu_open = 2;
    string game_mode = 3;
    Debug debug = 5;
  }

  message Header {
    uint64 sequence = 1;
    int64 game_time_unix_ms = 2;
  }

  // ==============================
  // TELEMETRY STREAM
  // ==============================

  message TelemetryStreamRequest {}

  message Frame {
    Header header = 1;
    Vehicle vehicle = 3;
    Weapons weapons = 4;
    Events events = 5;
    Actor actor = 6;
    ForceFeedback force_feedback = 7;
    Turret turret = 8;
    Game game = 9;
  }

  message TelemetryStreamResponse {
    reserved 2;
    Header header = 1;
    Vehicle vehicle = 3;
    Weapons weapons = 4;
    Events events = 5;
    Actor actor = 6;
    ForceFeedback force_feedback = 7;
    Turret turret = 8;
    Game game = 9;
  }

  // ==============================
  // GAME ACTIONS
  // ==============================

  enum TriggerGameActionStatus {
    TRIGGER_GAME_ACTION_STATUS_UNSPECIFIED = 0;
    TRIGGER_GAME_ACTION_STATUS_OK = 1;
    TRIGGER_GAME_ACTION_STATUS_UNKNOWN_ACTION = 2;
    TRIGGER_GAME_ACTION_STATUS_MAP_INACTIVE = 3;
    TRIGGER_GAME_ACTION_STATUS_RATE_LIMITED = 4;
    TRIGGER_GAME_ACTION_STATUS_FAILED = 5;
    TRIGGER_GAME_ACTION_STATUS_HOLD_NOT_ALLOWED = 6;
    TRIGGER_GAME_ACTION_STATUS_FILTERED = 7;
  }

  message TriggerGameActionRequest {
    string action_name = 1;
    optional uint32 hold_ms = 2;
  }

  message TriggerGameActionResponse {
    TriggerGameActionStatus status = 1;
    string message = 2;
  }

  message ListTriggerableActionsRequest {}

  message TriggerableAction {
    string action_name = 1;
    string category = 2;
    bool holdable = 3;
  }

  message ListTriggerableActionsResponse {
    repeated TriggerableAction actions = 1;
  }

  // ==============================
  // COMPATIBILITY WITH EXISTING CODE
  // ==============================

  message ActionList {
    repeated TriggerableAction actions = 1;
  }

  message ActionRequest {
    string action_name = 1;
    optional uint32 hold_ms = 2;
  }

  message ActionResponse {
    int32 status = 1;
    string message = 2;
  }

  // ==============================
  // GAME TELEMETRY SERVICE
  // ==============================

  service GameTelemetryService {
    rpc TelemetryStream(
      TelemetryStreamRequest
    ) returns (stream TelemetryStreamResponse);

    rpc TriggerGameAction(
      TriggerGameActionRequest
    ) returns (TriggerGameActionResponse);

    rpc ListTriggerableActions(
      ListTriggerableActionsRequest
    ) returns (ListTriggerableActionsResponse);
  }

`).root

const frameSchema = schemas.lookupType('Frame')
const actionListSchema = schemas.lookupType('ActionList')
const actionRequestSchema = schemas.lookupType('ActionRequest')
const actionResponseSchema = schemas.lookupType('ActionResponse')

export function decodeFrame(buffer) {
  return frameSchema.toObject(frameSchema.decode(buffer), {
    longs: String,
    defaults: true,
  })
}

export function validateConnection(address, password) {
  if (
    typeof address !== 'string' ||
    !/^(localhost|127\.0\.0\.1|192\.168\.(25[0-5]|2[0-4]\d|1?\d?\d)\.(25[0-5]|2[0-4]\d|1?\d?\d)):\d{1,5}$/.test(address)
  ) {
    return 'Utilisez localhost:port, 127.0.0.1:port ou 192.168.x.x:port.'
  }
  const port = Number(address.slice(address.lastIndexOf(':') + 1))
  if (port < 1024 || port > 65535) {
    return 'Le port doit être compris entre 1024 et 65535.'
  }
  if (typeof password !== 'string' || !/^[\x21-\x7e](?:[\x20-\x7e]{0,126}[\x21-\x7e])?$/.test(password)) {
    return 'La phrase secrète doit contenir 1 à 128 caractères ASCII imprimables, sans espace aux extrémités.'
  }
  return null
}

export function openTelemetry(address, password) {
  const client = new Client(address, credentials.createInsecure())
  const metadata = new Metadata()
  metadata.set('authorization', `Bearer ${password}`)
  const call = client.makeServerStreamRequest(
    `${servicePath}TelemetryStream`,
    () => Buffer.alloc(0),
    decodeFrame,
    {},
    metadata,
  )
  return {
    call,
    close() {
      call.cancel()
      client.close()
    },
  }
}

function unary(address, password, method, request, serializer, responseSchema) {
  const client = new Client(address, credentials.createInsecure())
  const metadata = new Metadata()
  metadata.set('authorization', `Bearer ${password}`)
  return new Promise((resolve, reject) => {
    client.makeUnaryRequest(
      `${servicePath}${method}`,
      serializer,
      (buffer) =>
        responseSchema.toObject(responseSchema.decode(buffer), {
          defaults: true,
        }),
      request,
      metadata,
      { deadline: Date.now() + 5000 },
      (error, result) => {
        client.close()
        if (error) reject(error)
        else resolve(result)
      },
    )
  })
}

export function listActions(address, password) {
  return unary(address, password, 'ListTriggerableActions', {}, () => Buffer.alloc(0), actionListSchema)
}

export function triggerAction(address, password, actionName, holdMs) {
  const request = holdMs ? { actionName, holdMs } : { actionName }
  return unary(
    address,
    password,
    'TriggerGameAction',
    request,
    (value) => Buffer.from(actionRequestSchema.encode(value).finish()),
    actionResponseSchema,
  )
}
