import { computed, reactive, ref, watch } from 'vue'
import { actionProfiles } from '../config/action-profiles'
import { intlLocale, t } from '../i18n'
import type { ActionGroup, TriggerableAction } from '../types/actions'
import { matchesActionSearch } from '../utils/action-labels.mjs'
import { actionCategory, moveAction, originalActionCategory } from '../utils/action-layout.mjs'
import type { useActionProfiles } from './useActionProfiles'
import type { useDashboardLayout } from './useDashboardLayout'
import type { useGameActions } from './useGameActions'

/** Filtering, grouping and reordering of the action cards. */
export function useActionBoard(
  layout: ReturnType<typeof useDashboardLayout>,
  gameActions: ReturnType<typeof useGameActions>,
  profiles: ReturnType<typeof useActionProfiles>,
) {
  const search = ref('')

  // The search field only exists in debug mode, so it must not keep filtering the profiles
  watch([() => profiles.selected, () => profiles.debugMode], () => (search.value = ''))

  const categoryOf = (action: TriggerableAction) => actionCategory(action, layout.actionCategories)

  const filtered = computed(() => {
    const byName = new Map(gameActions.list.map((action) => [action.actionName, action]))
    const known = new Set(layout.actionOrder)
    const ordered = [
      ...layout.actionOrder.map((id) => byName.get(id)).filter((action): action is TriggerableAction => !!action),
      ...gameActions.list.filter((action) => !known.has(action.actionName)),
    ]
    return ordered.filter(
      (action) =>
        (layout.customizing || !layout.hiddenActions.includes(action.actionName)) &&
        (matchesActionSearch(action.actionName, categoryOf(action), search.value) ||
          matchesActionSearch(action.actionName, originalActionCategory(action), search.value)),
    )
  })

  const profileActions = computed(() => {
    const profile = actionProfiles.find((item) => item.id === profiles.selected)
    return filtered.value.filter((action) => profile?.matches(action.actionName))
  })

  const groups = computed<ActionGroup[]>(() => {
    if (!profiles.debugMode) return []
    const byCategory = new Map<string, TriggerableAction[]>()
    for (const action of filtered.value) {
      const category = categoryOf(action)
      byCategory.set(category, [...(byCategory.get(category) ?? []), action])
    }
    return [...byCategory]
      .sort(([first], [second]) => t(first).localeCompare(t(second), intlLocale()))
      .map(([category, items]) => ({ category, items }))
  })

  /** Inside a profile only the order changes, since categories are not displayed. */
  function move(actionName: string, targetName: string) {
    const source = gameActions.list.find((action) => action.actionName === actionName)
    const target = gameActions.list.find((action) => action.actionName === targetName)
    if (!source || !target) return
    const result = moveAction(layout.actionOrder, source, target, layout.actionCategories)
    layout.actionOrder = result.order
    if (profiles.debugMode) layout.actionCategories = result.overrides
  }

  function moveBy(actionName: string, offset: number) {
    // Arrows stay within the category in debug mode, otherwise they follow the profile grid
    const siblings = profiles.debugMode
      ? (groups.value.find((group) => group.items.some((action) => action.actionName === actionName))?.items ?? [])
      : profileActions.value
    const order = siblings.map((action) => action.actionName)
    const target = order[order.indexOf(actionName) + offset]
    if (target) move(actionName, target)
  }

  function moveToCategory(actionName: string, category: string) {
    const last = groups.value.find((group) => group.category === category)?.items.at(-1)
    if (last) move(actionName, last.actionName)
  }

  /** Returns a function that puts the actions back where they are now (cancelled drag). */
  function snapshot() {
    const { actionOrder, actionCategories } = layout
    return () => {
      layout.actionOrder = actionOrder
      layout.actionCategories = actionCategories
    }
  }

  function setVisible(actionName: string, visible: boolean) {
    layout.hiddenActions = visible
      ? layout.hiddenActions.filter((item) => item !== actionName)
      : [...new Set([...layout.hiddenActions, actionName])]
  }

  function restoreCategory(action: TriggerableAction) {
    const updated = { ...layout.actionCategories }
    delete updated[action.actionName]
    layout.actionCategories = updated
  }

  function toggleCategory(category: string) {
    layout.collapsedCategories = layout.collapsedCategories.includes(category)
      ? layout.collapsedCategories.filter((item) => item !== category)
      : [...layout.collapsedCategories, category]
  }

  return reactive({
    search,
    profileActions,
    groups,
    categoryOf,
    move,
    moveBy,
    moveToCategory,
    snapshot,
    setVisible,
    restoreCategory,
    toggleCategory,
  })
}
