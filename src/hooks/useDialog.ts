import { useEffect, useRef } from 'react'

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

/**
 * Comportamiento de diálogo modal accesible para cualquier panel:
 * mueve el foco adentro al abrir, lo mantiene ahí con Tab, cierra con Escape
 * (si hay onClose), bloquea el scroll de fondo y devuelve el foco al cerrar.
 *
 * Uso: const ref = useDialog(isOpen, onClose)
 *      <div ref={ref} role="dialog" aria-modal="true" aria-label="…">
 */
export function useDialog<T extends HTMLElement = HTMLDivElement>(open: boolean, onClose?: () => void) {
  const ref = useRef<T>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useEffect(() => {
    if (!open) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    // Esperar al pintado para que el contenido del diálogo exista.
    const raf = requestAnimationFrame(() => {
      const node = ref.current
      if (!node) return
      const first = node.querySelector<HTMLElement>('[autofocus]') ?? node.querySelector<HTMLElement>(FOCUSABLE)
      if (!node.hasAttribute('tabindex')) node.setAttribute('tabindex', '-1')
      ;(first ?? node).focus()
    })

    const onKey = (e: KeyboardEvent) => {
      const node = ref.current
      if (!node) return
      if (e.key === 'Escape' && onCloseRef.current) {
        e.stopPropagation()
        onCloseRef.current()
        return
      }
      if (e.key !== 'Tab') return
      const items = Array.from(node.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((el) => el.offsetParent !== null)
      if (items.length === 0) {
        e.preventDefault()
        return
      }
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKey)
    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      previouslyFocused?.focus?.()
    }
  }, [open])

  return ref
}
