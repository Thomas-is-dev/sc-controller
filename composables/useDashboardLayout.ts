import { computed, reactive, ref } from 'vue'
import { telemetryWidgets } from '../config/telemetry-widgets'
import { useLayoutProfiles } from './useLayoutProfiles'

/** Customizable layout and saved layout profiles. */
export function useDashboardLayout() {
  const widgetIds = telemetryWidgets.map((widget) => widget.id)
  const layout = {
    widgetOrder: ref([...widgetIds]),
    hiddenWidgets: ref<string[]>([]),
    actionOrder: ref<string[]>([]),
    hiddenActions: ref<string[]>([]),
    actionCategories: ref<Record<string, string>>({}),
    actionProfileAdditions: ref<Record<string, string[]>>({}),
    actionProfileRemovals: ref<Record<string, string[]>>({}),
    collapsedCategories: ref<string[]>([]),
    metricOrder: ref<Record<string, string[]>>({}),
    hiddenMetrics: ref<Record<string, string[]>>({}),
  }

  const profiles = useLayoutProfiles(
    {
      library: 'profiles',
      active: 'active-profile',
      legacyLayout: 'legacy-layout',
    },
    widgetIds,
    layout,
  )
  const activeName = computed(
    () => profiles.profiles.value.find((profile) => profile.id === profiles.activeProfileId.value)?.name || '',
  )

  return reactive({
    ...layout,
    customizing: ref(false),
    telemetryFilter: ref<'all' | 'available' | 'unavailable'>('all'),
    profiles: reactive({ ...profiles, activeName }),
  })
}
