/**
 * Cliente HTTP de Ticketrak Public API
 * Centraliza la comunicación con Marketplace, Engine y Vault.
 */

import { CONFIG } from '@/config'
import { forgetHold, readHold, saveHold } from '@/lib/holds'
import type {
  EventSummary,
  EventDetail,
  Tier,
  ReserveRequest,
  ReserveResponse,
  CheckoutSessionRequest,
  CheckoutSessionResponse,
  Ticket,
  ResponseApi,
  CouponPreviewItem,
  CouponPreviewResponse,
} from '@/types'

// ─── CORE REQUEST ────────────────────────────────────────────────────────────

/**
 * El worker responde errores como `{ error: "texto" }` en los handlers y como
 * `{ error: { code, message } }` en el manejador global (404, 500). Antes se
 * hacía `new Error(json.error)` y el comprador veía "[object Object]".
 */
export function extractErrorMessage(json: any, status?: number): string {
  const err = json?.error
  if (typeof err === 'string' && err.trim()) return err
  if (err && typeof err === 'object' && typeof err.message === 'string') return err.message
  if (typeof json?.message === 'string' && json.message.trim()) return json.message
  if (status === 404) return 'No encontramos lo que buscabas.'
  if (status && status >= 500) return 'El servidor no respondió. Intenta de nuevo en un momento.'
  return 'No se pudo completar la solicitud.'
}

/**
 * Función base para peticiones privadas y públicas.
 * Maneja automáticamente la inyección del token de Fan si existe.
 */
async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const url = `${CONFIG.API_URL}${path}`

  const headers = new Headers(options.headers ?? {})
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }

  // ✅ UNIFICACIÓN: Siempre leemos el token de la bóveda (Vault) desde localStorage
  const fanToken = localStorage.getItem('MT_FAN_TOKEN')
  if (fanToken) {
    headers.set('Authorization', `Bearer ${fanToken}`)
  }

  const res = await fetch(url, { ...options, headers })

  const json = await res.json().catch(() => ({
    success: false,
    error: 'Invalid JSON response',
  }))

  // Sesión de comprador vencida o inválida: se borra el token y se manda a
  // iniciar sesión. Antes /auth redirigía a /vault por ver un token, /vault
  // fallaba con él y el comprador quedaba atrapado sin poder salir.
  if (res.status === 401 && fanToken) {
    localStorage.removeItem('MT_FAN_TOKEN')
    if (!window.location.pathname.startsWith('/auth')) {
      window.location.assign('/auth?sesion=vencida')
    }
  }

  if (!res.ok || json.success === false) {
    throw new Error(extractErrorMessage(json, res.status))
  }

  // Caso 1: Estructura estándar de Metritrak { success: true, data: T }
  if ('data' in json) {
    return json.data as T
  }

  // Caso 2: Respuesta plana (usada en algunos endpoints de checkout)
  const { success, error, ...rest } = json
  return rest as T
}

// ─── MARKETPLACE & EVENTS ────────────────────────────────────────────────────

/**
 * Obtiene la lista global de eventos para el Marketplace (Ticketplace).
 */
export async function getMarketplaceEvents(
  search: string = '',
  limit: number = 50,
  offset: number = 0
): Promise<EventSummary[]> {
  const params = new URLSearchParams()
  if (search) params.set('search', search)
  params.set('limit', limit.toString())
  params.set('offset', offset.toString())

  return request<EventSummary[]>(`/tr/ticketplace/list?${params.toString()}`)
}

/**
 * Obtiene el detalle público de un evento por su slug.
 */
export async function getEventBySlug(slug: string): Promise<EventDetail> {
  return request<EventDetail>(`/tr/ticketplace/e/${slug}`)
}

/**
 * Obtiene los tipos de boletos (tiers) de un evento.
 */
export async function getEventTiers(eventId: string): Promise<Tier[]> {
  return request<Tier[]>(`/tr/events/${eventId}/tiers`)
}

// ─── ENGINE (Checkout y Reservas) ────────────────────────────────────────────

