import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { Server, ServerCredentials, status } from '@grpc/grpc-js'
import protobuf from 'protobufjs'
import {
  decodeFrame,
  listActions,
  openTelemetry,
  triggerAction,
  validateConnection,
} from '../server/utils/telemetry.mjs'
import { mergeTelemetryFrames } from '../server/utils/frame-buffer.mjs'

function frameFixture() {
  const writer = protobuf.Writer.create()
  writer.uint32(10).fork().uint32(8).uint64(42).ldelim()
  writer
    .uint32(50)
    .fork()
    .uint32(10)
    .fork()
    .uint32(61)
    .float(85)
    .ldelim()
    .uint32(18)
    .fork()
    .uint32(74)
    .string('Citizen')
    .ldelim()
    .ldelim()
  writer
    .uint32(26)
    .fork()
    .uint32(18)
    .fork()
    .uint32(10)
    .string('Aurora')
    .uint32(66)
    .fork()
    .uint32(26)
    .fork()
    .uint32(13)
    .float(100)
    .uint32(21)
    .float(0.5)
    .ldelim()
    .ldelim()
    .ldelim()
    .ldelim()
  writer.uint32(74).fork().uint32(8).int32(3).ldelim()
  return writer.finish()
}

test('validation limits the target to local addresses and rejects invalid passphrases', () => {
  assert.equal(validateConnection('127.0.0.1:2942', 'secret value'), null)
  assert.equal(validateConnection('192.168.1.1:2942', 'secret value'), null)
  assert.equal(validateConnection('localhost:2942', 'secret value'), null)
  for (const address of [
    '192.168.999.1:2942',
    '8.8.8.8:2942',
    '127.0.0.1:80',
    '127.0.0.1:65536',
    '127.0.0.1:2942/path',
  ]) {
    assert.ok(validateConnection(address, 'secret'), `adresse acceptée à tort : ${address}`)
  }
  for (const password of ['', ' secret', 'secret ', 'é', 'a'.repeat(129)]) {
    assert.ok(validateConnection('127.0.0.1:2942', password))
  }
  assert.equal(validateConnection('127.0.0.1:2942', 'a'.repeat(128)), null)
})

test('decodes SDK telemetry fields without inventing optional values', () => {
  const frame = decodeFrame(frameFixture())
  assert.equal(frame.header.sequence, '42')
  assert.equal(frame.actor.state.playerName, 'Citizen')
  assert.equal(frame.actor.vitals.heartRate, 85)
  assert.equal(frame.game.state, 3)
  assert.equal(frame.vehicle.state.name, 'Aurora')
  assert.equal(frame.vehicle.state.flight.instruments.speed, 100)
  assert.equal(frame.vehicle.state.flight.instruments.hydrogenFuel, 0.5)
  assert.equal(frame.vehicle.state.flight.instruments.quantumFuel, undefined)
  assert.equal(frame.vehicle.state.flight.instruments.altitude, undefined)
  assert.equal(frame.vehicle.state.health, undefined)
})

test('decodes additional SDK modules and nested vehicle and actor data', () => {
  const writer = protobuf.Writer.create()
  writer.uint32(42).fork().uint32(10).fork().uint32(8).int32(3).ldelim().ldelim()
  writer
    .uint32(50)
    .fork()
    .uint32(18)
    .fork()
    .uint32(8)
    .int32(3)
    .uint32(16)
    .int32(2)
    .uint32(40)
    .int32(4)
    .ldelim()
    .uint32(26)
    .fork()
    .uint32(21)
    .float(2.5)
    .uint32(24)
    .bool(true)
    .ldelim()
    .ldelim()
  writer
    .uint32(26)
    .fork()
    .uint32(18)
    .fork()
    .uint32(50)
    .fork()
    .uint32(8)
    .int32(2)
    .uint32(16)
    .int32(1)
    .ldelim()
    .uint32(106)
    .fork()
    .uint32(8)
    .int32(4)
    .uint32(49)
    .double(12345)
    .ldelim()
    .ldelim()
    .ldelim()
  writer.uint32(58).fork().uint32(37).float(0.75).ldelim()
  writer.uint32(66).fork().uint32(8).bool(true).ldelim()
  const frame = decodeFrame(writer.finish())
  assert.equal(frame.events.events[0].type, 3)
  assert.equal(frame.actor.state.locomotion, 3)
  assert.equal(frame.actor.state.crewRole, 2)
  assert.equal(frame.actor.state.operatorMode, 4)
  assert.equal(frame.actor.environment.ambientRadiationRate, 2.5)
  assert.equal(frame.vehicle.state.doors.openState, 2)
  assert.equal(frame.vehicle.state.quantumTravel.remainingDistanceM, 12345)
  assert.equal(frame.forceFeedback.gunfire, 0.75)
  assert.equal(frame.turret.lightAmplification, true)
  assert.equal(frame.vehicle.state.quantumTravel.etaSeconds, undefined)
})

