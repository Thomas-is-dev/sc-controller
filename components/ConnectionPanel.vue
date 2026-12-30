<script setup lang="ts">
defineProps<{
  address: string
  password: string
  remember: boolean
  showPassword: boolean
}>()

const emit = defineEmits<{
  connect: []
  forget: []
  updateAddress: [value: string]
  updatePassword: [value: string]
  updateRemember: [value: boolean]
  togglePassword: []
}>()
</script>

<template>
  <section class="card connection-card" aria-label="Connexion">
    <div class="section-header">
      <div>
        <h2>Connexion</h2>
        <p>Activez « Game Telemetry » dans les options du jeu, puis copiez votre phrase secrète.</p>
      </div>
      <a
        href="https://github.com/cig-oss/starcitizen-sdk/blob/main/docs/telemetry-service.md"
        target="_blank"
        rel="noopener noreferrer"
      >
        Documentation ↗
      </a>
    </div>
    <form class="connection-form" @submit.prevent="emit('connect')">
      <label>
        <span>Adresse locale</span>
        <input
          :value="address"
          type="text"
          required
          spellcheck="false"
          autocomplete="url"
          placeholder="127.0.0.1:2942"
          @input="emit('updateAddress', ($event.target as HTMLInputElement).value)"
        />
      </label>
      <label>
        <span>Phrase secrète</span>
        <span class="password-field">
          <input
            :value="password ?? ''"
            :type="showPassword ? 'text' : 'password'"
            required
            maxlength="128"
            autocomplete="off"
            @input="emit('updatePassword', ($event.target as HTMLInputElement).value)"
          />
          <button type="button" class="text-button" @click="emit('togglePassword')">
            {{ showPassword ? 'Masquer' : 'Afficher' }}
          </button>
        </span>
      </label>
      <div class="connection-form-footer">
        <label class="checkbox">
          <input
            :checked="remember"
            type="checkbox"
            @change="emit('updateRemember', ($event.target as HTMLInputElement).checked)"
          />
          Mémoriser sur cet appareil
        </label>
        <button v-if="password" type="button" class="text-button" @click="emit('forget')">
          Oublier la phrase secrète
        </button>
        <span class="connection-spacer" />
        <button class="primary connection-submit" type="submit">Se connecter</button>
      </div>
      <p class="connection-security-note">
        Pour rétablir la connexion après F5, la phrase secrète est conservée dans cet onglet. Cochez « Mémoriser sur cet
        appareil » pour la retrouver lors des prochaines visites.
      </p>
    </form>
  </section>
</template>
