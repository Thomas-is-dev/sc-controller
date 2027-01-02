<script setup lang="ts">
import { computed } from 'vue'
import { useAppState } from '../../composables/useAppState'
import { language, t } from '../../i18n'
import type { TriggerableAction } from '../../types/actions'
import { actionLabel } from '../../utils/action-labels.mjs'
import { originalActionCategory } from '../../utils/action-layout.mjs'

const props = defineProps<{ action: TriggerableAction }>()
const { connection, layout, gameActions, actionProfiles, board, cardDrag } = useAppState()

const name = computed(() => props.action.actionName)
const label = computed(() => actionLabel(name.value, language.value))
// Debug mode also shows the technical identifiers
const fullLabel = computed(() => (actionProfiles.debugMode ? `${label.value} (${name.value})` : label.value))
const hidden = computed(() => layout.hiddenActions.includes(name.value))

function trigger() {
  gameActions.run(props.action)
}

function press(event: PointerEvent) {
  if (!event.shiftKey) cardDrag.press(event, name.value, label.value)
}

function select(event: MouseEvent) {
  if (!event.shiftKey || !layout.customizing || actionProfiles.debugMode) return
  if ((event.target as Element).closest('button, input, label')) return
  event.preventDefault()
  board.toggleActionSelection(name.value)
}
</script>

<template>
  <article
    class="card action-card"
    :class="{
      editing: layout.customizing,
      hiddenItem: hidden,
      'action-selected': board.selectedActions.includes(name),
      dragging: cardDrag.dragged === name,
      'drop-target': cardDrag.target === name,
    }"
    :data-action="name"
    @pointerdown="press"
    @click="select"
    @dragstart.prevent
  >
    <div v-if="layout.customizing" class="edit-controls">
      <span class="drag-handle" aria-hidden="true">⋮⋮</span>
      <label class="checkbox">
        <input
          type="checkbox"
          :checked="!hidden"
          @change="board.setVisible(name, ($event.target as HTMLInputElement).checked)"
        />
        {{ t('Afficher') }}
      </label>
      <span class="spacer" />
      <label v-if="!actionProfiles.debugMode" class="action-select">
        <input
          type="checkbox"
          :checked="board.selectedActions.includes(name)"
          :aria-label="t('Sélectionner {name}', { name: fullLabel })"
          @change="board.toggleActionSelection(name)"
        />
      </label>
      <button
        type="button"
        class="text-button action-keyboard-control"
        :aria-label="t('Déplacer {name} avant', { name: fullLabel })"
        @click="board.moveBy(name, -1)"
      >
        ↑
      </button>
      <button
        type="button"
        class="text-button action-keyboard-control"
        :aria-label="t('Déplacer {name} après', { name: fullLabel })"
        @click="board.moveBy(name, 1)"
      >
        ↓
      </button>
      <button
        v-if="!actionProfiles.debugMode"
        type="button"
        class="text-button action-keyboard-control"
        :aria-label="t('Retirer {name} du profil', { name: fullLabel })"
        @click="board.removeFromProfile(name)"
      >
        ×
      </button>
    </div>

    <template v-if="layout.customizing">
      <h4>{{ label }}</h4>
      <template v-if="actionProfiles.debugMode">
        <p class="action-id">
          <span class="sr-only">{{ t('Identifiant gRPC :') }}</span>
          <code>{{ name }}</code>
        </p>
        <button
          v-if="board.categoryOf(action) !== originalActionCategory(action)"
          type="button"
          class="text-button restore-category"
          @click="board.restoreCategory(action)"
        >
          {{ t('Rétablir la catégorie {category}', { category: t(originalActionCategory(action)) }) }}
        </button>
      </template>
    </template>
    <template v-else>
      <button
        type="button"
        class="action-trigger-button"
        :disabled="gameActions.busy[name] || connection.status !== 'connected'"
        :aria-label="t('Déclencher {name}', { name: fullLabel })"
        @click="trigger"
      >
        <span>{{ gameActions.busy[name] ? t('Envoi…') : label }}</span>
        <code v-if="actionProfiles.debugMode">{{ name }}</code>
      </button>
      <label v-if="action.holdable" class="action-hold-control">
        {{ t('Maintien (ms)') }}
        <input
          :value="gameActions.holdDurations[name] || 0"
          type="number"
          min="0"
          max="10000"
          step="100"
          @input="gameActions.holdDurations[name] = Number(($event.target as HTMLInputElement).value)"
        />
      </label>
    </template>
    <p v-if="gameActions.messages[name]" class="action-result" role="status">{{ gameActions.messages[name] }}</p>
  </article>
</template>
