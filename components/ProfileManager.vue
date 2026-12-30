<script setup lang="ts">
import { ref, watch } from 'vue'

const props = defineProps<{
  profiles: { id: string; name: string }[]
  activeProfileId: string
  activeProfileName: string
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
const newProfileName = ref('')
const editedName = ref(props.activeProfileName)
watch(
  () => props.activeProfileName,
  (name) => {
    editedName.value = name
  },
)
</script>

<template>
  <div class="profile-manager" aria-label="Profils de disposition">
    <label class="profile-name-field">
      Nouveau profil
      <input v-model="newProfileName" type="text" maxlength="72" placeholder="Ex. Combat" />
    </label>
    <button
      type="button"
      class="secondary"
      :disabled="!newProfileName.trim()"
      @click="(emit('create', newProfileName), (newProfileName = ''))"
    >
      Créer un profil
    </button>
    <label class="profile-name-field">
      Profil actif
      <select
        :value="activeProfileId"
        class="profile-select"
        aria-label="Profil actif"
        @change="emit('select', ($event.target as HTMLSelectElement).value)"
      >
        <option value="default">Par défaut</option>
        <option v-for="profile in profiles" :key="profile.id" :value="profile.id">{{ profile.name }}</option>
      </select>
    </label>
    <template v-if="activeProfileId !== 'default'">
      <label class="profile-name-field">
        Renommer le profil
        <input v-model="editedName" type="text" maxlength="72" />
      </label>
      <button
        type="button"
        class="secondary"
        :disabled="!editedName.trim() || editedName === activeProfileName"
        @click="emit('rename', editedName)"
      >
        Renommer
      </button>
      <button type="button" class="secondary" @click="emit('edit')">Modifier la disposition</button>
      <button type="button" class="text-button" @click="emit('delete')">Supprimer le profil</button>
    </template>
    <button type="button" class="secondary" @click="emit('reset')">Revenir au profil par défaut</button>
    <button type="button" class="secondary" @click="emit('export')">Exporter</button>
    <label class="secondary file-button">
      Importer
      <input type="file" accept="application/json,.json" multiple @change="emit('import', $event)" />
    </label>
  </div>
</template>
