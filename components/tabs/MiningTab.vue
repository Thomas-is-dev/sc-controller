<script setup lang="ts">
import { computed, useAsyncData } from '#imports'
import { intlLocale, t } from '../../i18n'
import type { MiningData } from '../../types/mining'

const { data: miningData, error } = await useAsyncData('mining-data', () => $fetch<MiningData>('/api/mining'))

const carinite = { name: 'Carinite', id: '169ed316-3944-432f-88fa-0a39c5e6d2de' }
type SignatureField = 'scanSignature' | 'groundScanSignature' | 'fpsScanSignature'
const definitions: {
  title: string
  fields: SignatureField[]
  materials: { name: string; id?: string }[]
  split?: boolean
}[] = [
  {
    title: 'SHIP',
    split: true,
    fields: ['scanSignature'],
    materials: [
      'Agricium',
      'Aluminium',
      'Aslarite',
      'Beryl',
      'Bexalite',
      'Borase',
      'Copper',
      'Corundum',
      'Gold',
      'Hephaestanite',
      'Ice',
      'Iron',
      'Laranite',
      'Lindinium',
      'Ouratite',
      'Quantainium',
      'Quartz',
      'Riccite',
      'Savrilium',
      'Silicon',
      'Stileron',
      'Taranite',
      'Tin',
      'Titanium',
      'Torite',
      'Tungsten',
    ].map((name) => ({ name })),
  },
  {
    title: 'ROC / GEO',
    // Shared ROC/FPS gems use their FPS signature as the base signature.
    fields: ['fpsScanSignature', 'groundScanSignature'],
    materials: [
      { name: 'Aphorite' },
      { name: 'Beradom' },
      carinite,
      { name: 'Dolivine' },
      { name: 'Feynmaline' },
      { name: 'Glacosite' },
      { name: 'Hadanite' },
    ],
  },
  {
    title: 'FPS',
    fields: ['fpsScanSignature'],
    materials: [
      { name: 'Aphorite' },
      carinite,
      { name: 'Dolivine' },
      { name: 'Hadanite' },
      { name: 'Jaclium' },
      { name: 'Janalite' },
      { name: 'Sadaryx' },
      { name: 'Saldynium' },
    ],
  },
]

const tables = computed(() => {
  const elements = miningData.value?.mineableElements ?? {}
  const normalize = (name: string) =>
    name
      .trim()
      .replace(/\s*\((?:Ore|Raw)\)$/i, '')
      .toLocaleLowerCase(intlLocale())

  return definitions.map(({ title, fields, materials, split }) => {
    const rows = materials.map(({ name, id }) => {
      // Carinite has separate FPS and vehicle entries with the same name.
      const variant = id ? elements[id] : undefined
      const matches = id
        ? variant
          ? [variant]
          : []
        : Object.values(elements).filter((element) => normalize(element.name) === normalize(name))
      const signatures = matches
        .map((element) => fields.map((field) => element[field]).find((value) => value !== undefined))
        .filter((value) => value !== undefined)
      return {
        name,
        signature: [...new Set(signatures)].join(' / ') || '—',
      }
    })
    const midpoint = Math.ceil(rows.length / 2)
    return { title, columns: split ? [rows.slice(0, midpoint), rows.slice(midpoint)] : [rows] }
  })
})
</script>

<template>
  <div class="mining-page">
    <header class="mining-heading">
      <h1>{{ t('Tableau de minage') }}</h1>
      <p>{{ t('Version') }} : {{ miningData?.version ?? '—' }}</p>
    </header>

    <p v-if="error">{{ t('Erreur : {message}', { message: error.message }) }}</p>
    <div v-else class="mining-tables">
      <section v-for="table in tables" :key="table.title" :class="{ 'split-section': table.columns.length > 1 }">
        <h2>{{ t(table.title) }}</h2>
        <div class="table-columns">
          <div v-for="(column, index) in table.columns" :key="index" class="table-scroll">
            <table>
              <tbody>
                <tr v-for="row in column" :key="row.name">
                  <td>{{ row.name }}</td>
                  <td>{{ row.signature }}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.mining-page {
  font-size: clamp(1rem, min(2.4vh, 2.7vw), 2.5rem);
  font-size: clamp(1rem, min(2.4dvh, 2.7vw), 2.5rem);
}

.mining-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 16px;
  margin: 8px 0;
}

.mining-heading h1,
.mining-heading p {
  margin: 0;
}

.mining-tables {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 10.25em), 1fr));
  align-items: start;
  max-width: 55em;
  gap: 0.5em;
}

.mining-tables section {
  min-width: 0;
}

.mining-tables .split-section {
  grid-row: span 2;
  grid-column: span 2;
}

.mining-tables h2 {
  margin: 0 0 6px;
  font-size: 1.25em;
  text-align: center;
}

.table-columns {
  display: grid;
  gap: 0.5em;
}

.split-section .table-columns {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.table-scroll {
  overflow-x: auto;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: inherit;
  text-align: left;
}

th,
td {
  padding: 2px 0.25em;
  border-bottom: 1px solid #303844;
  line-height: 1.25;
  vertical-align: top;
}

th {
  color: #b6c0cd;
  background: #202832;
}

tbody tr:nth-child(odd) {
  background: #1c232d;
}

td:not(:first-child) {
  color: #bcd3f2;
  font-variant-numeric: tabular-nums;
}

@media (pointer: coarse) {
  tbody tr:nth-child(even) {
    background: #151c26;
  }

  tbody tr:nth-child(odd) {
    background: #303e50;
  }
}

@media (max-width: 440px) {
  .mining-tables,
  .split-section .table-columns {
    grid-template-columns: 1fr;
  }

  .mining-tables .split-section {
    grid-row: auto;
    grid-column: auto;
  }
}
</style>
