import { CONFIG } from '@/config'

/**
 * Escribe los colores de marca del cliente (CONFIG.THEME) como variables CSS.
 * Todo lo demás (superficies, acento legible, estados) lo deriva tokens.css.
 * Se llama una vez antes de montar React, para que el primer pintado ya salga
 * con la marca correcta (antes se inyectaba un <style> en cada render de App).
 */
export function applyTheme(root: HTMLElement = document.documentElement): void {
  const t = CONFIG.THEME
  root.style.setProperty('--brand-primary', t.PRIMARY)
  root.style.setProperty('--brand-bg', t.BACKGROUND)
  root.style.setProperty('--brand-text', t.TEXT)
  root.style.setProperty('--brand-text-muted', t.TEXT_SECONDARY)

  // Bootstrap usa el primario en formato "r, g, b" para sus utilidades bg-opacity.
  const rgb = hexToRgbTriplet(t.PRIMARY)
  if (rgb) root.style.setProperty('--bs-primary-rgb', rgb)
}

export function hexToRgbTriplet(hex: string): string | null {
  const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex.trim())
  if (!m) return null
  return m.slice(1).map((h) => parseInt(h, 16)).join(', ')
}
