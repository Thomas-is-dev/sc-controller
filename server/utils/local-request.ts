import { status } from '@grpc/grpc-js'
import type { H3Event } from 'h3'
import { validateConnection } from './telemetry.mjs'
import { serverMessage } from './messages'

/** Accepts only same-origin JSON requests with valid local credentials. */
export async function readLocalCredentials(
  event: H3Event,
): Promise<{ address: string; password: string; [key: string]: unknown }> {
  const origin = getHeader(event, 'origin')
  const host = getHeader(event, 'host')
  if (!origin || !host || origin !== `http://${host}`) {
    throw createError({ statusCode: 403, statusMessage: serverMessage(event, 'Requête locale requise.') })
  }
  if (!getHeader(event, 'content-type')?.toLowerCase().startsWith('application/json')) {
    throw createError({ statusCode: 415, statusMessage: serverMessage(event, 'Format JSON requis.') })
  }
  const body = await readBody(event)
  const validationError = validateConnection(body?.address, body?.password)
  if (validationError) {
    throw createError({ statusCode: 400, statusMessage: serverMessage(event, validationError) })
  }
  return body
}

export function grpcError(event: H3Event, error: unknown): never {
  const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined
  if (code === status.UNAUTHENTICATED) {
    throw createError({
      statusCode: 401,
      statusMessage: serverMessage(event, 'Phrase secrète incorrecte ou modifiée dans le jeu.'),
    })
  }
  if (code === status.RESOURCE_EXHAUSTED) {
    throw createError({
      statusCode: 429,
      statusMessage: serverMessage(event, 'Trop de tentatives. Patientez quelques instants.'),
    })
  }
  if (code === status.UNAVAILABLE || code === status.DEADLINE_EXCEEDED) {
    throw createError({
      statusCode: 503,
      statusMessage: serverMessage(event, 'Service indisponible. Vérifiez le jeu et la télémétrie.'),
    })
  }
  console.error('Erreur de l’appel gRPC, code :', code)
  throw createError({ statusCode: 502, statusMessage: serverMessage(event, 'Échec de l’appel gRPC.') })
}
