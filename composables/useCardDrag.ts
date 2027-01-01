import { nextTick, reactive, ref } from 'vue'
import type { useActionBoard } from './useActionBoard'

const longPressMs = 250
const thresholdPx = 6
const scrollEdgePx = 60

function createGhost(card: HTMLElement, label: string) {
  const { width, height } = card.getBoundingClientRect()
  const ghost = document.createElement('div')
  ghost.className = 'card-drag-ghost'
  ghost.setAttribute('aria-hidden', 'true')
  ghost.style.width = `${width}px`
  ghost.style.height = `${height}px`
  ghost.style.setProperty('--profile-color', getComputedStyle(card).getPropertyValue('--profile-color'))
  const body = ghost.appendChild(document.createElement('div'))
  body.appendChild(document.createElement('span')).textContent = '⠿'
  body.appendChild(document.createElement('strong')).textContent = label
  return ghost
}

function scrollParent(element: Element) {
  for (let parent = element.parentElement; parent; parent = parent.parentElement) {
    if (parent.scrollHeight > parent.clientHeight && /auto|scroll/.test(getComputedStyle(parent).overflowY))
      return parent
  }
  return document.scrollingElement
}

const findCard = (actionName: string) =>
  document.querySelector<HTMLElement>(`[data-action="${CSS.escape(actionName)}"]`)

/** Swallows the click that the browser fires after a drag, so that the action is not triggered. */
function suppressClick() {
  const stop = (event: Event) => {
    event.preventDefault()
    event.stopPropagation()
  }
  window.addEventListener('click', stop, true)
  setTimeout(() => window.removeEventListener('click', stop, true), 50)
}

/** Pointer-based drag and drop of the action cards (mouse, pen and long press on touch screens). */
export function useCardDrag(board: ReturnType<typeof useActionBoard>) {
  const dragged = ref<string | null>(null)
  /** Card or category that receives the action on release (another category, in debug mode). */
  const target = ref('')
  let session: AbortController | null = null
  let removeGhost: (() => void) | null = null

  function press(event: PointerEvent, actionName: string, label: string) {
    if (session || event.button !== 0 || !event.isPrimary) return
    if ((event.target as HTMLElement).closest('input, label, .text-button')) return
    removeGhost?.()

    const card = event.currentTarget as HTMLElement
    const start = { x: event.clientX, y: event.clientY }
    const touch = event.pointerType === 'touch'
    const controller = new AbortController()
    session = controller
    let { x, y } = start
    let offset = { x: 0, y: 0 }
    let ghost: HTMLElement | null = null
    let restore = () => {}
    let lastHit = ''
    let frame = 0
    const timer = touch ? setTimeout(lift, longPressMs) : undefined

    function position() {
      if (ghost) ghost.style.transform = `translate3d(${x - offset.x}px, ${y - offset.y}px, 0)`
    }

    function lift() {
      const rect = card.getBoundingClientRect()
      offset = { x: start.x - rect.left, y: start.y - rect.top }
      ghost = document.body.appendChild(createGhost(card, label))
      document.body.classList.add('is-card-dragging')
      dragged.value = actionName
      restore = board.snapshot()
      navigator.vibrate?.(20)
      position()

      const scroller = scrollParent(card)
      const autoScroll = () => {
        const speed = y < scrollEdgePx ? -12 : y > window.innerHeight - scrollEdgePx ? 12 : 0
        if (speed && scroller) {
          scroller.scrollBy(0, speed)
          hover()
        }
        frame = requestAnimationFrame(autoScroll)
      }
      autoScroll()
    }

    function hover() {
      const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-action], [data-drop-category]')
      // Cards still sliding into place would make the order flicker
      if (hit?.classList.contains('sort-move')) return
      const category = hit?.dataset.dropCategory
      const key = hit?.dataset.action ?? (category ? `category:${category}` : '')
      if (key === lastHit) return
      lastHit = key
      target.value = ''
      if (!key || key === actionName) return
      // Reorder live inside a grid; wait for the release to change category
      if (hit!.dataset.action && findCard(actionName)?.parentElement === hit!.parentElement) board.move(actionName, key)
      else target.value = key
    }

    function finish(drop: boolean) {
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      controller.abort()
      session = null
      if (!ghost) return

      if (!drop) restore()
      else if (target.value.startsWith('category:')) board.moveToCategory(actionName, target.value.slice(9))
      else if (target.value) board.move(actionName, target.value)
      target.value = ''
      document.body.classList.remove('is-card-dragging')

      const element = ghost
      const done = () => {
        element.remove()
        dragged.value = null
        removeGhost = null
      }
      removeGhost = done
      nextTick(() => {
        const slot = findCard(actionName)
        if (!slot) return done()
        // offsetLeft/Top ignore the ongoing slide animation, unlike getBoundingClientRect
        const parent = slot.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 }
        element.classList.add('settling')
        element.style.transform = `translate3d(${parent.left + slot.offsetLeft}px, ${parent.top + slot.offsetTop}px, 0)`
        setTimeout(() => removeGhost === done && done(), 200)
      })
    }

    const options = { signal: controller.signal }
    window.addEventListener(
      'pointermove',
      (move) => {
        if (move.pointerId !== event.pointerId) return
        x = move.clientX
        y = move.clientY
        if (!ghost) {
          if (Math.hypot(x - start.x, y - start.y) < thresholdPx) return
          // On touch screens, moving before the long press means scrolling
          if (touch) return finish(false)
          lift()
        }
        position()
        hover()
      },
      options,
    )
    window.addEventListener(
      'pointerup',
      (up) => {
        if (up.pointerId !== event.pointerId) return
        if (ghost) suppressClick()
        finish(true)
      },
      options,
    )
    window.addEventListener('pointercancel', () => finish(false), options)
    window.addEventListener('blur', () => finish(false), options)
    window.addEventListener(
      'keydown',
      (key) => {
        if (key.key !== 'Escape' || !ghost) return
        window.addEventListener('pointerup', suppressClick, { capture: true, once: true })
        finish(false)
      },
      options,
    )
    window.addEventListener('touchmove', (move) => ghost && move.preventDefault(), { ...options, passive: false })
    window.addEventListener('contextmenu', (menu) => menu.preventDefault(), options)
  }

  return reactive({ dragged, target, press })
}
