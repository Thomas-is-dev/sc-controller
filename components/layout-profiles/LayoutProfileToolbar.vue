<script setup lang="ts">
import { t } from '../../i18n'
import LayoutProfileManager from './LayoutProfileManager.vue'

defineProps<{
  profiles: { id: string; name: string }[]
  activeProfileId: string
  activeProfileName: string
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
    <span v-if="profileMessage" class="toolbar-message" role="status">{{ profileMessage }}</span>
  </section>
</template>
