import { useEffect } from 'react'

const SRC = 'https://js.stripe.com/v3/buy-button.js'

/**
 * Carga el script del botón de donación de Stripe solo en las páginas que lo
 * usan. Antes iba en index.html y se descargaba en cada visita a la tienda.
 */
export function useStripeBuyButton(): void {
  useEffect(() => {
    if (document.querySelector(`script[src="${SRC}"]`)) return
    const script = document.createElement('script')
    script.src = SRC
    script.async = true
    document.head.appendChild(script)
  }, [])
}
