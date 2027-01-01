<script setup lang="ts">
import { computed } from 'vue'
import { t } from '../../i18n'

type Metric = { id: string; label: string; value: string }

const props = defineProps<{
  items?: Metric[]
  itemsCustom?: Metric[]
  order: string[]
  hidden: string[]
  customizing: boolean
  layout: 'details' | 'metrics'
}>()
const emit = defineEmits<{
  'update:order': [value: string[]]
  'update:hidden': [value: string[]]
}>()
let dragged: string | null = null

const isCustom = computed(() => props.itemsCustom !== undefined)

const all = computed(() => {
  const source = props.itemsCustom ?? props.items ?? []
  const known = new Map(source.map((item) => [item.id, item] as const))
  const ids = [
    ...props.order.filter((id) => known.has(id)),
    ...source.map((item) => item.id).filter((id) => !props.order.includes(id)),
  ]
  return ids.map((id) => known.get(id)!)
})
const ordered = computed(() => all.value.filter((item) => props.customizing || !props.hidden.includes(item.id)))

function move(id: string, target: string) {
  const ids = all.value.map((item) => item.id)
  const from = ids.indexOf(id)
  const to = ids.indexOf(target)
  if (from < 0 || to < 0 || from === to) return
  ids.splice(from, 1)
  ids.splice(to, 0, id)
  emit('update:order', ids)
}

function moveBy(id: string, offset: number) {
  const ids = ordered.value.map((item) => item.id)
  const target = ids[ids.indexOf(id) + offset]
  if (target) move(id, target)
}

function setVisible(id: string, visible: boolean) {
  emit('update:hidden', visible ? props.hidden.filter((item) => item !== id) : [...new Set([...props.hidden, id])])
}

function startDrag(event: DragEvent, id: string) {
  if (!props.customizing || !event.dataTransfer) return
  dragged = id
  event.dataTransfer.effectAllowed = 'move'
  event.dataTransfer.setData('text/plain', id)
}

function drop(id: string) {
  if (dragged) move(dragged, id)
  dragged = null
}
</script>

<template>
  <p v-if="!ordered.length" class="empty">{{ t('Toutes les valeurs sont masquées.') }}</p>
  <dl :class="layout">
    <div
      v-for="item in ordered"
      :key="item.id"
      :class="[
        isCustom ? 'metric-item2' : 'metric-item',
        { hiddenItem: hidden.includes(item.id), 'metric-editing': customizing },
      ]"
      :draggable="customizing"
      @dragstart.stop="startDrag($event, item.id)"
      @dragend.stop="dragged = null"
      @dragover.stop.prevent
      @drop.stop.prevent="drop(item.id)"
    >
      <div v-if="customizing" class="metric-controls">
        <span class="drag-handle" aria-hidden="true">⋮⋮</span>

        <input
          type="checkbox"
          :checked="!hidden.includes(item.id)"
          :aria-label="t('Afficher {name}', { name: item.label })"
          @change="setVisible(item.id, ($event.target as HTMLInputElement).checked)"
        />

        <span class="spacer" />

        <button
          type="button"
          class="text-button"
          :aria-label="t('Déplacer {name} avant', { name: item.label })"
          @click="moveBy(item.id, -1)"
        >
          ↑
        </button>

        <button
          type="button"
          class="text-button"
          :aria-label="t('Déplacer {name} après', { name: item.label })"
          @click="moveBy(item.id, 1)"
        >
          ↓
        </button>
      </div>

      <dt>{{ item.label }}</dt>
      <dd>{{ item.value }}</dd>
    </div>
  </dl>
</template>

<style scoped>
.metric-item2 {
  display: flex;
  flex-direction: column;
  margin-bottom: 1rem;
  padding: 8px;
  border: 1px solid #ccc;
  background-color: #045f09;
  color: #fff;
}
</style>