/**
 * Suelta los boletos que este navegador apartó para un evento. Nunca falla:
 * si el servidor no responde (o es una versión anterior), el apartado vence solo.
 */
export async function releaseHold(eventId: string): Promise<void> {
  const token = readHold(eventId)
  if (!token) return
  forgetHold(eventId)
  try {
    await request('/tr/engine/release', {
      method: 'POST',
      keepalive: true,
      body: JSON.stringify({ session_token: token }),
    })
  } catch {
    /* vence solo */
  }
}

export async function createReservation(payload: ReserveRequest): Promise<ReserveResponse[]> {
  // Un apartado nuevo reemplaza al anterior: si no, los dos cuentan para el límite.
  await releaseHold(payload.event_id)
  // En eventos con sala de espera, el backend exige el pase de la fila.
  const pass = readQueuePass(payload.event_id)
  const rows = await request<ReserveResponse[]>('/tr/engine/reserve', {
    method: 'POST',
    headers: pass ? { 'X-Queue-Pass': pass } : undefined,
    body: JSON.stringify(payload),
  })
  saveHold(payload.event_id, rows[0]?.session_token)
  return rows
}

// ─── SALA DE ESPERA ──────────────────────────────────────────────────────────

export interface QueueJoin {
  enabled: boolean
  placeToken?: string
  seq?: number
  admitted?: number
  joined?: number
  rate?: number
  etaMinutes?: number
}

export interface QueueProgress {
  enabled: boolean
  admitted?: number
  joined?: number
  rate?: number
}

export interface QueueClaim {
  enabled?: boolean
  admitted?: boolean
  passToken?: string
  expiresInMs?: number
  ahead?: number
  etaMinutes?: number
}

export const joinQueue = (eventId: string) =>
  request<QueueJoin>(`/tr/queue/${encodeURIComponent(eventId)}/join`, { method: 'POST' })

export const getQueueProgress = (eventId: string) =>
  request<QueueProgress>(`/tr/queue/${encodeURIComponent(eventId)}/progress`)

export const claimQueue = (eventId: string, placeToken: string) =>
  request<QueueClaim>(`/tr/queue/${encodeURIComponent(eventId)}/claim`, {
    method: 'POST',
    body: JSON.stringify({ placeToken }),
  })

const PASS_KEY = (eventId: string) => `queue_pass:${eventId}`

/** Pase vigente de la fila para un evento (o null). */
export function readQueuePass(eventId: string): string | null {
  try {
    const raw = localStorage.getItem(PASS_KEY(eventId))
    if (!raw) return null
    const { token, expiresAt } = JSON.parse(raw) as { token: string; expiresAt: number }
    return expiresAt > Date.now() ? token : null
  } catch {
    return null
  }
}

export function saveQueuePass(eventId: string, token: string, expiresInMs: number): void {
  try {
    localStorage.setItem(PASS_KEY(eventId), JSON.stringify({ token, expiresAt: Date.now() + expiresInMs - 5_000 }))
  } catch {
    /* sin storage: el pase dura lo que la pestaña */
  }
}

export async function getHandshake(email: string, project_id: string) {
  return request<ReserveResponse[]>('/tr/engine/handshake', {
    method: 'POST',
    body: JSON.stringify({ email, project_id }),
  })
}

