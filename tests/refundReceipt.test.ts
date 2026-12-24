import { createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { act } from 'react-dom/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { RefundReceipt } from '@/components/tickets/RefundReceipt'
import * as api from '@/services/api'

const request = {
  id: 'r1', status: 'REFUNDED', chat_uuid: 'c1', amount_requested_cents: 50000,
  refunded_cents: 20000, refund_method: 'transfer', refund_reference: 'SPEI 998', refund_verification: 'unverified',
} as api.RefundRequest

let host: HTMLElement
let root: Root
const onChange = vi.fn()
const onOpenChat = vi.fn()
const render = (r = request) => act(() => root.render(createElement(RefundReceipt, { request: r, onChange, onOpenChat })))
const click = (text: string) =>
  act(async () => [...host.querySelectorAll('button')].find((b) => b.textContent === text)!.click())

beforeEach(() => {
  ;(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true
  vi.restoreAllMocks()
  onChange.mockReset()
  onOpenChat.mockReset()
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})
afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

it('dice cuánto, cómo, con qué comprobante y que no está verificado', () => {
  render()
  for (const t of ['$200.00 por transferencia', 'SPEI 998', 'Sin verificar']) expect(host.textContent).toContain(t)
})

it('un reembolso viejo sin comprobante no se presenta como verificado', () => {
  render({ ...request, refund_method: null, refund_reference: null, refund_verification: null })
  expect(host.textContent).toContain('Sin verificar')
})

it('«No me llegó» avisa y abre la conversación; después se puede decir que ya llegó', async () => {
  const claimed = { ...request, not_received_at: '2026-12-24' }
  const call = vi.spyOn(api, 'setRefundReceived').mockResolvedValue(claimed)
  render()
  await click('No me llegó el dinero')
  expect(call).toHaveBeenCalledWith('r1', false)
  expect(onChange).toHaveBeenCalledWith(claimed)
  expect(onOpenChat).toHaveBeenCalledTimes(1)
  render(claimed)
  await click('Ya me llegó el dinero')
  expect(call).toHaveBeenLastCalledWith('r1', true)
})

it('si falla, lo dice y no abre nada', async () => {
  vi.spyOn(api, 'setRefundReceived').mockRejectedValue(new Error('Sin conexión'))
  render()
  await click('No me llegó el dinero')
  expect(host.querySelector('[role=alert]')!.textContent).toContain('Sin conexión')
  expect(onOpenChat).not.toHaveBeenCalled()
})
