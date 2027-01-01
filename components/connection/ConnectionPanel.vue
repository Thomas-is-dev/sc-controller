<script setup lang="ts">
import { t } from '../../i18n'

defineProps<{
  address: string
  password: string
  remember: boolean
  showPassword: boolean
  connecting: boolean
}>()

const emit = defineEmits<{
  connect: []
  forget: []
  updateAddress: [value: string]
  updatePassword: [value: string]
  updateRemember: [value: boolean]
  togglePassword: []
}>()

let touch: { id: number; x: number; y: number; moved: boolean } | null = null

// Keep the keyboard open and activate on touchend instead of relying on Safari's delayed click.
function startTouch(event: TouchEvent) {
  const point = event.touches.length === 1 ? event.changedTouches[0] : undefined
  touch = point ? { id: point.identifier, x: point.clientX, y: point.clientY, moved: false } : null
}

function moveTouch(event: TouchEvent) {
  if (!touch) return
  const point = Array.from(event.changedTouches).find((item) => item.identifier === touch?.id)
  if (point && Math.hypot(point.clientX - touch.x, point.clientY - touch.y) > 12) touch.moved = true
}

function endTouch(event: TouchEvent) {
  const start = touch
  touch = null
  if (!start || start.moved || event.touches.length) return
  const point = Array.from(event.changedTouches).find((item) => item.identifier === start.id)
  if (!point || Math.hypot(point.clientX - start.x, point.clientY - start.y) > 12) return
  const button = event.currentTarget as HTMLButtonElement
  const rect = button.getBoundingClientRect()
  if (
    point.clientX >= rect.left &&
    point.clientX <= rect.right &&
    point.clientY >= rect.top &&
    point.clientY <= rect.bottom
  )
    button.click()
}
</script>

<template>
  <section class="card connection-card" :aria-label="t('Connexion')">
    <div class="section-header">
      <div>
        <h2>{{ t('Connexion') }}</h2>
        <p>{{ t('Activez « Game Telemetry » dans les options du jeu, puis copiez votre phrase secrète.') }}</p>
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
        <span>{{ t('Adresse locale') }}</span>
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
      <div class="connection-field">
        <label for="connection-password">{{ t('Phrase secrète') }}</label>
        <span class="password-field">
          <input
            id="connection-password"
            :value="password ?? ''"
            :type="showPassword ? 'text' : 'password'"
            required
            maxlength="128"
            autocomplete="off"
            @input="emit('updatePassword', ($event.target as HTMLInputElement).value)"
          />
          <button
            type="button"
            class="text-button"
            @touchstart.prevent="startTouch"
            @touchmove="moveTouch"
            @touchend.prevent="endTouch"
            @touchcancel="touch = null"
            @click="emit('togglePassword')"
          >
            {{ showPassword ? t('Masquer') : t('Afficher') }}
          </button>
        </span>
      </div>
      <div class="connection-form-footer">
        <label class="checkbox">
          <input
            :checked="remember"
            type="checkbox"
            @change="emit('updateRemember', ($event.target as HTMLInputElement).checked)"
          />
          {{ t('Mémoriser sur cet appareil') }}
        </label>
        <button v-if="password" type="button" class="text-button" @click="emit('forget')">
          {{ t('Oublier la phrase secrète') }}
        </button>
        <span class="connection-spacer" />
        <button
          class="primary connection-submit"
          type="submit"
          :disabled="connecting"
          @touchstart.prevent="startTouch"
          @touchmove="moveTouch"
          @touchend.prevent="endTouch"
          @touchcancel="touch = null"
        >
          {{ connecting ? t('Connexion…') : t('Se connecter') }}
        </button>
      </div>
      <p class="connection-security-note">
        {{
          t(
            'Pour rétablir la connexion après F5, la phrase secrète est conservée dans cet onglet. Cochez « Mémoriser sur cet appareil » pour la retrouver lors des prochaines visites.',
          )
        }}
      </p>
    </form>
  </section>
</template>
