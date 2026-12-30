<script setup lang="ts">
import { actionLabel } from '../utils/action-labels.mjs'
import { actionCategory as getActionCategory, originalActionCategory } from '../utils/action-layout.mjs'

type TriggerableAction = { actionName: string; category: string; holdable: boolean }
type ActionGroup = { category: string; items: TriggerableAction[] }

const props = defineProps<{
  connection: 'disconnected' | 'connecting' | 'connected' | 'stale'
  actions: TriggerableAction[]
  groups: ActionGroup[]
  loaded: boolean
  loading: boolean
  error: string
  customizing: boolean
  hiddenActions: string[]
  actionCategories: Record<string, string>
  collapsedCategories: string[]
  actionBusy: Record<string, boolean>
  actionMessages: Record<string, string>
  holdDurations: Record<string, number>
  debugMode: boolean
}>()

const emit = defineEmits<{
  refresh: []
  search: [value: string]
  toggleCategory: [category: string]
  dropCategory: [event: DragEvent, category: string]
  startDrag: [event: DragEvent, actionName: string]
  endDrag: []
  dropAction: [event: DragEvent, actionName: string]
  setVisible: [actionName: string, visible: boolean]
  move: [actionName: string, offset: number]
  restoreCategory: [action: TriggerableAction]
  holdDuration: [actionName: string, value: number]
  run: [action: TriggerableAction]
  debugMode: [enabled: boolean]
}>()

const search = defineModel<string>('search', { required: true })
const categoryOf = (action: TriggerableAction) => getActionCategory(action, props.actionCategories)
</script>

