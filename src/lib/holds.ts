/**
 * Token del apartado de cada evento. Lo recibe solo el navegador que apartó;
 * con él se sueltan los boletos si el comprador cambia su selección, para que
 * no queden bloqueados hasta que venza el tiempo.
 */
const KEY = (eventId: string) => `tk_hold:${eventId}`

export function saveHold(eventId: string, sessionToken: string | undefined): void {
  if (!sessionToken) return
  try {
    localStorage.setItem(KEY(eventId), sessionToken)
  } catch {
    /* sin storage: el apartado vence solo */
  }
}

export function readHold(eventId: string): string | null {
  try {
    return localStorage.getItem(KEY(eventId))
  } catch {
    return null
  }
}

/** Olvida el apartado sin soltarlo: ya se pagó o el pago está en curso. */
export function forgetHold(eventId: string): void {
  try {
    localStorage.removeItem(KEY(eventId))
  } catch {
    /* nada que olvidar */
  }
}
