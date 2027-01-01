<script setup lang="ts">
import { useHead } from '#imports'
import { language, t } from './i18n'

useHead(() => ({
  htmlAttrs: { lang: language.value },
  title: t('Star Citizen Controller — Connexion télémétrie'),
  meta: [{ name: 'description', content: t('Connexion locale à la télémétrie Star Citizen.') }],
}))
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
