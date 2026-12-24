/**
 * Carrito multi-evento: cada evento tiene su propio carrito en localStorage.
 *
 * El "evento activo" (el que se ve en el detalle y se paga en el checkout)
 * vive en este contexto y se fija explícitamente con setActiveEvent(). Antes
 * se leía de sessionStorage cada segundo con un setInterval: durante ese
 * segundo el selector de boletos mostraba y modificaba el carrito del evento
 * anterior, y en una pestaña nueva el checkout decía "No tienes boletos"
 * aunque el header contara los del carrito guardado.
 */

import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from 'react'
import type { CartItem, Tier } from '@/types'
import { CONFIG } from '@/config'
import { forgetHold } from '@/lib/holds'
import { releaseHold } from '@/services/api'

type MultiEventCart = Record<string, CartItem[]>

const CART_KEY = 'MT_MULTI_CART'
const ACTIVE_KEY = 'current_event_id'

interface Toast {
  id: number
  message: string
}

interface CartContextValue {
  /** Boletos del evento activo. */
  items: CartItem[]
  totalCents: number
  totalItems: number
  cartMap: MultiEventCart
  activeEventId: string | null
  setActiveEvent: (eventId: string) => void
  toast: Toast | null

  addItem: (
    tier: Tier,
    quantity: number,
    event_id: string,
    project_id: string,
    event_name: string,
    event_poster?: string,
    donationAmount?: number,
    currency?: string,
  ) => void
  removeItem: (tierId: string) => void
  updateQuantity: (tierId: string, quantity: number) => void
  updateDonation: (tierId: string, amount: number) => void
  /** Vacía el carrito del evento activo. */
  clearCart: () => void
  /** Quita el carrito de un evento ya comprado; no suelta los boletos apartados. */
  removeEventCart: (eventId: string) => void
  hideToast: () => void
}

const CartContext = createContext<CartContextValue | null>(null)

/** Precio unitario que se cobra por una línea (donación = monto elegido, mínimo el del tier). */
export function unitPriceOf(item: Pick<CartItem, 'tier' | 'donationAmount'>): number {
  if (item.tier.type === 'FREE') return 0
  if (item.tier.type === 'DONATION') {
    return Math.max(item.donationAmount || 0, item.tier.min_donation_amount || 0)
  }
  return item.tier.price_amount
}