<template>
  <section class="actions-panel">
    <div v-if="debugMode" class="dashboard-title">
      <div>
        <h2>Actions du jeu</h2>
        <p>Activez « Game Telemetry Actions » dans les options du jeu. Chaque action nécessite votre clic.</p>
      </div>
    </div>
    <p v-if="connection !== 'connected'" class="empty">Connectez-vous pour charger les actions disponibles.</p>
    <template v-else>
      <p v-if="error" class="message error" role="alert">{{ error }}</p>
      <p v-if="loading && !loaded" class="empty">Chargement des actions…</p>
      <template v-if="loaded">
        <template v-if="debugMode">
          <label class="search-label">
            Rechercher un nom, un identifiant ou une catégorie
            <span class="action-search-field">
              <input v-model="search" type="text" placeholder="Ex. visière, landing, flight…" autocomplete="off" />
              <button
                v-if="search"
                type="button"
                class="action-search-clear"
                aria-label="Effacer la recherche"
                @click="search = ''"
              >
                ×
              </button>
            </span>
          </label>
          <p class="hint">
            {{ groups.reduce((count, group) => count + group.items.length, 0) }} action(s) affichée(s) sur
            {{ actions.length }}.
          </p>
          <p v-if="!groups.length" class="empty action-empty">
            Aucune action affichée. Modifiez la recherche ou utilisez « Personnaliser » pour réafficher les actions
            masquées.
          </p>
        </template>
        <template v-if="debugMode">
          <section v-for="group in groups" :key="group.category" class="action-category">
            <div
              class="category-heading"
              @dragover.prevent
              @drop.prevent="emit('dropCategory', $event, group.category)"
            >
              <h3>
                <button
                  type="button"
                  class="category-toggle"
                  :aria-expanded="!collapsedCategories.includes(group.category)"
                  @click="emit('toggleCategory', group.category)"
                >
                  <span aria-hidden="true">{{ collapsedCategories.includes(group.category) ? '▸' : '▾' }}</span>
                  {{ group.category }}
                  <span class="category-count">{{ group.items.length }}</span>
                </button>
              </h3>
            </div>
            <div v-show="!collapsedCategories.includes(group.category)" class="actions-grid">
              <article
                v-for="action in group.items"
                :key="action.actionName"
                class="card action-card"
                :class="{ editing: customizing, hiddenItem: hiddenActions.includes(action.actionName) }"
                :draggable="customizing"
                @dragstart="emit('startDrag', $event, action.actionName)"
                @dragend="emit('endDrag')"
                @dragover.prevent
                @drop.prevent="emit('dropAction', $event, action.actionName)"
              >
                <div v-if="customizing" class="edit-controls">
                  <span class="drag-handle" aria-hidden="true">⋮⋮</span>
                  <label class="checkbox">
                    <input
                      type="checkbox"
                      :checked="!hiddenActions.includes(action.actionName)"
                      @change="emit('setVisible', action.actionName, ($event.target as HTMLInputElement).checked)"
                    />
                    Afficher
                  </label>
                  <span class="spacer" />
                  <button
                    type="button"
                    class="text-button"
                    :aria-label="`Déplacer ${actionLabel(action.actionName)} (${action.actionName}) avant`"
                    @click="emit('move', action.actionName, -1)"
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    class="text-button"
                    :aria-label="`Déplacer ${actionLabel(action.actionName)} (${action.actionName}) après`"
                    @click="emit('move', action.actionName, 1)"
                  >
                    ↓
                  </button>
                </div>
                <button
                  v-if="!customizing"
                  type="button"
                  class="action-trigger-button"
                  :disabled="actionBusy[action.actionName] || connection !== 'connected'"
                  :aria-label="`Déclencher ${actionLabel(action.actionName)} (${action.actionName})`"
                  @click="(emit('holdDuration', action.actionName, 0), emit('run', action))"
                >
                  <span lang="fr">{{ actionBusy[action.actionName] ? 'Envoi…' : actionLabel(action.actionName) }}</span>
                  <code v-if="debugMode">{{ action.actionName }}</code>
                </button>
                <template v-else>
                  <h4>{{ actionLabel(action.actionName) }}</h4>
                  <p class="action-id">
                    <span class="sr-only">Identifiant gRPC :</span>
                    <code>{{ action.actionName }}</code>
                  </p>
                </template>
                <button
                  v-if="customizing && categoryOf(action) !== originalActionCategory(action)"
                  type="button"
                  class="text-button restore-category"
                  @click="emit('restoreCategory', action)"
                >
                  Rétablir la catégorie {{ originalActionCategory(action) }}
                </button>
                <label v-if="!customizing && action.holdable" class="action-hold-control">
                  Maintien (ms)
                  <input
                    :value="holdDurations[action.actionName] || 0"
                    type="number"
                    min="0"
                    max="10000"
                    step="100"
                    @input="emit('holdDuration', action.actionName, Number(($event.target as HTMLInputElement).value))"
                  />
                </label>
                <p v-if="actionMessages[action.actionName]" class="action-result" role="status">
                  {{ actionMessages[action.actionName] }}
                </p>
              </article>
            </div>
          </section>
        </template>
        <div v-if="!debugMode" class="actions-grid profile-actions-grid">
          <article
            v-for="action in actions"
            :key="action.actionName"
            class="card action-card"
            :class="{ editing: customizing, hiddenItem: hiddenActions.includes(action.actionName) }"
            :draggable="customizing"
            @dragstart="emit('startDrag', $event, action.actionName)"
            @dragend="emit('endDrag')"
            @dragover.prevent
            @drop.prevent="emit('dropAction', $event, action.actionName)"
          >
            <div v-if="customizing" class="edit-controls">
              <span class="drag-handle" aria-hidden="true">⋮⋮</span>
              <label class="checkbox">
                <input
                  type="checkbox"
                  :checked="!hiddenActions.includes(action.actionName)"
                  @change="emit('setVisible', action.actionName, ($event.target as HTMLInputElement).checked)"
                />
                Afficher
              </label>
              <span class="spacer" />
              <button type="button" class="text-button" @click="emit('move', action.actionName, -1)">↑</button>
              <button type="button" class="text-button" @click="emit('move', action.actionName, 1)">↓</button>
            </div>
            <button
              v-if="!customizing"
              type="button"
              class="action-trigger-button"
              :disabled="actionBusy[action.actionName] || connection !== 'connected'"
              :aria-label="`Déclencher ${actionLabel(action.actionName)}`"
              @click="(emit('holdDuration', action.actionName, 0), emit('run', action))"
            >
              <span lang="fr">{{ actionBusy[action.actionName] ? 'Envoi…' : actionLabel(action.actionName) }}</span>
            </button>
            <template v-else>
              <h4>{{ actionLabel(action.actionName) }}</h4>
            </template>
            <label v-if="!customizing && action.holdable" class="action-hold-control">
              Maintien (ms)
              <input
                :value="holdDurations[action.actionName] || 0"
                type="number"
                min="0"
                max="10000"
                step="100"
                @input="emit('holdDuration', action.actionName, Number(($event.target as HTMLInputElement).value))"
              />
            </label>
            <p v-if="actionMessages[action.actionName]" class="action-result" role="status">
              {{ actionMessages[action.actionName] }}
            </p>
          </article>
        </div>
      </template>
    </template>
  </section>
</template>
