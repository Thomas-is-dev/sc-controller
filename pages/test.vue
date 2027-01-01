<script setup lang="ts">
import { definePageMeta, useHead } from '#imports'
import { onMounted } from 'vue'
import TestTab from '../components/tabs/TestTab.vue'
import { restoreLanguage, t } from '../i18n'

definePageMeta({ layout: false })

useHead(() => ({ title: t('Test') }))

onMounted(restoreLanguage)
</script>

<template>
  <main class="offline-test">
    <NuxtLink class="secondary" to="/">
      {{ t('Retour à l’application') }}
    </NuxtLink>
    <TestTab />
  </main>
</template>
