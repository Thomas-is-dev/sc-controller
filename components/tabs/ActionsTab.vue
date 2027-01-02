<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useAppState } from '../../composables/useAppState'
import { useActionSelection } from '../../composables/useActionSelection'
import { useCardDrag } from '../../composables/useCardDrag'
import { language, t } from '../../i18n'
import { actionLabel, matchesActionSearch } from '../../utils/action-labels.mjs'
import ActionCard from '../actions/ActionCard.vue'
import ActionProfileRail from '../actions/ActionProfileRail.vue'

const { connection, layout, gameActions, actionProfiles, board, cardDrag } = useAppState()
const marquee = useActionSelection(board, () => layout.customizing && !actionProfiles.debugMode)
const catalogSearch = ref('')
const catalogPreview = ref<{ actionName: string; targetName?: string; position?: 'before' | 'after' } | null>(null)
const catalogActions = computed(() =>
  gameActions.list
    .filter((action) => matchesActionSearch(action.actionName, action.category, catalogSearch.value))
    .sort((first, second) => first.actionName.localeCompare(second.actionName, 'en')),
)

function catalogTarget(panel: HTMLElement, x: number, y: number) {
  const pointed = document.elementFromPoint(x, y)
  if (pointed?.closest('[data-remove-action]')) return null
  const hit = pointed?.closest<HTMLElement>('[data-catalog-slot], [data-action], [data-drop-category]')
  const target = hit && panel.contains(hit) ? hit : null
  let targetName: string | undefined
  let position: 'before' | 'after' | undefined
  if (target?.hasAttribute('data-catalog-slot')) {
    targetName = target.dataset.catalogTarget || undefined
    const savedPosition = target.dataset.catalogPosition
    if (savedPosition === 'before' || savedPosition === 'after') position = savedPosition
  } else if (target?.dataset.action) {
    targetName = target.dataset.action
    const rect = target.getBoundingClientRect()
    position = x < rect.left + rect.width / 2 ? 'before' : 'after'
  }
  return {
    targetName,
    position,
    category: target?.dataset.dropCategory,
  }
}

const catalogDrag = useCardDrag(board, {
  itemAttribute: 'data-action',
  resolveId: (id) => gameActions.list.find((action) => action.actionName === id)?.actionName,
  externalDrop: {
    selector: '.actions-panel-content',
    hover(actionName, panel, x, y) {
      if (panel && document.elementFromPoint(x, y)?.closest('[data-action]')?.classList?.contains('sort-move')) return
      const target = panel && !actionProfiles.debugMode ? catalogTarget(panel, x, y) : null
      if (!target) catalogPreview.value = null
      else if (target.targetName || catalogPreview.value?.actionName !== actionName)
        catalogPreview.value = { actionName, targetName: target.targetName, position: target.position }
    },
    drop(actionName, panel, x, y) {
      const target = catalogTarget(panel, x, y)
      if (!target) return
      if (actionProfiles.debugMode) {
        const targetName = target.targetName
        if (targetName && targetName !== actionName) board.move(actionName, targetName)
        else if (target.category) board.moveToCategory(actionName, target.category)
        else if (!targetName) return
        board.setVisible(actionName, true)
      } else {
        const preview = catalogPreview.value
        board.addToProfile(
          actionName,
          preview?.actionName === actionName ? preview.targetName : target.targetName,
          preview?.actionName === actionName ? preview.position : target.position,
        )
      }
    },
  },
})
const displayedProfileActions = computed(() =>
  catalogPreview.value
    ? board.previewProfileActions(
        catalogPreview.value.actionName,
        catalogPreview.value.targetName,
        catalogPreview.value.position,
      )
    : board.profileActions,
)

// Tints the drag and drop effects with the color of the profile
const dragColor = computed(() =>
  actionProfiles.debugMode ? '#5b9dff' : actionProfiles.colors[actionProfiles.selected],
)

const shownCount = computed(() => board.groups.reduce((count, group) => count + group.items.length, 0))

watch(
  () => connection.status,
  (status) => {
    if (status === 'connected' && !gameActions.loaded && !gameActions.loading) gameActions.load()
  },
  { immediate: true },
)
</script>

