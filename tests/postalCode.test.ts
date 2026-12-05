import { describe, it, expect, vi } from 'vitest'
import { mxStateFromPostalCode, lookupColonias } from '@/lib/postalCode'

const okJson = (body: unknown) =>
  vi.fn().mockResolvedValue({ ok: true, json: async () => body }) as unknown as typeof fetch

describe('mxStateFromPostalCode', () => {
  it('saca el estado de los dos primeros dígitos, sin internet', () => {
    expect(mxStateFromPostalCode('06700')).toBe('Ciudad de México')
    expect(mxStateFromPostalCode('44100')).toBe('Jalisco')
    expect(mxStateFromPostalCode('64000')).toBe('Nuevo León')
    expect(mxStateFromPostalCode('52140')).toBe('Estado de México')
    expect(mxStateFromPostalCode('99000')).toBe('Zacatecas')
  })
  it('CP incompleto o prefijo que no existe da null', () => {
    expect(mxStateFromPostalCode('0670')).toBeNull()
    expect(mxStateFromPostalCode('abcde')).toBeNull()
    expect(mxStateFromPostalCode('18000')).toBeNull()
  })
})

describe('lookupColonias', () => {
  it('regresa colonias sin repetir y en orden', async () => {
    const f = okJson({ places: [{ 'place name': 'Roma Sur' }, { 'place name': 'Roma Norte' }, { 'place name': 'Roma Sur' }] })
    expect(await lookupColonias('06700', f)).toEqual(['Roma Norte', 'Roma Sur'])
  })
  it('CP desconocido (404) da lista vacía', async () => {
    const f = vi.fn().mockResolvedValue({ ok: false, json: async () => ({}) }) as unknown as typeof fetch
    expect(await lookupColonias('18000', f)).toEqual([])
  })
  it('si el servicio se cae no lanza error', async () => {
    const f = vi.fn().mockRejectedValue(new TypeError('Failed to fetch')) as unknown as typeof fetch
    expect(await lookupColonias('06700', f)).toEqual([])
  })
  it('si tarda demasiado se corta y da lista vacía', async () => {
    const f = vi.fn((_url: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      }),
    ) as unknown as typeof fetch
    expect(await lookupColonias('06700', f, 20)).toEqual([])
  })
  it('no llama al servicio con un CP incompleto', async () => {
    const f = okJson({ places: [] })
    expect(await lookupColonias('067', f)).toEqual([])
    expect(f).not.toHaveBeenCalled()
  })
})
