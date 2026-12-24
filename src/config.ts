/**
* ============================================================
* TICKETRAK — CONFIG.TS
* Configuración central del cliente público (Widget Mode).
* ============================================================
*/

// Permite que sistemas externos (WP, PHP, Angular) sobreescriban la config
const win = window as any;
const externalConfig = win.TICKETRAK_CONFIG || {};
const env = import.meta.env;

export const CONFIG = {
 // ----------------------------------------------------------
 // API & PROYECTO
 // ----------------------------------------------------------
 API_URL: externalConfig.API_URL || env.VITE_API_URL || 'https://metritrak-workers.kripto-bmrp.workers.dev/v1',
 PROJECT_ID: externalConfig.PROJECT_ID || env.VITE_PROJECT_ID || '174d380b-86a6-4d1f-999b-2bafc81a51e0',

 // ----------------------------------------------------------
 // BRANDING & THEME (Shadow DOM Friendly)
 // ----------------------------------------------------------
 BRAND_NAME: externalConfig.BRAND_NAME || env.VITE_BRAND_NAME || 'Ticketrak',
 BRAND_TAGLINE: externalConfig.BRAND_TAGLINE || env.VITE_BRAND_TAGLINE || 'Vive la experiencia.',
 LOGO_URL: externalConfig.LOGO_URL || env.VITE_LOGO_URL || '',

 // Colores de marca. src/theme.ts los vuelve variables CSS y tokens.css deriva el resto.
 THEME: {
  PRIMARY: externalConfig.PRIMARY_COLOR || '#124cb8',
  SECONDARY: externalConfig.SECONDARY_COLOR || '#e6e6e6',
  BACKGROUND: externalConfig.BG_COLOR || '#09090b',
  TEXT: externalConfig.TEXT_COLOR || '#e4e5e7',
  TEXT_SECONDARY: externalConfig.TEXT_SECONDARY || '#a1a2a5'
 },

 // ----------------------------------------------------------
 // UI & LOCALIZACIÓN
 // ----------------------------------------------------------
 CURRENCY: externalConfig.CURRENCY || 'MXN',
 LOCALE:externalConfig.LOCALE || 'es-MX',
 RESERVATION_TTL_MINUTES: externalConfig.RESERVATION_TTL_MINUTES || 10,
 MAX_TICKETS_PER_ORDER: externalConfig.MAX_TICKETS_PER_ORDER || 10,
 MAX_FREE_TICKETS: externalConfig.MAX_FREE_TICKETS || 1,
 // ----------------------------------------------------------
 // STRIPE & CHECKOUT
 // ----------------------------------------------------------
 SITE_URL: externalConfig.SITE_URL || env.VITE_SITE_URL || 'http://localhost:5173',
 PUBLIC_KEY: externalConfig.PUBLIC_KEY || env.VITE_STRIPE_PUBLIC_KEY || 'pk_test_51Rjrn9Q7rhLBuE2WtlgmxYdM1qYMuku9y7fNTBq5VblSsqzxOJyxeCVrByrnJkzYGbtTUFnlV3JjcaEn3657hm6000X2SBZZ4O',
 STRIPE_ACCOUNT: externalConfig.STRIPE_ACCOUNT || env.VITE_STRIPE_ACCOUNT || 'acct_1SueuhQ7rhbnDgY2',

 // Llave pública de Cloudflare Turnstile. Vacía = sin verificación humana.
 TURNSTILE_SITE_KEY: externalConfig.TURNSTILE_SITE_KEY || env.VITE_TURNSTILE_SITE_KEY || '',

 // ----------------------------------------------------------
 // FEATURE FLAGS
 // ----------------------------------------------------------
 ENABLE_VAULT: false,
 SHOW_PAST_EVENTS: externalConfig.SHOW_PAST_EVENTS || false,

 ROUTE_PAGE: externalConfig.ROUTE_PAGE || 'shop'
} as const;

// Formateadores: delegan al módulo único src/lib/format.ts. Se conservan
// estos nombres porque varias páginas los importan desde aquí.
export { formatMoney } from '@/lib/format'
import { formatMoney as _money, formatDate as _date } from '@/lib/format'

/** Centavos → moneda del proyecto. */
export const formatCurrency = (cents: number, currency?: string): string => _money(cents, currency)

/** sábado, 5 de diciembre de 2026, 20:00 */
export const formatDate = (iso: string): string => _date(iso, 'long')

/** 5 dic 2026 */
export const formatDateShort = (iso: string): string => _date(iso, 'short')

/** Igual que formatDate; antes era otro formato con es-MX fijo y reloj de 12 h. */
export const formatEventDate = (iso: string): string => _date(iso, 'long')
