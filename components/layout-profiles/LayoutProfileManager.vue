<script setup lang="ts">
import { ref, watch } from 'vue'
import { t } from '../../i18n'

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
  <div class="profile-manager" :aria-label="t('Profils de disposition')">
    <h3>{{ t('Profils de disposition') }}</h3>
    <div class="profile-manager-row">
      <label class="profile-name-field">
        {{ t('Profil actif') }}
        <select
          :value="activeProfileId"
          class="profile-select"
          :aria-label="t('Profil actif')"
          @change="emit('select', ($event.target as HTMLSelectElement).value)"
        >
          <option value="default">{{ t('Par défaut') }}</option>
          <option v-for="profile in profiles" :key="profile.id" :value="profile.id">{{ profile.name }}</option>
        </select>
      </label>
      <button v-if="activeProfileId !== 'default'" type="button" class="secondary" @click="emit('edit')">
        {{ t('Modifier la disposition') }}
      </button>
      <button
        v-if="activeProfileId !== 'default'"
        type="button"
        class="secondary profile-delete"
        @click="emit('delete')"
      >
        {{ t('Supprimer le profil') }}
      </button>
    </div>
    <div class="profile-manager-row">
      <label class="profile-name-field">
        {{ t('Nouveau profil') }}
        <input v-model="newProfileName" type="text" maxlength="72" :placeholder="t('Ex. Combat')" />
      </label>
      <button
        type="button"
        class="secondary"
        :disabled="!newProfileName.trim()"
        @click="(emit('create', newProfileName), (newProfileName = ''))"
      >
        {{ t('Créer un profil') }}
      </button>
    </div>
    <div v-if="activeProfileId !== 'default'" class="profile-manager-row">
      <label class="profile-name-field">
        {{ t('Renommer le profil') }}
        <input v-model="editedName" type="text" maxlength="72" />
      </label>
      <button
        type="button"
        class="secondary"
        :disabled="!editedName.trim() || editedName === activeProfileName"
        @click="emit('rename', editedName)"
      >
        {{ t('Renommer') }}
      </button>
    </div>
    <div class="options-actions">
      <button type="button" class="secondary" @click="emit('export')">{{ t('Exporter') }}</button>
      <label class="secondary file-button">
        {{ t('Importer') }}
        <input type="file" accept="application/json,.json" multiple @change="emit('import', $event)" />
      </label>
    </div>
    <div class="profile-reset">
      <p>
        {{
          t(
            'Réinitialise les dispositions, les actions, les couleurs et l’ordre de tous les profils. Les noms des profils enregistrés sont conservés.',
          )
        }}
      </p>
      <button type="button" class="danger-button" @click="emit('reset')">
        {{ t('Réinitialiser tous les profils') }}
      </button>
    </div>
  </div>
</template>
