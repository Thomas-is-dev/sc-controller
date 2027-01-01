<script setup lang="ts">
import { computed } from 'vue'
import { useAppState } from '../../composables/useAppState'
import { tabs, type TabDefinition } from '../../config/tabs'
import { t } from '../../i18n'
import LanguageSelect from './LanguageSelect.vue'
import SidebarBrand from './SidebarBrand.vue'

defineProps<{ activeTab: TabDefinition }>()
defineEmits<{ about: [] }>()

const app = useAppState()
const { connection, layout } = app

const mainTabs = tabs.filter((tab) => !tab.secondary)
const secondaryTabs = tabs.filter((tab) => tab.secondary)

const statusLabel = computed(
  () =>
    ({
      connected: t('En direct'),
      disconnected: t('Déconnecté'),
      connecting: t('Connexion…'),
      stale: t('Aucune donnée récente'),
    })[connection.status],
)
</script>

<template>
  <nav class="sidebar" :aria-label="t('Navigation principale')">
    <div class="sidebar-top">
      <SidebarBrand />
      <span class="sidebar-status" :class="connection.status">
        <span class="status-dot" />
        <span class="sidebar-status-label">{{ statusLabel }}</span>
      </span>
      <LanguageSelect />
    </div>

    <span class="sidebar-caption">MENU</span>
    <button
      v-for="item in mainTabs"
      :key="item.id"
      type="button"
      :class="{ selected: activeTab.id === item.id }"
      :aria-current="activeTab.id === item.id ? 'page' : undefined"
      @click="app.tab = item.id"
    >
      <span class="nav-icon" aria-hidden="true">{{ item.icon }}</span>
      <span class="sidebar-label">{{ t(item.label) }}</span>
    </button>

    <div class="sidebar-divider" aria-hidden="true" />

    <button
      v-for="item in secondaryTabs"
      :key="item.id"
      type="button"
      :class="{ selected: activeTab.id === item.id }"
      :aria-current="activeTab.id === item.id ? 'page' : undefined"
      @click="app.tab = item.id"
    >
      <span class="nav-icon" aria-hidden="true">{{ item.icon }}</span>
      <span class="sidebar-label">{{ t(item.label) }}</span>
    </button>
    <button
      v-if="!activeTab.secondary"
      type="button"
      class="sidebar-customize"
      :aria-label="layout.customizing ? t('Terminer') : t('Personnaliser')"
      :aria-pressed="layout.customizing"
      @click="layout.customizing = !layout.customizing"
    >
      {{ layout.customizing ? t('Terminé') : t('Éditer') }}
    </button>
    <div class="sidebar-bottom">
      <button type="button" class="sidebar-bottom-button" @click="$emit('about')">
        <span aria-hidden="true">ⓘ</span>
        <span>{{ t('À propos') }}</span>
      </button>
      <button type="button" class="sidebar-bottom-button logout-button" @click="connection.disconnect()">
        <span aria-hidden="true">↪</span>
        <span>{{ t('Déconnexion') }}</span>
      </button>
    </div>
  </nav>
</template>
