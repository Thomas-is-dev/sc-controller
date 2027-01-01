import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { t } from '../i18n'

const GESTURES = ['click', 'touchend', 'keydown'] as const

/** Plays a nearly invisible video to keep the screen on when the Wake Lock API is unavailable (plain HTTP). */
function createVideoFallback(src: string, onError: () => void) {
  const video = document.createElement('video')
  video.src = src
  video.preload = 'auto'
  video.setAttribute('playsinline', '')
  video.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;opacity:0.01;pointer-events:none'
  video.addEventListener('timeupdate', () => {
    if (video.currentTime > 5) video.currentTime = Math.random()
  })
  video.addEventListener('error', onError)

  return {
    async enable() {
      if (!video.isConnected) document.body.appendChild(video)
      video.muted = false
      try {
        await video.play()
      } catch (error) {
        if (!(error instanceof Error) || error.name !== 'NotAllowedError') throw error
        video.muted = true
        await video.play()
      }
    },
    disable() {
      video.pause()
      video.remove()
    },
  }
}

export function useWakeLock() {
  const videoSrc = `${useRuntimeConfig().app.baseURL}keep-awake.mp4`
  const enabled = ref(true)
  const supported = ref(false)
  const active = ref(false)
  const unavailableReason = ref('')
  let sentinel: WakeLockSentinel | null = null
  let fallback: ReturnType<typeof createVideoFallback> | null = null
  let useNative = false
  let pending = false
  let disposed = false

  async function release() {
    fallback?.disable()
    const current = sentinel
    sentinel = null
    active.value = false
    if (current && !current.released) await current.release().catch(() => undefined)
  }

  async function requestNative() {
    if (sentinel && !sentinel.released) return
    const lock = await navigator.wakeLock.request('screen')
    if (!enabled.value || disposed) {
      await lock.release()
      return
    }
    sentinel = lock
    lock.addEventListener(
      'release',
      () => {
        if (sentinel !== lock) return
        sentinel = null
        active.value = false
        window.setTimeout(() => void request(), 250)
      },
      { once: true },
    )
  }

  async function request() {
    if (pending || !enabled.value || disposed || document.visibilityState !== 'visible') return
    pending = true
    try {
      if (useNative) await requestNative()
      else await fallback?.enable()
      if (!enabled.value || disposed) await release()
      else {
        active.value = useNative ? sentinel !== null : true
        unavailableReason.value = ''
      }
    } catch (error) {
      active.value = false
      if (!enabled.value || disposed) return
      const name = error instanceof Error ? error.name : 'Erreur'
      unavailableReason.value =
        name === 'NotAllowedError' && !useNative
          ? t('Touchez l’écran pour activer le maintien de l’écran.')
          : t('Maintien de l’écran impossible ({name}).', { name })
    } finally {
      pending = false
    }
  }

  const onChange = () => void request()

  watch(enabled, (value) => {
    if (value) void request()
    else {
      unavailableReason.value = ''
      void release()
    }
  })

  onMounted(() => {
    useNative = window.isSecureContext && 'wakeLock' in navigator
    if (!useNative) {
      fallback = createVideoFallback(videoSrc, () => {
        active.value = false
        unavailableReason.value = t('Vidéo introuvable ou illisible : {src}', { src: videoSrc })
      })
    }
    supported.value = true
    document.addEventListener('visibilitychange', onChange)
    GESTURES.forEach((name) => document.addEventListener(name, onChange, true))
    void request()
  })

  onBeforeUnmount(() => {
    disposed = true
    document.removeEventListener('visibilitychange', onChange)
    GESTURES.forEach((name) => document.removeEventListener(name, onChange, true))
    void release()
  })

  return { enabled, supported, active, unavailableReason }
}
