import { onBeforeUnmount, watch, type Ref, type WatchSource } from 'vue'

export function useCompactGrid(grid: Ref<HTMLElement | null>, items: WatchSource<unknown>) {
  let observer: ResizeObserver | undefined

  function sizeCards(element: HTMLElement, cards: HTMLElement[]) {
    const styles = getComputedStyle(element)
    const rowHeight = Number.parseFloat(styles.gridAutoRows)
    const gap = Number.parseFloat(styles.columnGap)

    for (const card of cards) {
      const span = `span ${Math.ceil((card.getBoundingClientRect().height + gap) / rowHeight)}`
      if (card.style.gridRowEnd !== span) card.style.gridRowEnd = span
    }
  }

  watch(
    [grid, items],
    ([element]) => {
      observer?.disconnect()
      if (!element || typeof ResizeObserver === 'undefined') return

      const cardObserver = (observer ??= new ResizeObserver((entries) => {
        const current = grid.value
        if (!current) return
        const cards = entries
          .map((entry) => entry.target)
          .filter((target): target is HTMLElement => target instanceof HTMLElement && target.parentElement === current)
        sizeCards(current, cards)
      }))

      element.classList.add('compact-grid')
      const cards = Array.from(element.children).filter((child): child is HTMLElement => child instanceof HTMLElement)
      sizeCards(element, cards)
      cards.forEach((card) => cardObserver.observe(card))
    },
    { flush: 'post' },
  )

  onBeforeUnmount(() => observer?.disconnect())
}
