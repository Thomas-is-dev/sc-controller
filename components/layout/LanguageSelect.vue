<script setup lang="ts">
import { language, languages, setLanguage, t, type Language } from '../../i18n'
</script>

<template>
  <select
    :value="language"
    class="sidebar-language"
    :aria-label="t('Langue')"
    @change="setLanguage(($event.target as HTMLSelectElement).value as Language)"
  >
    <option v-for="code in languages" :key="code" :value="code">{{ code.toUpperCase() }}</option>
  </select>
</template>
