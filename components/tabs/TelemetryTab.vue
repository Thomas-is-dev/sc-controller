<script setup lang="ts">
import { useAppState } from '../../composables/useAppState'
import { t } from '../../i18n'
import TelemetryDashboard from '../telemetry/TelemetryDashboard.vue'

const { connection, layout } = useAppState()
</script>

<template>
  <p v-if="layout.customizing" class="hint">
    {{ t('Glissez les cartes ou leurs valeurs pour les réorganiser ou utilisez les flèches.') }}
  </p>
  <TelemetryDashboard
    v-model:filter="layout.telemetryFilter"
    v-model:widget-order="layout.widgetOrder"
    v-model:hidden-widgets="layout.hiddenWidgets"
    v-model:metric-order="layout.metricOrder"
    v-model:hidden-metrics="layout.hiddenMetrics"
    :frame="connection.frame"
    :event-history="connection.eventHistory"
    :customizing="layout.customizing"
  />
</template>
