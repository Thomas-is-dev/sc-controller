<script setup lang="ts">
import { useRouter } from '#imports'
import { useAppState } from '../../composables/useAppState'
import { actionProfiles as profileDefinitions } from '../../config/action-profiles'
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
      :wake-lock-supported="wakeLock.supported"
      :keep-screen-awake="wakeLock.enabled"
      :wake-lock-message="wakeLock.unavailableReason || ''"
      :profile-message="profiles.message"
      @select="profiles.select"
      @create="profiles.createNew"
      @rename="profiles.renameActive"
      @edit="editLayout"
      @import="profiles.importFiles"
      @export="profiles.exportActive"
      @delete="profiles.deleteActive"
      @reset="profiles.resetToDefault"
      @update:keep-screen-awake="wakeLock.enabled = $event"
    />
    <div class="action-color-settings">
      <h3>{{ t('Couleurs des profils d’actions') }}</h3>
      <button type="button" class="secondary" @click="actionProfiles.restoreOrder()">
        {{ t('Rétablir l’ordre des profils') }}
      </button>
      <div v-for="profile in profileDefinitions" :key="profile.id" class="action-color-row">
        <span class="action-profile-swatch" :style="{ '--profile-color': actionProfiles.colors[profile.id] }"></span>
        <span>{{ t(profile.label) }}</span>
        <input
          type="color"
          :value="actionProfiles.colors[profile.id]"
          :aria-label="t('Couleur du profil {name}', { name: t(profile.label) })"
          @change="actionProfiles.setColor(profile.id, ($event.target as HTMLInputElement).value)"
        />
      </div>
    </div>
  </section>
</template>
