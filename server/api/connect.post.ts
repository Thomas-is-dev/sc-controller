import { status } from '@grpc/grpc-js'
import { openTelemetry } from '../utils/telemetry.mjs'
import { readLocalCredentials } from '../utils/local-request'
import { mergeTelemetryFrames } from '../utils/frame-buffer.mjs'
import { serverMessage } from '../utils/messages'
import type { TelemetryFrame } from '../../types/telemetry'

export default defineEventHandler(async (event) => {
  const body = await readLocalCredentials(event)

  const response = event.node.res
  response.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    'X-Accel-Buffering': 'no',
  })
  response.flushHeaders()

  const stream = openTelemetry(body.address, body.password)
  let closed = false
  let received = false
  let latestFrame: TelemetryFrame | null = null
  let contractRevision: number | undefined
  let contractDetails: NonNullable<
    NonNullable<NonNullable<TelemetryFrame['actor']>['state']>['trackedContract']
  >['details']

  function send(type: string, data: unknown) {
    if (closed) return
    if (response.writableLength > 262144) {
      close()
      return
    }
    response.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`)
  }

  function sendError(messageKey: string, retryable: boolean) {
    send('error', { message: serverMessage(event, messageKey), messageKey, retryable })
  }

  function close() {
    if (closed) return
    closed = true
    clearTimeout(firstFrameTimer)
    clearInterval(frameTimer)
    stream.close()
    response.end()
  }

  const firstFrameTimer = setTimeout(() => {
    sendError('Aucune trame reçue. Vérifiez que le jeu et la télémétrie sont actifs.', true)
    close()
  }, 5000)
  const frameTimer = setInterval(() => {
    if (latestFrame) {
      send('frame', latestFrame)
      latestFrame = null
    }
  }, 250)

  response.on('close', close)
  stream.call.on('data', (frame: TelemetryFrame) => {
    const contract = frame.actor?.state?.trackedContract
    if (!contract) {
      contractRevision = undefined
      contractDetails = undefined
    } else {
      if (contract.revision !== contractRevision) {
        contractRevision = contract.revision
        contractDetails = undefined
      }
      if (contract.details) contractDetails = contract.details
      if (contractDetails) contract.details = contractDetails
    }
    if (!received) {
      received = true
      clearTimeout(firstFrameTimer)
      send('frame', frame)
    } else {
      latestFrame = mergeTelemetryFrames(latestFrame, frame)
    }
  })
  stream.call.on('error', (error: { code?: number }) => {
    if (closed) return
    let message = 'Le flux de télémétrie a rencontré une erreur.'
    if (error.code === status.UNAUTHENTICATED) {
      message = 'Phrase secrète incorrecte ou modifiée dans le jeu.'
    } else if (error.code === status.RESOURCE_EXHAUSTED) {
      message = 'Trop de tentatives. Patientez quelques instants.'
    } else if (error.code === status.UNAVAILABLE) {
      message = 'Service indisponible. Lancez le jeu et activez la télémétrie.'
    } else {
      console.error('Erreur du flux gRPC, code :', error.code)
    }
    sendError(message, error.code !== status.UNAUTHENTICATED)
    close()
  })
  stream.call.on('end', () => {
    if (!closed) {
      sendError('Le flux de télémétrie a été interrompu.', true)
      close()
    }
  })
  event._handled = true
})
