import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createReservation, releaseHold } from '@/services/api'
import { forgetHold, readHold } from '@/lib/holds'

const calls: { path: string; body: any }[] = []
let reply: (path: string) => { status: number; body: any }

beforeEach(() => {
  localStorage.clear()
  calls.length = 0
  reply = (path) =>
    path.endsWith('/reserve')
      ? { status: 200, body: { success: true, data: [{ id: 'r1', session_token: 'tok-1' }] } }
      : { status: 200, body: { success: true, data: { released: 1 } } }
  vi.stubGlobal('fetch', async (url: string, init: any) => {
    const path = url.replace(/^.*\/v1/, '')
    calls.push({ path, body: JSON.parse(init.body) })
    const r = reply(path)
    return new Response(JSON.stringify(r.body), { status: r.status })
  })
})
afterEach(() => vi.unstubAllGlobals())

const payload = { project_id: 'p', event_id: 'ev', customer_email: 'a@x.mx', customer_name: 'A', contact_phone: '', items: [] }

describe('soltar apartados', () => {
  it('un apartado nuevo suelta antes el anterior del mismo evento', async () => {
    await createReservation(payload)
    expect(readHold('ev')).toBe('tok-1')
    await createReservation(payload)
    expect(calls.map((c) => c.path)).toEqual(['/tr/engine/reserve', '/tr/engine/release', '/tr/engine/reserve'])
    expect(calls[1].body).toEqual({ session_token: 'tok-1' })
  })

  it('con un worker anterior (404) no falla y no insiste', async () => {
    await createReservation(payload)
    reply = () => ({ status: 404, body: { success: false, error: { message: 'no existe' } } })
    await expect(releaseHold('ev')).resolves.toBeUndefined()
    await releaseHold('ev')
    expect(calls.filter((c) => c.path.endsWith('/release'))).toHaveLength(1)
  })

  it('un apartado ya pagado se olvida sin soltarlo', async () => {
    await createReservation(payload)
    forgetHold('ev')
    await releaseHold('ev')
    expect(calls).toHaveLength(1)
  })
})
