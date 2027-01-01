<script setup lang="ts">
import { computed, watch } from 'vue'
import { useAppState } from '../../composables/useAppState'
import { t } from '../../i18n'
import ActionCard from '../actions/ActionCard.vue'
import ActionProfileRail from '../actions/ActionProfileRail.vue'

const { connection, layout, gameActions, actionProfiles, board, cardDrag } = useAppState()

// Tints the drag and drop effects with the color of the profile
const dragColor = computed(() =>
  actionProfiles.debugMode ? '#5b9dff' : actionProfiles.colors[actionProfiles.selected],
)

const shownCount = computed(() => board.groups.reduce((count, group) => count + group.items.length, 0))
const gridStyle = computed(() => {
  const count = board.profileActions.length
  const columns = Math.max(1, Math.ceil(Math.sqrt(count)))
  return { '--profile-columns': String(columns), '--profile-rows': String(Math.max(1, Math.ceil(count / columns))) }
})

watch(
  () => connection.status,
  (status) => {
    if (status === 'connected' && !gameActions.loaded && !gameActions.loading) gameActions.load()
  },
  { immediate: true },
)
</script>

<template>
  <section class="actions-panel" :style="{ '--profile-color': dragColor }">
    <div v-if="actionProfiles.debugMode" class="dashboard-title">
      <div>
        <h2>{{ t('Actions du jeu') }}</h2>
        <p>
          {{ t('Activez « Game Telemetry Actions » dans les options du jeu. Chaque action nécessite votre clic.') }}
        </p>
      </div>
    </div>
    <p v-if="connection.status !== 'connected'" class="empty">
      {{ t('Connectez-vous pour charger les actions disponibles.') }}
    </p>
    <template v-else>
      <p v-if="gameActions.error" class="message error" role="alert">{{ gameActions.error }}</p>
      <p v-if="gameActions.loading && !gameActions.loaded" class="empty">{{ t('Chargement des actions…') }}</p>
      <template v-if="gameActions.loaded">
        <template v-if="actionProfiles.debugMode">
          <label class="search-label">
            {{ t('Rechercher un nom, un identifiant ou une catégorie') }}
            <span class="action-search-field">
              <input
                v-model="board.search"
                type="text"
                :placeholder="t('Ex. visière, landing, flight…')"
                autocomplete="off"
              />
              <button
                v-if="board.search"
                type="button"
                class="action-search-clear"
                :aria-label="t('Effacer la recherche')"
                @click="board.search = ''"
              >
                ×
              </button>
            </span>
          </label>
          <p class="hint">
            {{ t('{shown} action(s) affichée(s) sur {total}.', { shown: shownCount, total: gameActions.list.length }) }}
          </p>
          <p v-if="!board.groups.length" class="empty action-empty">
            {{
              t(
                'Aucune action affichée. Modifiez la recherche ou utilisez « Éditer » pour réafficher les actions masquées.',
              )
            }}
          </p>
          <section v-for="group in board.groups" :key="group.category" class="action-category">
            <div
              class="category-heading"
              :class="{ 'drop-target': cardDrag.target === `category:${group.category}` }"
              :data-drop-category="group.category"
            >
              <h3>
                <button
                  type="button"
                  class="category-toggle"
                  :aria-expanded="!layout.collapsedCategories.includes(group.category)"
                  @click="board.toggleCategory(group.category)"
                >
                  <span aria-hidden="true">{{ layout.collapsedCategories.includes(group.category) ? '▸' : '▾' }}</span>
                  {{ t(group.category) }}
                  <span class="category-count">{{ group.items.length }}</span>
                </button>
              </h3>
            </div>
            <TransitionGroup
              v-show="!layout.collapsedCategories.includes(group.category)"
              name="sort"
              tag="div"
              class="actions-grid"
            >
              <ActionCard v-for="action in group.items" :key="action.actionName" :action="action" />
            </TransitionGroup>
          </section>
        </template>
        <TransitionGroup v-else name="sort" tag="div" class="actions-grid profile-actions-grid" :style="gridStyle">
          <ActionCard v-for="action in board.profileActions" :key="action.actionName" :action="action" />
        </TransitionGroup>
      </template>
    </template>
  </section>
  <ActionProfileRail />
</template>
