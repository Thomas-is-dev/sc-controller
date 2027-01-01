<script setup lang="ts">
import { useHead } from '#imports'
import { computed, ref } from 'vue'
import ConnectionPanel from './components/connection/ConnectionPanel.vue'
import AboutDialog from './components/layout/AboutDialog.vue'
import AppSidebar from './components/layout/AppSidebar.vue'
import LanguageSelect from './components/layout/LanguageSelect.vue'
import { provideAppState } from './composables/useAppState'
import { config } from './config/app'
import { tabs } from './config/tabs'
import { language, t } from './i18n'

const app = provideAppState()
const { connection } = app

useHead(() => ({
  htmlAttrs: { lang: language.value },
  title: t('Star Citizen Controller — Connexion télémétrie'),
  meta: [{ name: 'description', content: t('Connexion locale à la télémétrie Star Citizen.') }],
}))

const activeTab = computed(() => tabs.find((tab) => tab.id === app.tab) ?? tabs[0]!)
const showConnectionScreen = computed(() => connection.status === 'disconnected' || connection.status === 'connecting')
const aboutOpen = ref(false)
</script>

<template>
  <div class="app-stage">
    <div class="preview-canvas">
      <div class="app" :class="{ 'connection-screen': showConnectionScreen }">
        <main>
          <template v-if="showConnectionScreen">
            <h1 class="connection-project-title">{{ config.title }}</h1>
            <LanguageSelect />
            <ConnectionPanel
              :connecting="connection.status === 'connecting'"
              :address="connection.address"
              :password="connection.password"
              :remember="connection.remember"
              :show-password="connection.showPassword"
              @connect="connection.connect()"
              @forget="connection.forgetPassword()"
              @update-address="connection.address = $event"
              @update-password="connection.password = $event"
              @update-remember="connection.updateRemember($event)"
              @toggle-password="connection.showPassword = !connection.showPassword"
            />
          </template>

          <p v-if="connection.storageMessage" class="message warning" role="alert">{{ connection.storageMessage }}</p>
          <p v-if="connection.errorMessage" class="message error" role="alert">{{ connection.errorMessage }}</p>

          <div v-if="!showConnectionScreen" class="workspace" :class="activeTab.workspaceClass">
            <AppSidebar :active-tab="activeTab" @about="aboutOpen = true" />
            <div class="workspace-content">
              <component :is="activeTab.component" />
            </div>
          </div>
        </main>

        <AboutDialog v-if="aboutOpen" @close="aboutOpen = false" />
      </div>
    </div>
  </div>
</template>
