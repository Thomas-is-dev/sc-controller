<script setup lang="ts">
import { useHead } from '#imports'
import { config } from './config/app'
import { language, t } from './i18n'

useHead(() => ({
  htmlAttrs: { lang: language.value },
  title: t('Connexion'),
  titleTemplate: (title) => (title ? `${title} - ${config.title}` : config.title),
  meta: [{ name: 'description', content: t('Connexion locale à la télémétrie Star Citizen.') }],
}))
</script>

<template>
  <NuxtLayout>
    <NuxtPage />
  </NuxtLayout>
</template>
