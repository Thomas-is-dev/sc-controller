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
  const selectedActions = ref<string[]>([])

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
        (!profiles.debugMode ||
          matchesActionSearch(action.actionName, categoryOf(action), search.value) ||
          matchesActionSearch(action.actionName, originalActionCategory(action), search.value)),
    )
  })

  const profileActions = computed(() => {
    const profile = actionProfiles.find((item) => item.id === profiles.selected)
    return filtered.value.filter(
      (action) =>
        !layout.actionProfileRemovals[profiles.selected]?.includes(action.actionName) &&
        (profile?.matches(action.actionName) ||
          layout.actionProfileAdditions[profiles.selected]?.includes(action.actionName)),
    )
  })

  watch(
    [() => profiles.selected, () => profiles.debugMode, () => layout.customizing],
    () => {
      selectedActions.value = []
    },
    { flush: 'sync' },
  )
  watch(
    profileActions,
    (actions) => {
      const available = new Set(actions.map((action) => action.actionName))
      selectedActions.value = selectedActions.value.filter((name) => available.has(name))
    },
    { flush: 'sync' },
  )

  function selectActions(names: string[], additive = false) {
    if (!layout.customizing || profiles.debugMode) return
    const available = new Set(profileActions.value.map((action) => action.actionName))
    selectedActions.value = [...new Set([...(additive ? selectedActions.value : []), ...names])].filter((name) =>
      available.has(name),
    )
  }

  function toggleActionSelection(name: string) {
    if (!layout.customizing || profiles.debugMode) return
    selectActions(
      selectedActions.value.includes(name)
        ? selectedActions.value.filter((item) => item !== name)
        : [...selectedActions.value, name],
    )
  }

  function previewProfileActions(actionName: string, targetName?: string, position?: 'before' | 'after') {
    const source = gameActions.list.find((action) => action.actionName === actionName)
    if (!source) return profileActions.value
    const target = gameActions.list.find((action) => action.actionName === targetName)
    const order = target
      ? moveAction(layout.actionOrder, source, target, layout.actionCategories, position).order
      : layout.actionOrder
    const actions = new Map([...profileActions.value, source].map((action) => [action.actionName, action]))
    const ordered = order.flatMap((id) => {
      const action = actions.get(id)
      if (!action) return []
      actions.delete(id)
      return [action]
    })
    return [...ordered, ...gameActions.list.filter((action) => actions.has(action.actionName))]
  }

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
  function move(actionName: string, targetName: string, position?: 'before' | 'after') {
    const source = gameActions.list.find((action) => action.actionName === actionName)
    const target = gameActions.list.find((action) => action.actionName === targetName)
    if (!source || !target) return
    const result = moveAction(layout.actionOrder, source, target, layout.actionCategories, position)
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

  function addToProfile(actionName: string, targetName?: string, position?: 'before' | 'after') {
    const action = gameActions.list.find((item) => item.actionName === actionName)
    if (!action) return
    const profile = actionProfiles.find((item) => item.id === profiles.selected)
    if (!profile) return
    const removed = layout.actionProfileRemovals[profile.id]
    if (removed?.includes(actionName)) {
      layout.actionProfileRemovals = {
        ...layout.actionProfileRemovals,
        [profile.id]: removed.filter((name) => name !== actionName),
      }
    }
    if (!profile.matches(actionName)) {
      const current = layout.actionProfileAdditions[profile.id] ?? []
      layout.actionProfileAdditions = {
        ...layout.actionProfileAdditions,
        [profile.id]: [...new Set([...current, actionName])],
      }
    }
    setVisible(actionName, true)
    if (targetName && targetName !== actionName) move(actionName, targetName, position)
  }

  function removeFromProfile(actionName: string) {
    const profile = actionProfiles.find((item) => item.id === profiles.selected)
    if (!profile || profiles.debugMode) return
    const added = layout.actionProfileAdditions[profile.id] ?? []
    if (!profile.matches(actionName) && !added.includes(actionName)) return
    if (added.includes(actionName)) {
      layout.actionProfileAdditions = {
        ...layout.actionProfileAdditions,
        [profile.id]: added.filter((name) => name !== actionName),
      }
    }
    if (profile.matches(actionName)) {
      const removed = layout.actionProfileRemovals[profile.id] ?? []
      layout.actionProfileRemovals = {
        ...layout.actionProfileRemovals,
        [profile.id]: [...new Set([...removed, actionName])],
      }
    }
  }

  function removeSelectedActions() {
    for (const name of [...selectedActions.value]) removeFromProfile(name)
  }

  function removeDroppedActions(actionName: string) {
    if (selectedActions.value.includes(actionName)) removeSelectedActions()
    else removeFromProfile(actionName)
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
    selectedActions,
    selectActions,
    toggleActionSelection,
    previewProfileActions,
    groups,
    categoryOf,
    move,
    moveBy,
    moveToCategory,
    snapshot,
    setVisible,
    addToProfile,
    removeFromProfile,
    removeSelectedActions,
    removeDroppedActions,
    restoreCategory,
    toggleCategory,
  })
}
