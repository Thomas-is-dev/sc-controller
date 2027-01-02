/**
 * @typedef {{ actionName: string, category: string }} Action
 * @typedef {Record<string, string>} CategoryOverrides
 */

/** @param {Action} action */
export function originalActionCategory(action) {
  return action.category.trim() || 'Autre'
}

/**
 * @param {Action} action
 * @param {CategoryOverrides} overrides
 * @returns {string}
 */
export function actionCategory(action, overrides) {
  return Object.prototype.hasOwnProperty.call(overrides, action.actionName)
    ? overrides[action.actionName]
    : originalActionCategory(action)
}

/**
 * @param {string[]} order
 * @param {Action} source
 * @param {Action} target
 * @param {CategoryOverrides} overrides
 * @param {'before' | 'after'} [position]
 */
export function moveAction(order, source, target, overrides, position) {
  const from = order.indexOf(source.actionName)
  const to = order.indexOf(target.actionName)
  if (from < 0 || to < 0 || from === to) return { order, overrides }

  const updated = [...order]
  updated.splice(from, 1)
  const insertion = position ? updated.indexOf(target.actionName) + (position === 'after' ? 1 : 0) : to
  updated.splice(insertion, 0, source.actionName)

  const category = actionCategory(target, overrides)
  const categories = { ...overrides }
  if (category === originalActionCategory(source)) delete categories[source.actionName]
  else
    Object.defineProperty(categories, source.actionName, {
      value: category,
      enumerable: true,
      configurable: true,
      writable: true,
    })
  return { order: updated, overrides: categories }
}
