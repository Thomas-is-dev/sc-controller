import { onBeforeUnmount, onMounted, reactive, ref, type CSSProperties } from 'vue'

export function useActionSelection(
  selection: {
    selectedActions: string[]
    selectActions: (names: string[]) => void
    removeSelectedActions: () => void
  },
  enabled: () => boolean,
) {
  const box = ref<CSSProperties | null>(null)
  let session: AbortController | null = null
  let keyboardWindow: Window | null = null

  function start(event: PointerEvent) {
    if (session || event.button !== 0 || !event.isPrimary || event.pointerType === 'touch') return
    if (!(event.target instanceof Element) || event.target.closest('[data-action], button, input, label')) return
    event.preventDefault()

    const grid = event.currentTarget as HTMLElement
    const initial = [...selection.selectedActions]
    const startX = event.clientX
    const startY = event.clientY
    const additive = event.shiftKey
    const controller = new AbortController()
    session = controller
    let moved = false

    function finish(cancelled: boolean) {
      controller.abort()
      session = null
      box.value = null
      if (cancelled) selection.selectActions(initial)
      else if (!moved && !additive) selection.selectActions([])
    }

    const options = { signal: controller.signal }
    window.addEventListener(
      'pointermove',
      (move) => {
        if (move.pointerId !== event.pointerId) return
        if (!moved && Math.hypot(move.clientX - startX, move.clientY - startY) < 6) return
        moved = true
        const left = Math.min(startX, move.clientX)
        const top = Math.min(startY, move.clientY)
        const right = Math.max(startX, move.clientX)
        const bottom = Math.max(startY, move.clientY)
        box.value = { left: `${left}px`, top: `${top}px`, width: `${right - left}px`, height: `${bottom - top}px` }
        const names = Array.from(grid.querySelectorAll<HTMLElement>('[data-action]')).flatMap((card) => {
          const rect = card.getBoundingClientRect()
          return card.dataset.action && rect.left < right && rect.right > left && rect.top < bottom && rect.bottom > top
            ? [card.dataset.action]
            : []
        })
        selection.selectActions(additive ? [...initial, ...names] : names)
      },
      options,
    )
    window.addEventListener('pointerup', (up) => up.pointerId === event.pointerId && finish(false), options)
    window.addEventListener('pointercancel', () => finish(true), options)
    window.addEventListener('blur', () => finish(true), options)
    window.addEventListener('keydown', (key) => key.key === 'Escape' && finish(true), options)
  }

  function onKeydown(event: KeyboardEvent) {
    if (
      event.key !== 'Delete' ||
      event.defaultPrevented ||
      event.isComposing ||
      event.repeat ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      session ||
      !enabled() ||
      !selection.selectedActions.length
    )
      return
    if (
      event.target instanceof Element &&
      (event.target.closest(
        'textarea, select, [contenteditable]:not([contenteditable="false"]), [role="dialog"], dialog[open], input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"])',
      ) ||
        (event.target instanceof HTMLElement && event.target.isContentEditable))
    )
      return
    event.preventDefault()
    selection.removeSelectedActions()
  }

  onMounted(() => {
    keyboardWindow = window
    keyboardWindow.addEventListener('keydown', onKeydown)
  })
  onBeforeUnmount(() => {
    session?.abort()
    keyboardWindow?.removeEventListener('keydown', onKeydown)
    selection.selectActions([])
  })

  return reactive({ box, start })
}
