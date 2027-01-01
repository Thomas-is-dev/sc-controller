<script setup lang="ts">
import { useAppState } from '../../composables/useAppState'
import type { ActionProfileId } from '../../config/action-profiles'
import { t } from '../../i18n'

const { actionProfiles } = useAppState()

let dragged: ActionProfileId | null = null
let touchTimer: ReturnType<typeof setTimeout> | undefined

function endDrag() {
  clearTimeout(touchTimer)
  dragged = null
}

function dropOn(target: ActionProfileId) {
  if (dragged) actionProfiles.reorder(dragged, target)
  dragged = null
}

function click(id: ActionProfileId) {
  if (dragged) dropOn(id)
  else actionProfiles.select(id)
}

function profileAt(event: TouchEvent) {
  const touch = event.touches[0]
  return touch
    ? document.elementFromPoint(touch.clientX, touch.clientY)?.closest<HTMLElement>('[data-action-profile]')
    : null
}

function beginTouchDrag(id: ActionProfileId, event: TouchEvent) {
  clearTimeout(touchTimer)
  touchTimer = setTimeout(() => {
    dragged = id
    profileAt(event)?.classList.add('touch-dragging')
  }, 350)
}

function moveTouchDrag(event: TouchEvent) {
  if (!dragged) return
  const target = profileAt(event)?.dataset.actionProfile
  if (target) dropOn(target as ActionProfileId)
}
</script>

<template>
  <nav class="action-profile-rail" :aria-label="t('Profils d’actions')">
    <span class="sidebar-caption">{{ t('PROFILS') }}</span>
    <button
      v-for="profile in actionProfiles.ordered"
      :key="profile.id"
      type="button"
      class="action-profile-button"
      :class="{ selected: !actionProfiles.debugMode && actionProfiles.selected === profile.id }"
      :style="{ '--profile-color': actionProfiles.colors[profile.id] }"
      :aria-pressed="!actionProfiles.debugMode && actionProfiles.selected === profile.id"
      draggable="true"
      :data-action-profile="profile.id"
      @dragstart="dragged = profile.id"
      @dragend="dragged = null"
      @dragover.prevent
      @drop.prevent="dropOn(profile.id)"
      @click="click(profile.id)"
      @touchstart.passive="beginTouchDrag(profile.id, $event)"
      @touchmove.passive="moveTouchDrag"
      @touchend="endDrag"
      @touchcancel="endDrag"
    >
      <span class="action-profile-swatch" aria-hidden="true"></span>
      <span>{{ t(profile.label) }}</span>
    </button>

    <label class="debug-mode-toggle rail-debug-toggle">
      <input v-model="actionProfiles.debugMode" type="checkbox" />
      <span>{{ t('Mode debug') }}</span>
    </label>
  </nav>
</template>
