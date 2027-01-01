import { grpcError, readLocalCredentials } from '../../utils/local-request'
import { listActions, triggerAction } from '../../utils/telemetry.mjs'
import { serverMessage } from '../../utils/messages'

export default defineEventHandler(async (event) => {
  const { address, password, actionName, holdMs } = await readLocalCredentials(event)
  if (
    typeof actionName !== 'string' ||
    !actionName ||
    actionName.length > 256 ||
    typeof holdMs !== 'number' ||
    !Number.isInteger(holdMs) ||
    holdMs < 0 ||
    holdMs > 10000
  ) {
    throw createError({ statusCode: 400, statusMessage: serverMessage(event, 'Action ou durée invalide.') })
  }

  let actions: { actionName: string; holdable: boolean }[]
  try {
    const result = await listActions(address, password)
    actions = result.actions
  } catch (error) {
    grpcError(event, error)
  }
  const action = actions.find((item) => item.actionName === actionName)
  if (!action || (holdMs > 0 && !action.holdable)) {
    throw createError({
      statusCode: 400,
      statusMessage: serverMessage(event, 'Action non disponible ou maintien non autorisé.'),
    })
  }
  try {
    return await triggerAction(address, password, actionName, holdMs)
  } catch (error) {
    grpcError(event, error)
  }
})
