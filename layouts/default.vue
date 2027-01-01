<script setup lang="ts">
import { useHead, useRouter } from '#imports'
import { computed, ref } from 'vue'
import ConnectionPanel from '../components/connection/ConnectionPanel.vue'
import AboutDialog from '../components/layout/AboutDialog.vue'
import AppSidebar from '../components/layout/AppSidebar.vue'
import LanguageSelect from '../components/layout/LanguageSelect.vue'
import { provideAppState } from '../composables/useAppState'
import { config } from '../config/app'
import { tabs } from '../config/tabs'
import { t } from '../i18n'

const app = provideAppState()
const { connection } = app
const route = useRouter().currentRoute

const activeTab = computed(() => tabs.find((tab) => tab.id === route.value.params.tab) ?? tabs[0]!)
const showConnectionScreen = computed(() => connection.status === 'disconnected' || connection.status === 'connecting')
const aboutOpen = ref(false)

useHead(() => ({
  title: showConnectionScreen.value ? t('Connexion') : t(activeTab.value.title ?? activeTab.value.label),
}))
</script>

<template>
  <div class="app" :class="{ 'connection-screen': showConnectionScreen }">
    <main>
      <template v-if="showConnectionScreen && app.languageReady">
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

        <!-- Test button for connection screen -->
        <NuxtLink to="/test" class="secondary connection-test-button">
          {{ t('Test') }}
        </NuxtLink>
      </template>
      <p v-if="connection.storageMessage" class="message warning" role="alert">{{ connection.storageMessage }}</p>
      <p v-if="connection.errorMessage" class="message error" role="alert">{{ connection.errorMessage }}</p>

      <div v-if="!showConnectionScreen" class="workspace" :class="activeTab.workspaceClass">
        <AppSidebar :active-tab="activeTab" @about="aboutOpen = true" />
        <div class="workspace-content">
          <slot />
        </div>
      </div>
    </main>

    <AboutDialog v-if="aboutOpen" @close="aboutOpen = false" />
  </div>
</template>
