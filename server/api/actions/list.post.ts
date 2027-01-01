import { grpcError, readLocalCredentials } from '../../utils/local-request'
import { listActions } from '../../utils/telemetry.mjs'

export default defineEventHandler(async (event) => {
  const { address, password } = await readLocalCredentials(event)
  try {
    return await listActions(address, password)
  } catch (error) {
    grpcError(event, error)
  }
})
