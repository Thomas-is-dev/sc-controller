<script setup lang="ts">
import { useAppState } from '../../composables/useAppState'
import { useCardDrag } from '../../composables/useCardDrag'
import { t } from '../../i18n'

const { actionProfiles } = useAppState()
const drag = useCardDrag(
  { move: actionProfiles.reorder, snapshot: actionProfiles.snapshot },
  {
    itemAttribute: 'data-action-profile',
    resolveId: (id) => actionProfiles.ordered.find((profile) => profile.id === id)?.id,
    ghostClass: 'profile-drag-ghost',
  },
)
</script>

<template>
  <nav class="action-profile-rail" :aria-label="t('Profils d’actions')">
    <span class="sidebar-caption">{{ t('PROFILS') }}</span>
    <TransitionGroup name="sort">
      <button
        v-for="profile in actionProfiles.ordered"
        :key="profile.id"
        type="button"
        class="action-profile-button"
        :class="{
          selected: !actionProfiles.debugMode && actionProfiles.selected === profile.id,
          dragging: drag.dragged === profile.id,
        }"
        :style="{ '--profile-color': actionProfiles.colors[profile.id] }"
        :aria-pressed="!actionProfiles.debugMode && actionProfiles.selected === profile.id"
        :data-action-profile="profile.id"
        @pointerdown="drag.press($event, profile.id, t(profile.label))"
        @dragstart.prevent
        @click="actionProfiles.select(profile.id)"
      >
        <span class="action-profile-swatch" aria-hidden="true"></span>
        <span>{{ t(profile.label) }}</span>
      </button>
    </TransitionGroup>

    <label class="debug-mode-toggle rail-debug-toggle">
      <input v-model="actionProfiles.debugMode" type="checkbox" />
      <span>{{ t('Mode debug') }}</span>
    </label>
  </nav>
</template>
