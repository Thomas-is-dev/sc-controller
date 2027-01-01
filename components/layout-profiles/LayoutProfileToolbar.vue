<script setup lang="ts">
import { t } from '../../i18n'
import LayoutProfileManager from './LayoutProfileManager.vue'

defineProps<{
  profiles: { id: string; name: string }[]
  activeProfileId: string
  activeProfileName: string
  wakeLockSupported: boolean
  keepScreenAwake: boolean
  wakeLockMessage: string
  profileMessage: string
}>()

const emit = defineEmits<{
  select: [id: string]
  import: [event: Event]
  export: []
  delete: []
  reset: []
  create: [name: string]
  rename: [name: string]
  edit: []
  'update:keepScreenAwake': [enabled: boolean]
}>()
</script>

<template>
  <section class="toolbar card" :aria-label="t('Profils et préférences')">
    <LayoutProfileManager
      :profiles="profiles"
      :active-profile-id="activeProfileId"
      :active-profile-name="activeProfileName"
      @select="emit('select', $event)"
      @create="emit('create', $event)"
      @rename="emit('rename', $event)"
      @edit="emit('edit')"
      @import="emit('import', $event)"
      @export="emit('export')"
      @delete="emit('delete')"
      @reset="emit('reset')"
    />
    <label v-if="wakeLockSupported" class="checkbox">
      <input
        :checked="keepScreenAwake"
        type="checkbox"
        @change="emit('update:keepScreenAwake', ($event.target as HTMLInputElement).checked)"
      />
      {{ t('Garder l’écran actif') }}
    </label>
    <span v-if="wakeLockMessage" class="toolbar-message">{{ wakeLockMessage }}</span>
    <span v-if="profileMessage" class="toolbar-message" role="status">{{ profileMessage }}</span>
  </section>
</template>