test('preserves all discrete events when frames are coalesced', () => {
  const first = { header: { sequence: '1' }, events: { events: [{ type: 1 }] } }
  const next = { header: { sequence: '2' }, events: { events: [{ type: 3 }] } }
  const result = mergeTelemetryFrames(mergeTelemetryFrames(first, next), { header: { sequence: '3' } })
  assert.deepEqual(result, { header: { sequence: '3' }, events: { events: [{ type: 1 }, { type: 3 }] } })
  assert.deepEqual(first.events.events, [{ type: 1 }])
})

test('streams multiple frames and propagates authentication failures', async (t) => {
  const server = new Server()
  server.addService(
    {
      TelemetryStream: {
        path: '/sc.game.telemetry.v1.GameTelemetryService/TelemetryStream',
        requestStream: false,
        responseStream: true,
        requestSerialize: () => Buffer.alloc(0),
        requestDeserialize: () => ({}),
        responseSerialize: (value) => value,
        responseDeserialize: (value) => value,
      },
    },
    {
      TelemetryStream(call) {
        if (call.metadata.get('authorization')[0] !== 'Bearer correct') {
          call.emit('error', Object.assign(new Error('unauthenticated'), { code: status.UNAUTHENTICATED }))
          return
        }
        call.write(frameFixture())
        call.write(frameFixture())
        call.end()
      },
    },
  )
  const port = await new Promise((resolve, reject) => {
    server.bindAsync('127.0.0.1:0', ServerCredentials.createInsecure(), (error, boundPort) =>
      error ? reject(error) : resolve(boundPort),
    )
  })
  t.after(() => server.forceShutdown())

  const stream = openTelemetry(`127.0.0.1:${port}`, 'correct')
  const frames = []
  stream.call.on('data', (frame) => frames.push(frame))
  await once(stream.call, 'end')
  stream.close()
  assert.equal(frames.length, 2)
  assert.equal(frames[1].actor.state.playerName, 'Citizen')

  const denied = openTelemetry(`127.0.0.1:${port}`, 'incorrect')
  const [error] = await new Promise((resolve) => denied.call.once('error', (...args) => resolve(args)))
  denied.close()
  assert.equal(error.code, status.UNAUTHENTICATED)
})

test('lists and triggers SDK actions using bearer metadata and the requested hold duration', async (t) => {
  const server = new Server()
  const requests = []
  const unary = (path) => ({
    path: `/sc.game.telemetry.v1.GameTelemetryService/${path}`,
    requestStream: false,
    responseStream: false,
    requestSerialize: (value) => value,
    requestDeserialize: (value) => value,
    responseSerialize: (value) => value,
    responseDeserialize: (value) => value,
  })
  server.addService(
    {
      ListTriggerableActions: unary('ListTriggerableActions'),
      TriggerGameAction: unary('TriggerGameAction'),
    },
    {
      ListTriggerableActions(call, callback) {
        assert.equal(call.metadata.get('authorization')[0], 'Bearer correct')
        const writer = protobuf.Writer.create()
        writer.uint32(10).fork().uint32(10).string('v_test').uint32(18).string('flight').uint32(24).bool(true).ldelim()
        callback(null, Buffer.from(writer.finish()))
      },
      TriggerGameAction(call, callback) {
        assert.equal(call.metadata.get('authorization')[0], 'Bearer correct')
        const reader = protobuf.Reader.create(call.request)
        const request = {}
        while (reader.pos < reader.len) {
          const tag = reader.uint32()
          if (tag === 10) request.name = reader.string()
          else if (tag === 16) request.holdMs = reader.uint32()
          else reader.skipType(tag & 7)
        }
        requests.push(request)
        callback(null, Buffer.from(protobuf.Writer.create().uint32(8).int32(4).uint32(18).string('slow down').finish()))
      },
    },
  )
  const port = await new Promise((resolve, reject) => {
    server.bindAsync('127.0.0.1:0', ServerCredentials.createInsecure(), (error, boundPort) =>
      error ? reject(error) : resolve(boundPort),
    )
  })
  t.after(() => server.forceShutdown())

  const target = `127.0.0.1:${port}`
  assert.deepEqual(await listActions(target, 'correct'), {
    actions: [{ actionName: 'v_test', category: 'flight', holdable: true }],
  })
  assert.deepEqual(await triggerAction(target, 'correct', 'v_test', 2500), { status: 4, message: 'slow down' })
  await triggerAction(target, 'correct', 'v_test', 0)
  assert.deepEqual(requests, [{ name: 'v_test', holdMs: 2500 }, { name: 'v_test' }])
})
