/**
 * Tipos alineados con el OpenAPI spec de Ticketrak Public API v1.0.0
 */

export interface ResponseApi<T> {
  data: T,
  success: boolean,
  error?: string
}


// ─── EVENTS ──────────────────────────────────────────────────────────────────

export interface EventSummary {
  id: string
  name: string
  venue_name: string
  poster_image_url: string
  start_date: string // ISO 8601
  slug: string
  currency: string // Nuevo campo para la moneda del evento (ej. "MXN", "USD")
  genre?: string // Nuevo campo opcional para el género o categoría del evento
  city?: string // Nuevo campo opcional para la ciudad del evento
  artist_name?: string // Nuevo campo opcional para el nombre del artista principal
  location_address?: string // Nuevo campo opcional para la dirección del evento
  project_id: string // Nuevo campo para el ID del proyecto asociado al evento
}

export interface EventDetail extends EventSummary {
  /** 1 = para comprar hay que formarse en la sala de espera. */
  waiting_room_enabled?: number
  description: string
  address: string
  map_url: string
}

// ─── TIERS ───────────────────────────────────────────────────────────────────

export interface Tier {
    id: string
    event_id: string
    project_id: string
    name: string
    /** PAID y FIXED son lo mismo (precio fijo); FIXED es el nombre viejo. */
    type: "PAID" | "FIXED" | "FREE" | "DONATION" | "PHYSICAL"
    stock_total: number
    stock_sold: number
    price_amount: number // En BD se llama price_cents
    min_donation_amount: number // En centavos
    settings: null | {
        donation_enabled: boolean
    }
    created_at: string
}
// ─── ENGINE ──────────────────────────────────────────────────────────────────

export interface ReserveItem {
  tier_id: string
  quantity: number
  donation_amount?: number // ✅ Nuevo campo para la donación (en enteros/pesos o centavos según lo mandes)
}
/**
 * Detalle de facturación opcional para la reserva
 */
export interface BillingDetails {
  tax_id: string       // RFC
  legal_name: string   // Razón Social
  postal_code: string
  address: string      // Calle y número
  neighborhood: string // Colonia
  city: string         // Ciudad/Municipio
  state: string        // Estado
  tax_system?: string  // Régimen Fiscal (Opcional)
}

export interface ReserveRequest {
  project_id: string
  event_id: string
  customer_email: string
  customer_name: string
  contact_phone: string
  items: ReserveItem[]  
  billing_details?: BillingDetails
  /** Verificación humana (Cloudflare Turnstile), si la tienda la tiene activa. */
  turnstile_token?: string
}


export interface ReserveResponse 
  {
    id: string,
    project_id: string
    event_id: string
    tier_id: string
    customer_email?: string
    quantity: number
    /** El handshake público no lo devuelve. */
    session_token?: string
    expires_at:string
    processed: number,
    created_at: string,
    /** El handshake público no los devuelve. */
    contact_phone?: string
    customer_name?: string
}


export interface CheckoutSessionRequest {
      reservation_id: string;
        project_uuid: string;
        customer_data: {
          email: string;
          name: string;
        }
        // Solo los usa Mercado Pago/PayPal (pago por redirección) — Stripe
        // los ignora porque cobra embebido con client_secret.
        success_url?: string;
        failure_url?: string;
        pending_url?: string;
        notification_url?: string;
        coupon_code?: string;
}

export interface CouponPreviewItem {
  item_id: string
  quantity: number
  unit_price_cents: number
  event_id?: string
}

export interface CouponPreviewResponse {
  applied: boolean
  couponId?: string
  code?: string | null
  discountType?: 'percent' | 'fixed' | 'bogo'
  discountCents?: number
  codeError?: string | null
}

export interface CheckoutSessionResponse {
  url?: string
  sessionId?: string
  provider?: 'stripe' | 'mercadopago' | 'paypal'
  clientSecret?: string
  redirectUrl?: string // Mercado Pago / PayPal: URL a la que redirigir al comprador
  ppOrderId?: string
  orderUuid?: string
  isFree?: boolean // ✅ Nuevo campo que manda el backend
  session_token?: string // ✅ Nuevo campo que manda el backend
}

// ─── TICKETS ─────────────────────────────────────────────────────────────────

/** Estados que puede tener un boleto en el worker. */
export type TicketStatus =
  | 'ACTIVE'
  | 'USED'
  | 'REVOKED'
  | 'REFUNDED'
  | 'PARTIALLY_REFUNDED'
  | 'EXPIRED'
  | 'CANCELLED'
  | 'VOID'

/** ¿Este boleto todavía sirve para entrar? */
export const isTicketUsable = (status: string): boolean =>
  status === 'ACTIVE' || status === 'PARTIALLY_REFUNDED'

export interface Ticket {
  id: string
  tier_name: string
  status: TicketStatus
  seat_label?: string
  qr_data: string
}

// ─── CART (estado local — no viene del API) ───────────────────────────────────
export interface CartItem {
  tier: Tier;
  quantity: number;
  donationAmount?: number;
  currency: string; // 🔥 Nueva propiedad
  project_id: string; // 🔥 Nueva propiedad
  event_id: string; // 🔥 Nueva propiedad
  event_name: string
  event_poster?: string
}

export interface EventDataVault {
    event_id:            string;
    event_name:          string;
    event_slug:          string;
    event_date:          string;
    venue_name:          string;
    poster_image_url:    string;
    ticket_bg_image_url: string;
    status:              string;
    tickets:             Ticket[];
}

export interface TicketVault {
    ticket_id:     string;
    tier_name:     string;
    tier_type:     string;
    secret_token:  string;
    status:        string;
    amount_paid:   number;
    qr_payload:    string;
    gw_saved_link: string | null;
    created_at:    Date;
    holder_name?:  string | null;
    /** Folio propio tras renovar o transferir. Si el campo no viene, el servidor aún no ofrece esas opciones. */
    entry_code?:   string | null;
}
