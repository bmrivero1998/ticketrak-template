import { CONFIG } from '@/config'

/**
 * Formateo único de dinero y fechas. Antes había seis formas distintas de
 * mostrar un precio (con y sin decimales, MXN fijo, "€" para monedas
 * desconocidas...) y cinco de mostrar una fecha.
 */

const moneyCache = new Map<string, Intl.NumberFormat>()

/** Centavos → "$1,250" / "$1,250.50". Muestra decimales solo si los hay. */
export function formatMoney(cents: number, currency: string = CONFIG.CURRENCY): string {
  const code = (currency || CONFIG.CURRENCY).toUpperCase()
  const hasCents = Math.round(cents) % 100 !== 0
  const key = `${code}:${hasCents}`
  let fmt = moneyCache.get(key)
  if (!fmt) {
    try {
      fmt = new Intl.NumberFormat(CONFIG.LOCALE, {
        style: 'currency',
        currency: code,
        minimumFractionDigits: hasCents ? 2 : 0,
        maximumFractionDigits: 2,
      })
    } catch {
      // Código de moneda inválido: mejor el número con el código que romper.
      fmt = new Intl.NumberFormat(CONFIG.LOCALE, { minimumFractionDigits: hasCents ? 2 : 0 })
    }
    moneyCache.set(key, fmt)
  }
  const text = fmt.format(cents / 100)
  return fmt.resolvedOptions().style === 'currency' ? text : `${text} ${code}`
}

type DateStyle = 'long' | 'short' | 'day' | 'time'

const DATE_OPTIONS: Record<DateStyle, Intl.DateTimeFormatOptions> = {
  // sábado, 5 de diciembre de 2026, 20:00
  long: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' },
  // 5 dic 2026
  short: { day: 'numeric', month: 'short', year: 'numeric' },
  // sáb 5 dic
  day: { weekday: 'short', day: 'numeric', month: 'short' },
  // 20:00
  time: { hour: '2-digit', minute: '2-digit' },
}

export function formatDate(iso: string | null | undefined, style: DateStyle = 'long'): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(CONFIG.LOCALE, DATE_OPTIONS[style]).format(date)
}

/** "1 boleto" / "3 boletos". */
export function pluralTickets(n: number): string {
  return `${n} ${n === 1 ? 'boleto' : 'boletos'}`
}
