/**
 * Código postal mexicano para los datos de factura.
 *
 * Antes el estado y la colonia dependían por completo de un servicio externo
 * gratuito (zippopotam.us). Si ese servicio se caía o tardaba, el comprador se
 * quedaba sin autocompletado y sin aviso. Ahora:
 *  - El estado sale de los dos primeros dígitos del CP, sin internet. Es la
 *    misma tabla que usa el backend (metritrak-workers/src/shared/postal-code.ts).
 *  - Las colonias siguen siendo sugerencias del servicio externo, con un tiempo
 *    máximo de espera. Si falla, la colonia se escribe a mano y nada se rompe.
 */

/** Rangos [desde, hasta] inclusivos sobre los dos primeros dígitos del CP. */
const MX_STATE_RANGES: Array<[string, number, number]> = [
  ['Ciudad de México', 1, 16],
  ['Aguascalientes', 20, 20],
  ['Baja California', 21, 22],
  ['Baja California Sur', 23, 23],
  ['Campeche', 24, 24],
  ['Coahuila', 25, 27],
  ['Colima', 28, 28],
  ['Chiapas', 29, 30],
  ['Chihuahua', 31, 33],
  ['Durango', 34, 35],
  ['Guanajuato', 36, 38],
  ['Guerrero', 39, 41],
  ['Hidalgo', 42, 43],
  ['Jalisco', 44, 49],
  ['Estado de México', 50, 57],
  ['Michoacán', 58, 61],
  ['Morelos', 62, 62],
  ['Nayarit', 63, 63],
  ['Nuevo León', 64, 67],
  ['Oaxaca', 68, 71],
  ['Puebla', 72, 75],
  ['Querétaro', 76, 76],
  ['Quintana Roo', 77, 77],
  ['San Luis Potosí', 78, 79],
  ['Sinaloa', 80, 82],
  ['Sonora', 83, 85],
  ['Tabasco', 86, 86],
  ['Tamaulipas', 87, 89],
  ['Tlaxcala', 90, 90],
  ['Veracruz', 91, 96],
  ['Yucatán', 97, 97],
  ['Zacatecas', 98, 99],
]

/** Estado de México a partir del CP (5 dígitos). `null` si el CP no es válido. */
export function mxStateFromPostalCode(cp: string): string | null {
  if (!/^\d{5}$/.test(cp)) return null
  const prefix = Number(cp.slice(0, 2))
  const hit = MX_STATE_RANGES.find(([, from, to]) => prefix >= from && prefix <= to)
  return hit ? hit[0] : null
}

export const COLONIAS_TIMEOUT_MS = 4000

/**
 * Sugerencias de colonias para un CP. Nunca lanza error: si el servicio no
 * responde a tiempo, contesta con error o no conoce el CP, regresa [].
 */
export async function lookupColonias(
  cp: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = COLONIAS_TIMEOUT_MS,
): Promise<string[]> {
  if (!/^\d{5}$/.test(cp)) return []
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetchImpl(`https://api.zippopotam.us/mx/${cp}`, { signal: controller.signal })
    if (!res.ok) return []
    const data = await res.json()
    const places: unknown[] = Array.isArray(data?.places) ? data.places : []
    const names = places
      .map((p) => (p && typeof p === 'object' ? (p as Record<string, unknown>)['place name'] : null))
      .filter((n): n is string => typeof n === 'string' && n.trim().length > 0)
      .map((n) => n.trim())
    return [...new Set(names)].sort((a, b) => a.localeCompare(b, 'es'))
  } catch {
    return []
  } finally {
    clearTimeout(timer)
  }
}