export async function createCheckoutSession(
  payload: CheckoutSessionRequest,
): Promise<CheckoutSessionResponse> {
  return request<CheckoutSessionResponse>('/tr/engine/checkout', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

/**
 * Valida un cupón/código de descuento SIN reservarlo — para mostrarle al
 * comprador "-15% aplicado" (o el error si el código no sirve) antes de
 * pagar. La reserva real ocurre al armar el checkout.
 */
export async function previewCoupon(
  projectUuid: string,
  payload: {
    code?: string
    customer_email: string
    items: CouponPreviewItem[]
  },
): Promise<CouponPreviewResponse> {
  return request<CouponPreviewResponse>(`/coupons/project/${projectUuid}/preview`, {
    method: 'POST',
    body: JSON.stringify({ module: 'tickets', ...payload }),
  })
}

/**
 * Al volver de PayPal (redirect de aprobación) hay que capturar la orden
 * explícitamente para que se libere el cobro y se emitan los boletos.
 */
export async function capturePayPalOrder(
  ppOrderId: string,
  projectUuid: string,
): Promise<{ orderUuid?: string; module?: 'ticketrak' | 'booking' }> {
  return request<{ orderUuid?: string; module?: 'ticketrak' | 'booking' }>(
    '/v2/payments/paypal/capture',
    {
      method: 'POST',
      body: JSON.stringify({ ppOrderId, project_uuid: projectUuid }),
    },
  )
}

// ─── VAULT (Acceso para Fans / Compradores) ──────────────────────────────────

/**
 * Solicita el código OTP al correo del Fan.
 */
export const requestVaultCode = async (email: string) => {
  return request<any>('/tr/vault/request-code', {
    method: 'POST',
    body: JSON.stringify({ email }),
  })
}

/**
 * Realiza el login con el código OTP y guarda el token.
 */
export const vaultLogin = async (email: string, code: string) => {
  const data = await request<{ token: string; user: any }>('/tr/vault/login', {
    method: 'POST',
    body: JSON.stringify({ email, code }),
  })
  
  if (data.token) {
    localStorage.setItem('MT_FAN_TOKEN', data.token)
  }
  return data
}

/**
 * Obtiene las órdenes y boletos del Fan autenticado.
 */
export async function getMyTickets(): Promise<any> {
  return request<any>('/tr/vault/tickets')
}

/**
 * Genera la URL para añadir un boleto a Google Wallet. Antes apuntaba a
 * /tr/vault/ticket/:id/google-wallet, que no existe en el worker, y el botón
 * siempre fallaba.
 */
export async function getTicketGoogleWallet(ticketId: string): Promise<{ url: string }> {
  const data = await request<{ walletLink?: string }>(`/tr/issuance/tickets/${ticketId}/wallet-link`)
  return { url: data.walletLink ?? '' }
}

export interface RenewedCode {
  ticket_id: string
  secret_token: string
  entry_code: string
  qr_payload: string
  gw_saved_link: string | null
}

/** Código nuevo para el boleto; el anterior deja de servir al momento. */
export async function renewTicketCode(ticketId: string): Promise<RenewedCode> {
  return request<RenewedCode>(`/tr/vault/tickets/${encodeURIComponent(ticketId)}/renew`, { method: 'POST' })
}

/** Pasa el boleto a otra persona. El código nuevo le llega a ella, no vuelve aquí. */
export async function transferTicket(
  ticketId: string,
  to: { name: string; email: string },
): Promise<{ ticket_id: string; to_email: string; holder_name: string }> {
  return request(`/tr/vault/tickets/${encodeURIComponent(ticketId)}/transfer`, {
    method: 'POST',
    body: JSON.stringify(to),
  })
}

// En api.ts
export async function getPublicSettings(eventId: string): Promise<{ stripe_public_key: string; stripe_account?: string }> {
  return request<{ stripe_public_key: string; stripe_account?: string }>(`/tr/ticketplace/e/${eventId}/settings`)
}

// ─── CHAT CON EL VENDEDOR Y REEMBOLSOS ───────────────────────────────────────
// Ticketrak puede cobrar boletos vía Stripe, Mercado Pago o PayPal, pero
// estos flujos no distinguen proveedor de pago: la plataforma no ejecuta
// reembolsos directamente con ninguno, solo registra la solicitud y abre un
// chat con el vendedor para que él lo resuelva con su propia pasarela.

export interface ChatMessage {
  sender: 'CUSTOMER' | 'VENDOR' | 'SYSTEM'
  message: string
  timestamp: string
}

export interface Aclaracion {
  uuid: string
  project_uuid: string
  customer_uuid?: string | null
  target_type: string
  customer_email: string
  status: 'OPEN' | 'RESOLVED' | 'CLOSED'
  history_chat: ChatMessage[]
  created_at: string
  updated_at: string
  /** Solo viene en GET /chat/:uuid — true si el vendedor activó el chat en vivo (v2). */
  live_chat?: boolean
  live_chat_expires_at?: number | null
}

export type RefundRequestStatus = 'PENDING' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'REFUNDED'

export interface RefundRequest {
  id: string
  ticket_id: string
  project_id: string
  customer_id: string
  customer_email: string
  reason: string
  amount_requested_cents: number
  status: RefundRequestStatus
  chat_uuid?: string | null
  resolution_note?: string | null
  /** Aviso del comprador: el dinero no le llegó. */
  not_received_at?: string | null
  // Solo cuando el organizador ya registró la devolución.
  refunded_cents?: number | null
  refund_method?: 'gateway' | 'cash' | 'transfer' | 'other' | null
  refund_reference?: string | null
  refund_verification?: 'verified' | 'pending' | 'unverified' | null
  created_at: string
  updated_at: string
}

/**
 * Abre (o reutiliza) el chat del fan con el vendedor de un boleto.
 */
export async function startVendorChat(
  ticketId: string,
): Promise<{ chat_uuid: string; vendor_email: string | null }> {
  return request<{ chat_uuid: string; vendor_email: string | null }>('/tr/refunds/chat', {
    method: 'POST',
    body: JSON.stringify({ ticket_id: ticketId }),
  })
}

/**
 * Registra una solicitud de reembolso para un boleto y abre su chat.
 */
export async function requestTicketRefund(
  ticketId: string,
  reason: string,
): Promise<{ request: RefundRequest; chat_uuid: string; vendor_email: string | null }> {
  return request<{ request: RefundRequest; chat_uuid: string; vendor_email: string | null }>('/tr/refunds', {
    method: 'POST',
    body: JSON.stringify({ ticket_id: ticketId, reason }),
  })
}

/**
 * Avisa que el dinero de un reembolso ya registrado llegó o no llegó. Si no
 * llegó, se reabre la conversación y el organizador lo ve en su panel.
 */
export async function setRefundReceived(requestId: string, received: boolean): Promise<RefundRequest> {
  return request<RefundRequest>(`/tr/refunds/${requestId}/${received ? 'received' : 'not-received'}`, {
    method: 'POST',
    body: '{}',
  })
}

/**
 * Estado de la solicitud de reembolso (si existe) de un boleto puntual.
 */
export async function getTicketRefundRequest(ticketId: string): Promise<RefundRequest | null> {
  return request<RefundRequest | null>(`/tr/refunds/ticket/${ticketId}`)
}

/**
 * Todas las solicitudes de reembolso del fan autenticado.
 */
export async function getMyRefundRequests(): Promise<RefundRequest[]> {
  return request<RefundRequest[]>('/tr/refunds/mine')
}

/**
 * TODAS las conversaciones del fan autenticado (boletos y productos, sin
 * importar el organizador) — para la pantalla "Mis chats" del Vault.
 */
export async function getMyChats(): Promise<Aclaracion[]> {
  return request<Aclaracion[]>('/chat/mine')
}

/**
 * Detalle de una conversación (chat) por su UUID.
 */
export async function getChat(chatUuid: string): Promise<Aclaracion> {
  return request<Aclaracion>(`/chat/${chatUuid}`)
}

/**
 * Envía un mensaje del comprador dentro de un chat abierto.
 */
export async function sendChatMessage(chatUuid: string, message: string): Promise<void> {
  await request<void>(`/chat/${chatUuid}/message`, {
    method: 'POST',
    body: JSON.stringify({ sender: 'CUSTOMER', message }),
  })
}

/**
 * Registra el token de push (FCM) del comprador — se identifica por email,
 * no tiene un user_id de staff como el vendedor.
 * Backend: POST /v1/notifications/register
 */
export async function registerFanPushToken(fanEmail: string, token: string): Promise<void> {
  await request<void>('/notifications/register', {
    method: 'POST',
    body: JSON.stringify({ fanEmail, token }),
  })
}

