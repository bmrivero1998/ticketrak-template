import type { CartItem, ReserveResponse } from '@/types'

/** El servidor manda "2026-03-04 18:57:40.839" sin zona: es UTC. */
export function parseServerDate(value: string): number {
  const iso = /[zZ]|[+-]\d{2}:?\d{2}$/.test(value) ? value : `${value.replace(' ', 'T')}Z`
  return Date.parse(iso)
}

/**
 * ¿Las reservas que devolvió el handshake son exactamente este carrito?
 * Antes se reusaba la primera reserva del correo sin comparar: si el
 * comprador cambió cantidades (o tenía otro evento apartado) se le cobraba la
 * reserva vieja mientras la pantalla mostraba el carrito nuevo.
 */
export function reservationMatchesCart(
  rows: ReserveResponse[],
  items: CartItem[],
  eventId: string,
  now: number = Date.now(),
): boolean {
  // El backend ya devuelve solo la sesión más reciente del correo (y sin
  // session_token, por privacidad), así que todas las filas son del mismo apartado.
  const session = rows.filter((r) => r.event_id === eventId && !r.processed && parseServerDate(r.expires_at) > now)
  if (!session.length) return false
  const key = (pairs: [string, number][]) =>
    pairs
      .map(([t, q]) => `${t}:${q}`)
      .sort()
      .join('|')
  return (
    key(session.map((r) => [r.tier_id, r.quantity])) === key(items.map((i) => [i.tier.id, i.quantity]))
  )
}


/**
 * Frase del temporizador de apartado ("Tienes 13 minutos para pagar").
 * Redondea hacia arriba: con 12:30 restantes se lee "13 minutos", igual que
 * cualquier persona leería el reloj.
 */
export function holdSentence(secondsLeft: number): string {
  if (secondsLeft <= 0) return 'Se acabó el tiempo para pagar.'
  if (secondsLeft < 60) return 'Te queda menos de 1 minuto para pagar.'
  const minutes = Math.ceil(secondsLeft / 60)
  return `Tienes ${minutes} ${minutes === 1 ? 'minuto' : 'minutos'} para pagar.`
}
