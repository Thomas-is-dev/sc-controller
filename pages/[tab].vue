<script setup lang="ts">
import { definePageMeta, useRoute } from '#imports'
import { computed } from 'vue'
import { tabs } from '../config/tabs'

definePageMeta({
  validate: (route) => tabs.some((tab) => tab.id === route.params.tab),
})

const route = useRoute()
const activeTab = computed(() => tabs.find((tab) => tab.id === route.params.tab)!)
</script>

<template>
  <component :is="activeTab.component" />
</template>
