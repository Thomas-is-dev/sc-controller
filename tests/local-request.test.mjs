import test from 'node:test'
import assert from 'node:assert/strict'
import { status } from '@grpc/grpc-js'
import { load, stubGlobals } from './helpers.mjs'

const { readLocalCredentials, grpcError } = load('server/utils/local-request')

// Minimal stand-ins for the h3 helpers that Nuxt auto-imports
function stubH3(t) {
  stubGlobals(t, {
    getHeader: (event, name) => event.headers[name],
    readBody: async (event) => event.body,
    createError: (details) => Object.assign(new Error(details.statusMessage), details),
  })
}

const request = (headers = {}, body = { address: '127.0.0.1:2942', password: 'secret' }) => ({
  headers: { origin: 'http://localhost:3000', host: 'localhost:3000', 'content-type': 'application/json', ...headers },
  body,
})

test('only same-origin JSON requests with valid credentials are accepted', async (t) => {
  stubH3(t)
  assert.equal((await readLocalCredentials(request())).address, '127.0.0.1:2942')
  const rejected = [
    [request({ origin: 'http://evil.example' }), 403],
    [request({ origin: undefined }), 403],
    [request({ 'content-type': 'text/plain' }), 415],
    [request({}, { address: 'evil.example:2942', password: 'secret' }), 400],
    [request({}, null), 400],
  ]
  for (const [event, statusCode] of rejected) {
    await assert.rejects(readLocalCredentials(event), { statusCode })
  }
})

test('gRPC errors are mapped to HTTP statuses', (t) => {
  stubH3(t)
  t.mock.method(console, 'error', () => {})
  const cases = [
    [status.UNAUTHENTICATED, 401],
    [status.RESOURCE_EXHAUSTED, 429],
    [status.UNAVAILABLE, 503],
    [status.DEADLINE_EXCEEDED, 503],
    [status.INTERNAL, 502],
  ]
  for (const [code, statusCode] of cases) {
    assert.throws(() => grpcError(request(), { code }), { statusCode })
  }
})

test('validation and gRPC errors use each request language independently', async (t) => {
  stubH3(t)
  const fr = request({}, { address: 'bad', password: 'secret' })
  const en = request({ 'x-app-language': 'en' }, { address: 'bad', password: 'secret' })
  await assert.rejects(readLocalCredentials(en), {
    statusMessage: 'Use localhost:port, 127.0.0.1:port or 192.168.x.x:port.',
  })
  await assert.rejects(readLocalCredentials(fr), {
    statusMessage: 'Utilisez localhost:port, 127.0.0.1:port ou 192.168.x.x:port.',
  })
  assert.throws(() => grpcError(en, { code: status.UNAVAILABLE }), {
    statusMessage: 'Service unavailable. Check the game and telemetry.',
  })
  assert.throws(() => grpcError(fr, { code: status.UNAVAILABLE }), {
    statusMessage: 'Service indisponible. Vérifiez le jeu et la télémétrie.',
  })
})