<template>
  <section
    class="actions-panel"
    :class="{ 'actions-panel-editing': layout.customizing && connection.status === 'connected' && gameActions.loaded }"
    :style="{ '--profile-color': dragColor }"
  >
    <aside
      v-if="layout.customizing && connection.status === 'connected' && gameActions.loaded"
      class="action-catalog"
      :aria-label="t('Toutes les actions')"
    >
      <h2>{{ t('Toutes les actions') }}</h2>
      <label class="search-label">
        {{ t('Rechercher un nom, un identifiant ou une catégorie') }}
        <span class="action-search-field">
          <input
            v-model="catalogSearch"
            type="text"
            :placeholder="t('Ex. visière, landing, flight…')"
            autocomplete="off"
          />
          <button
            v-if="catalogSearch"
            type="button"
            class="action-search-clear"
            :aria-label="t('Effacer la recherche')"
            @click="catalogSearch = ''"
          >
            ×
          </button>
        </span>
      </label>
      <div class="action-catalog-scroll">
        <p v-if="!catalogActions.length" class="empty">{{ t('Aucune action trouvée.') }}</p>
        <ul v-else class="action-catalog-list">
          <li
            v-for="action in catalogActions"
            :key="action.actionName"
            :class="{ dragging: catalogDrag.dragged === action.actionName }"
            @pointerdown="catalogDrag.press($event, action.actionName, actionLabel(action.actionName, language))"
            @dragstart.prevent
          >
            <span class="action-catalog-handle" aria-hidden="true">⋮⋮</span>
            <span>{{ actionLabel(action.actionName, language) }}</span>
            <code>{{ action.actionName }}</code>
          </li>
        </ul>
      </div>
    </aside>
    <div class="actions-panel-content" :class="{ 'catalog-drop-target': catalogDrag.target === 'external' }">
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
              {{
                t('{shown} action(s) affichée(s) sur {total}.', { shown: shownCount, total: gameActions.list.length })
              }}
            </p>
            <p v-if="!board.groups.length" class="empty action-empty">
              {{
                t(
                  'Aucune action affichée. Modifiez la recherche ou utilisez « Éditer » pour réafficher les actions masquées.',
                )
              }}
            </p>
            <section
              v-for="group in board.groups"
              :key="group.category"
              class="action-category"
              :data-drop-category="group.category"
            >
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
                    <span aria-hidden="true">
                      {{ layout.collapsedCategories.includes(group.category) ? '▸' : '▾' }}
                    </span>
                    {{ t(group.category) }}
                    <span class="category-count">{{ group.items.length }}</span>
                  </button>
                </h3>
              </div>
              <!-- Remount on profile changes while keeping reorder animations within a profile. -->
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
          <TransitionGroup
            v-else
            :key="actionProfiles.selected"
            name="sort"
            tag="div"
            class="actions-grid profile-actions-grid"
            :class="{ 'profile-actions-grid-empty': !displayedProfileActions.length }"
            @pointerdown="layout.customizing && marquee.start($event)"
          >
            <p
              v-if="!displayedProfileActions.length"
              key="empty-profile"
              class="empty action-profile-empty"
              role="status"
            >
              {{ t('Aucune action affichée dans ce profil.') }}
              <span v-if="layout.customizing">{{ t('Glissez une action ici pour l’ajouter.') }}</span>
            </p>
            <template v-for="action in displayedProfileActions" :key="action.actionName">
              <div
                v-if="catalogPreview?.actionName === action.actionName"
                class="card action-card catalog-insertion-slot"
                data-catalog-slot
                :data-catalog-target="catalogPreview.targetName || ''"
                :data-catalog-position="catalogPreview.position || ''"
                aria-hidden="true"
              >
                {{ actionLabel(action.actionName, language) }}
              </div>
              <ActionCard v-else :action="action" />
            </template>
          </TransitionGroup>
          <div
            v-if="layout.customizing && !actionProfiles.debugMode"
            class="action-trash"
            :class="{ 'drop-target': cardDrag.target === 'drop-zone' }"
            data-remove-action
          >
            <span aria-hidden="true">🗑</span>
            <button
              v-if="board.selectedActions.length"
              type="button"
              class="action-trash-remove"
              @click="board.removeSelectedActions()"
            >
              {{ t('Supprimer {count} action(s) sélectionnée(s)', { count: board.selectedActions.length }) }}
            </button>
            <template v-else>{{ t('Glissez une action ici pour la retirer du profil') }}</template>
          </div>
        </template>
      </template>
    </div>
    <div v-if="marquee.box" class="action-selection-box" :style="marquee.box" aria-hidden="true" />
  </section>
  <ActionProfileRail />
</template>
