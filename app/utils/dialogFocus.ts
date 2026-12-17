import type { ObjectDirective } from 'vue'

// Wrap keyboard navigation inside lightweight overlays and restore their trigger on close.
const triggers = new WeakMap<HTMLElement, HTMLElement>()
export const vDialogFocus: ObjectDirective<HTMLElement> = {
  mounted(el, binding) {
    if (binding.value === false) return
    if (document.activeElement instanceof HTMLElement) triggers.set(el, document.activeElement)
    const controls = () =>
      Array.from(
        el.querySelectorAll<HTMLElement>(
          'button:enabled, input:enabled, select:enabled, a[href], [tabindex="0"]'
        )
      ).filter((node) => node.getClientRects().length)
    el.addEventListener('keydown', (event) => {
      if (event.key !== 'Tab') return
      const items = controls()
      const first = items[0]
      const last = items.at(-1)
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    })
    const preferred = el.querySelector<HTMLElement>('input,select,.modal-btn-cancel')
    const initial =
      el.querySelector<HTMLElement>('[aria-label="Close files"]') ?? preferred ?? controls()[0]
    initial?.focus()
  },
  unmounted(el) {
    if (document.activeElement === document.body) triggers.get(el)?.focus({ preventScroll: true })
    triggers.delete(el)
  },
}