function readCart(): MultiEventCart {
  try {
    const raw = localStorage.getItem(CART_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {}
  } catch {
    // Storage corrupto o bloqueado: arrancamos con carrito vacío en vez de tronar la app.
    return {}
  }
}

function readActiveEvent(cart: MultiEventCart): string | null {
  let stored: string | null = null
  try {
    stored = sessionStorage.getItem(ACTIVE_KEY)
  } catch {
    stored = null
  }
  if (stored) return stored
  // Pestaña nueva: si solo hay un carrito guardado, ese es el activo.
  const withItems = Object.keys(cart).filter((id) => cart[id]?.length)
  return withItems.length === 1 ? withItems[0] : null
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [cartMap, setCartMap] = useState<MultiEventCart>(readCart)
  const [activeEventId, setActiveEventId] = useState<string | null>(() => readActiveEvent(cartMap))
  const [toast, setToast] = useState<Toast | null>(null)

  // Copia sincronizada para validar en los callbacks sin meter efectos dentro
  // de los actualizadores de estado (en StrictMode se ejecutan dos veces).
  const cartRef = useRef(cartMap)
  cartRef.current = cartMap
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(cartMap))
    } catch {
      /* storage lleno o bloqueado: el carrito sigue en memoria */
    }
  }, [cartMap])

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
  }, [])

  const setActiveEvent = useCallback((eventId: string) => {
    setActiveEventId(eventId)
    try {
      sessionStorage.setItem(ACTIVE_KEY, eventId)
    } catch {
      /* sin sessionStorage: queda solo en memoria */
    }
  }, [])

  const showToast = useCallback((message: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast({ id: Date.now(), message })
    if (typeof navigator !== 'undefined' && navigator.vibrate) navigator.vibrate(50)
    toastTimer.current = setTimeout(() => setToast(null), 4000)
  }, [])

  const hideToast = useCallback(() => {
    if (toastTimer.current) clearTimeout(toastTimer.current)
    setToast(null)
  }, [])

  const items = useMemo(() => (activeEventId ? cartMap[activeEventId] || [] : []), [cartMap, activeEventId])
  const totalCents = useMemo(() => items.reduce((sum, i) => sum + unitPriceOf(i) * i.quantity, 0), [items])
  const totalItems = useMemo(() => items.reduce((sum, i) => sum + i.quantity, 0), [items])

  const addItem = useCallback<CartContextValue['addItem']>(
    (tier, quantity, event_id, project_id, event_name, event_poster, donationAmount, currency = CONFIG.CURRENCY) => {
      const currentItems = cartRef.current[event_id] || []
      const existing = currentItems.find((i) => i.tier.id === tier.id)
      const currentTotal = currentItems.reduce((s, i) => s + i.quantity, 0)

      if (currentTotal + quantity > CONFIG.MAX_TICKETS_PER_ORDER) {
        showToast(`Puedes llevar hasta ${CONFIG.MAX_TICKETS_PER_ORDER} boletos por compra.`)
        return
      }

      if (tier.type === 'FREE') {
        const freeCount = currentItems.reduce((s, i) => (i.tier.type === 'FREE' ? s + i.quantity : s), 0)
        if (freeCount + quantity > CONFIG.MAX_FREE_TICKETS) {
          showToast(`Los boletos gratuitos tienen límite de ${CONFIG.MAX_FREE_TICKETS} por persona.`)
          return
        }
      }

      const available = tier.stock_total - tier.stock_sold
      const newQty = Math.min((existing?.quantity || 0) + quantity, CONFIG.MAX_TICKETS_PER_ORDER, available)
      if (newQty <= 0) {
        showToast(`"${tier.name}" está agotado.`)
        return
      }

      void releaseHold(event_id) // cambió la selección: lo apartado antes ya no aplica
      setCartMap((prev) => {
        const list = prev[event_id] || []
        const next = list.some((i) => i.tier.id === tier.id)
          ? list.map((i) =>
              i.tier.id === tier.id
                ? {
                    ...i,
                    tier, // precio y cupo más recientes
                    quantity: newQty,
                    event_name: i.event_name || event_name,
                    event_poster: i.event_poster || event_poster,
                    donationAmount: donationAmount || i.donationAmount,
                  }
                : i,
            )
          : [
              ...list,
              {
                tier,
                quantity: newQty,
                donationAmount: donationAmount || (tier.type === 'DONATION' ? tier.min_donation_amount : 0),
                currency,
                project_id,
                event_id,
                event_name,
                event_poster,
              },
            ]
        return { ...prev, [event_id]: next }
      })
      setActiveEvent(event_id)
    },
    [setActiveEvent, showToast],
  )

  const updateActive = useCallback(
    (fn: (list: CartItem[]) => CartItem[]) => {
      if (!activeEventId) return
      void releaseHold(activeEventId) // cambió la selección: lo apartado antes ya no aplica
      setCartMap((prev) => ({ ...prev, [activeEventId]: fn(prev[activeEventId] || []) }))
    },
    [activeEventId],
  )

  const updateQuantity = useCallback(
    (tierId: string, quantity: number) => {
      updateActive((list) =>
        quantity <= 0
          ? list.filter((i) => i.tier.id !== tierId)
          : list.map((i) =>
              i.tier.id === tierId
                ? {
                    ...i,
                    quantity: Math.min(quantity, i.tier.stock_total - i.tier.stock_sold, CONFIG.MAX_TICKETS_PER_ORDER),
                  }
                : i,
            ),
      )
    },
    [updateActive],
  )

  const updateDonation = useCallback(
    (tierId: string, amount: number) => {
      updateActive((list) =>
        list.map((i) =>
          i.tier.id === tierId ? { ...i, donationAmount: Math.max(amount, i.tier.min_donation_amount) } : i,
        ),
      )
    },
    [updateActive],
  )

  const removeItem = useCallback(
    (tierId: string) => updateActive((list) => list.filter((i) => i.tier.id !== tierId)),
    [updateActive],
  )

  const removeEventCart = useCallback((eventId: string) => {
    forgetHold(eventId)
    setCartMap((prev) => {
      const copy = { ...prev }
      delete copy[eventId]
      return copy
    })
  }, [])

  const clearCart = useCallback(() => {
    if (activeEventId) removeEventCart(activeEventId)
  }, [activeEventId, removeEventCart])

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      totalCents,
      totalItems,
      cartMap,
      activeEventId,
      setActiveEvent,
      toast,
      addItem,
      removeItem,
      updateQuantity,
      updateDonation,
      clearCart,
      removeEventCart,
      hideToast,
    }),
    [items, totalCents, totalItems, cartMap, activeEventId, setActiveEvent, toast, addItem, removeItem,
      updateQuantity, updateDonation, clearCart, removeEventCart, hideToast],
  )

  return (
    <CartContext.Provider value={value}>
      {children}

      <div className="tk-toast-region" role="status" aria-live="polite">
        {toast && (
          <div key={toast.id} className="tk-toast">
            <p className="tk-toast__msg">{toast.message}</p>
            <button type="button" className="tk-toast__close" onClick={hideToast} aria-label="Cerrar aviso">
              ×
            </button>
          </div>
        )}
      </div>
    </CartContext.Provider>
  )
}

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used within CartProvider')
  return ctx
}
