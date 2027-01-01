<script setup lang="ts">
import { onBeforeUnmount, onMounted } from 'vue'
import { config } from '../../config/app'
import { t } from '../../i18n'

const emit = defineEmits<{ close: [] }>()

// Listen on window: focus stays outside the dialog when it opens
const onKeydown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') emit('close')
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <div class="about-backdrop" @click.self="$emit('close')">
    <section class="about-dialog card" role="dialog" aria-modal="true" aria-labelledby="about-title">
      <button type="button" class="about-close" :aria-label="t('Fermer')" @click="$emit('close')">×</button>
      <span class="options-kicker">{{ config.title }}</span>
      <h2 id="about-title">{{ t('À propos') }}</h2>
      <p>{{ config.title }} · {{ t('Projet communautaire non officiel') }}</p>
      <p>{{ t('Les données restent sur cet appareil et le jeu local.') }}</p>
      <button type="button" class="secondary" @click="$emit('close')">{{ t('Fermer') }}</button>
    </section>
  </div>
</template>
