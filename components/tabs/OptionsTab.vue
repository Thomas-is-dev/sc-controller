<script setup lang="ts">
import { useRouter } from '#imports'
import { useAppState } from '../../composables/useAppState'
import { t } from '../../i18n'
import LayoutProfileToolbar from '../layout-profiles/LayoutProfileToolbar.vue'

const app = useAppState()
const { layout, actionProfiles, wakeLock } = app
const profiles = layout.profiles
const router = useRouter()

function editLayout() {
  void router.push('/telemetry')
  layout.customizing = true
}

function resetProfiles() {
  profiles.resetAll()
  actionProfiles.resetAll()
}
</script>

<template>
  <section class="options-view">
    <div class="options-heading">
      <span class="options-kicker">{{ t('PRÉFÉRENCES') }}</span>
      <h2>{{ t('Options') }}</h2>
      <p>{{ t('Gérez vos profils, leurs couleurs et le comportement de l’application.') }}</p>
    </div>
    <LayoutProfileToolbar
      :profiles="profiles.profiles"
      :active-profile-id="profiles.activeProfileId"
      :active-profile-name="profiles.activeName"
      :profile-message="profiles.message"
      @select="profiles.select"
      @create="profiles.createNew"
      @rename="profiles.renameActive"
      @edit="editLayout"
      @import="profiles.importFiles"
      @export="profiles.exportActive"
      @delete="profiles.deleteActive"
      @reset="resetProfiles"
    />
    <section class="action-color-settings" :aria-label="t('Profils d’actions')">
      <h3>{{ t('Couleurs des profils d’actions') }}</h3>
      <div class="options-actions">
        <button type="button" class="secondary" @click="actionProfiles.restoreOrder()">
          {{ t('Rétablir l’ordre des profils') }}
        </button>
        <button
          v-if="actionProfiles.hidden.length"
          type="button"
          class="secondary"
          @click="actionProfiles.restoreProfiles()"
        >
          {{ t('Rétablir les profils supprimés') }}
        </button>
      </div>
      <p v-if="actionProfiles.message" class="message error" role="alert">{{ actionProfiles.message }}</p>
      <div class="action-color-grid">
        <label v-for="profile in actionProfiles.ordered" :key="profile.id" class="action-color-row">
          <span class="action-profile-swatch" :style="{ '--profile-color': actionProfiles.colors[profile.id] }"></span>
          <span>{{ t(profile.label) }}</span>
          <input
            type="color"
            :value="actionProfiles.colors[profile.id]"
            :aria-label="t('Couleur du profil {name}', { name: t(profile.label) })"
            @change="actionProfiles.setColor(profile.id, ($event.target as HTMLInputElement).value)"
          />
        </label>
      </div>
    </section>
    <section class="options-preferences card" :aria-label="t('Préférences de l’application')">
      <h3>{{ t('Préférences de l’application') }}</h3>
      <label v-if="wakeLock.supported" class="checkbox">
        <input v-model="wakeLock.enabled" type="checkbox" />
        {{ t('Garder l’écran actif') }}
      </label>
      <span v-if="wakeLock.unavailableReason" class="toolbar-message">{{ wakeLock.unavailableReason }}</span>
    </section>
  </section>
</template>
