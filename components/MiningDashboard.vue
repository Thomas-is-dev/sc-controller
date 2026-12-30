<script setup lang="ts">
import { computed, useAsyncData } from '#imports'

interface MineableElement {
  name: string
  rarity: string
  density: number
  instability: number
  resistance: number
  fpsScanSignature?: number
  scanSignature?: number
  groundScanSignature?: number
}

interface MiningData {
  mineableElements?: Record<string, MineableElement>
}

const { data: miningData, error } = await useAsyncData('mining-data', () => $fetch<MiningData>('/api/mining'))

const elements = computed(() =>
  Object.entries(miningData.value?.mineableElements ?? {})
    .map(([id, element]) => ({ id, ...element }))
    .filter((e) => e.scanSignature || e.groundScanSignature || e.fpsScanSignature)
    .sort((a, b) => a.name.localeCompare(b.name)),
)
</script>

<template>
  <div>
    <h1>Mining Dashboard</h1>

    <p v-if="error">Erreur : {{ error.message }}</p>
    <p v-else-if="!elements.length">Aucun élément trouvé.</p>

    <table v-else>
      <thead>
        <tr>
          <th>Nom</th>
          <!-- <th>Rareté</th>
          <th>Densité</th> -->
          <th>Signature</th>
          <th>Sol</th>
          <th>FPS</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="element in elements" :key="element.id">
          <td>{{ element.name }}</td>
          <!-- <td>{{ element.rarity ?? '—' }}</td>
          <td>{{ element.density || '—' }}</td> -->
          <td>{{ element.scanSignature ?? '—' }}</td>
          <td>{{ element.groundScanSignature ?? '—' }}</td>
          <td>{{ element.fpsScanSignature ?? '—' }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
