import { nextTick, onBeforeUnmount, reactive, ref } from 'vue'

type DragBoard<Id extends string> = {
  move: (source: Id, target: Id) => void
  snapshot: () => () => void
  moveToCategory?: (source: Id, category: string) => void
}

type DragOptions<Id extends string> = {
  itemAttribute: 'data-action' | 'data-action-profile'
  resolveId: (value: string) => Id | undefined
  ghostClass?: string
  dropZone?: {
    selector: string
    drop: (source: Id) => void
  }
  externalDrop?: {
    selector: string
    hover?: (source: Id, target: HTMLElement | null, x: number, y: number) => void
    drop: (source: Id, target: HTMLElement, x: number, y: number) => void
  }
}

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

/** Swallows the click that the browser fires after a drag, so that the action is not triggered. */
function suppressClick() {
  const stop = (event: Event) => {
    event.preventDefault()
    event.stopPropagation()
  }
  window.addEventListener('click', stop, true)
  setTimeout(() => window.removeEventListener('click', stop, true), 50)
}

/** Pointer-based drag and drop (mouse, pen and long press on touch screens). */
export function useCardDrag<Id extends string>(board: DragBoard<Id>, options: DragOptions<Id>) {
  const dragged = ref<Id | null>(null)
  /** Card or category that receives the action on release (another category, in debug mode). */
  const target = ref('')
  let session: AbortController | null = null
  let removeGhost: (() => void) | null = null
  let cancelActive: (() => void) | null = null
  const findCard = (id: Id) => document.querySelector<HTMLElement>(`[${options.itemAttribute}="${CSS.escape(id)}"]`)

  function press(event: PointerEvent, actionName: Id, label: string) {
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
      if (options.ghostClass) ghost.classList.add(options.ghostClass)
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
      if (options.externalDrop) {
        const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>(options.externalDrop.selector) ?? null
        target.value = hit ? 'external' : ''
        options.externalDrop.hover?.(actionName, hit, x, y)
        return
      }
      if (options.dropZone && document.elementFromPoint(x, y)?.closest(options.dropZone.selector)) {
        lastHit = ''
        target.value = 'drop-zone'
        return
      }
      const selector = `[${options.itemAttribute}]${board.moveToCategory ? ', [data-drop-category]' : ''}`
      const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>(selector)
      // Cards still sliding into place would make the order flicker
      if (hit?.classList.contains('sort-move')) return
      const rawId = hit?.getAttribute(options.itemAttribute)
      const id = rawId ? options.resolveId(rawId) : undefined
      const category = hit?.dataset.dropCategory
      const key = id ?? (category ? `category:${category}` : '')
      if (key === lastHit) return
      lastHit = key
      target.value = ''
      if (!key || key === actionName) return
      // Reorder live inside a grid; wait for the release to change category
      if (id && findCard(actionName)?.parentElement === hit!.parentElement) board.move(actionName, id)
      else target.value = key
    }

    function finish(drop: boolean) {
      clearTimeout(timer)
      cancelAnimationFrame(frame)
      controller.abort()
      session = null
      cancelActive = null
      if (!ghost) return

      if (!drop) restore()
      else if (options.externalDrop) {
        const hit = document.elementFromPoint(x, y)?.closest<HTMLElement>(options.externalDrop.selector)
        if (hit) options.externalDrop.drop(actionName, hit, x, y)
      } else if (target.value === 'drop-zone' && options.dropZone) options.dropZone.drop(actionName)
      else if (target.value.startsWith('category:')) board.moveToCategory?.(actionName, target.value.slice(9))
      else {
        const targetId = options.resolveId(target.value)
        if (targetId) board.move(actionName, targetId)
      }
      options.externalDrop?.hover?.(actionName, null, x, y)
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
        if (removeGhost !== done) return
        const slot = findCard(actionName)
        if (!slot) return done()
        // offsetLeft/Top ignore the ongoing slide animation, unlike getBoundingClientRect
        const parent = slot.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 }
        element.classList.add('settling')
        element.style.transform = `translate3d(${parent.left + slot.offsetLeft}px, ${parent.top + slot.offsetTop}px, 0)`
        setTimeout(() => removeGhost === done && done(), 200)
      })
    }

    cancelActive = () => finish(false)
    const listenerOptions = { signal: controller.signal }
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
      listenerOptions,
    )
    window.addEventListener(
      'pointerup',
      (up) => {
        if (up.pointerId !== event.pointerId) return
        if (ghost) suppressClick()
        finish(true)
      },
      listenerOptions,
    )
    window.addEventListener('pointercancel', () => finish(false), listenerOptions)
    window.addEventListener('blur', () => finish(false), listenerOptions)
    window.addEventListener(
      'keydown',
      (key) => {
        if (key.key !== 'Escape' || !ghost) return
        window.addEventListener('pointerup', suppressClick, { capture: true, once: true })
        finish(false)
      },
      listenerOptions,
    )
    window.addEventListener('touchmove', (move) => ghost && move.preventDefault(), {
      ...listenerOptions,
      passive: false,
    })
    window.addEventListener('contextmenu', (menu) => menu.preventDefault(), listenerOptions)
  }

  onBeforeUnmount(() => {
    cancelActive?.()
    removeGhost?.()
  })

  return reactive({ dragged, target, press })
}
