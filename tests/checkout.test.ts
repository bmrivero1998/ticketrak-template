import { describe, it, expect } from 'vitest'
import { reservationMatchesCart, parseServerDate, holdSentence } from '@/lib/checkout'
import { formatMoney, formatDate, pluralTickets } from '@/lib/format'
import { extractErrorMessage } from '@/services/api'
import { unitPriceOf } from '@/context/CartContext'
import { hexToRgbTriplet } from '@/theme'

const NOW = Date.parse('2026-12-01T12:00:00Z')
const tier = (id: string, extra: any = {}) => ({ id, type: 'PAID', price_amount: 50000, min_donation_amount: 0, ...extra }) as any
const item = (id: string, quantity: number, extra: any = {}) => ({ tier: tier(id, extra), quantity }) as any
const row = (tier_id: string, quantity: number, extra: any = {}) =>
  ({ id: `r-${tier_id}`, event_id: 'ev1', tier_id, quantity, session_token: 's1', processed: 0, expires_at: '2026-12-01 12:10:00', ...extra }) as any

describe('reservationMatchesCart', () => {
  it('reusa el apartado si es exactamente el mismo carrito', () => {
    expect(reservationMatchesCart([row('a', 2), row('b', 1)], [item('b', 1), item('a', 2)], 'ev1', NOW)).toBe(true)
  })
  it('no reusa si cambió la cantidad', () => {
    expect(reservationMatchesCart([row('a', 2)], [item('a', 3)], 'ev1', NOW)).toBe(false)
  })
  it('no reusa el apartado de otro evento', () => {
    expect(reservationMatchesCart([row('a', 2, { event_id: 'ev2' })], [item('a', 2)], 'ev1', NOW)).toBe(false)
  })
  it('no reusa un apartado vencido', () => {
    expect(reservationMatchesCart([row('a', 2, { expires_at: '2026-12-01 11:59:00' })], [item('a', 2)], 'ev1', NOW)).toBe(false)
  })
})

describe('parseServerDate', () => {
  it('sin zona se interpreta como UTC', () => {
    expect(parseServerDate('2026-12-01 12:00:00')).toBe(NOW)
    expect(parseServerDate('2026-12-01T12:00:00Z')).toBe(NOW)
  })
})

describe('formatMoney', () => {
  it('sin decimales cuando son pesos cerrados, con decimales si hay centavos', () => {
    expect(formatMoney(125000, 'MXN')).toBe('$1,250')
    expect(formatMoney(125050, 'MXN')).toBe('$1,250.50')
  })
  it('respeta la moneda', () => {
    expect(formatMoney(1000, 'USD')).toContain('10')
    expect(formatMoney(1000, 'USD')).not.toBe(formatMoney(1000, 'MXN'))
  })
  it('una moneda inválida no truena', () => {
    expect(formatMoney(1000, 'XXXX')).toContain('XXXX')
  })
})

describe('formatDate / pluralTickets', () => {
  it('fecha vacía o inválida da cadena vacía', () => {
    expect(formatDate(null)).toBe('')
    expect(formatDate('nope')).toBe('')
  })
  it('plural', () => {
    expect(pluralTickets(1)).toBe('1 boleto')
    expect(pluralTickets(3)).toBe('3 boletos')
  })
})

describe('extractErrorMessage', () => {
  it('lee error como texto o como objeto del manejador global', () => {
    expect(extractErrorMessage({ error: 'Stock insuficiente' })).toBe('Stock insuficiente')
    expect(extractErrorMessage({ error: { code: 'NOT_FOUND', message: 'Ruta no encontrada' } })).toBe('Ruta no encontrada')
  })
  it('nunca devuelve [object Object]', () => {
    expect(extractErrorMessage({ error: {} }, 500)).not.toContain('object')
  })
})

describe('unitPriceOf', () => {
  it('gratis es 0 aunque el tier traiga precio', () => {
    expect(unitPriceOf(item('a', 1, { type: 'FREE', price_amount: 9999 }))).toBe(0)
  })
  it('donación respeta el mínimo', () => {
    expect(unitPriceOf({ tier: tier('d', { type: 'DONATION', min_donation_amount: 5000 }), donationAmount: 2000 } as any)).toBe(5000)
    expect(unitPriceOf({ tier: tier('d', { type: 'DONATION', min_donation_amount: 5000 }), donationAmount: 8000 } as any)).toBe(8000)
  })
  it('FIXED y PAID cobran su precio', () => {
    expect(unitPriceOf(item('a', 1, { type: 'FIXED' }))).toBe(50000)
  })
})

describe('hexToRgbTriplet', () => {
  it('convierte y rechaza basura', () => {
    expect(hexToRgbTriplet('#124cb8')).toBe('18, 76, 184')
    expect(hexToRgbTriplet('azul')).toBeNull()
  })
})

import { readQueuePass, saveQueuePass } from '@/services/api'

describe('pase de la sala de espera', () => {
  it('se guarda por evento y vence', () => {
    saveQueuePass('ev1', 'tok', 60_000)
    expect(readQueuePass('ev1')).toBe('tok')
    expect(readQueuePass('ev2')).toBeNull()
    saveQueuePass('ev3', 'old', 1_000) // menos que el margen de 5 s → ya vencido
    expect(readQueuePass('ev3')).toBeNull()
  })
})

describe('holdSentence', () => {
  it('redondea los minutos hacia arriba', () => {
    expect(holdSentence(12 * 60 + 30)).toBe('Tienes 13 minutos para pagar.')
    expect(holdSentence(13 * 60)).toBe('Tienes 13 minutos para pagar.')
  })
  it('singular con 1 minuto', () => {
    expect(holdSentence(60)).toBe('Tienes 1 minuto para pagar.')
  })
  it('menos de un minuto y tiempo agotado', () => {
    expect(holdSentence(59)).toBe('Te queda menos de 1 minuto para pagar.')
    expect(holdSentence(0)).toBe('Se acabó el tiempo para pagar.')
  })
})
