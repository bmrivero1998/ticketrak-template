import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useCart, unitPriceOf } from '@/context/CartContext'
import { releaseHold } from '@/services/api'
import { useDialog } from '@/hooks/useDialog'
import { formatMoney, pluralTickets } from '@/lib/format'

interface Props {
  isOpen: boolean
  onClose: () => void
}

/**
 * Carrito (botón del header): un bloque por evento, porque cada evento se paga
 * por separado. Antes sumaba los donativos con su propia fórmula; ahora usa
 * unitPriceOf, igual que el checkout, para que el total no cambie al pagar.
 */
export function TicketVaultModal({ isOpen, onClose }: Props) {
  const dialogRef = useDialog(isOpen, onClose)
  const { cartMap, setActiveEvent, removeEventCart } = useCart()
  const navigate = useNavigate()
  const [confirming, setConfirming] = useState<string | null>(null)

  if (!isOpen) return null

  const events = Object.entries(cartMap).filter(([, items]) => items.length > 0)

  const handleCheckout = (eventId: string) => {
    setActiveEvent(eventId)
    onClose()
    navigate('/checkout')
  }

  // Antes fijaba este evento como "activo" para poder borrarlo, y el evento
  // que el comprador estaba viendo dejaba de ser el activo.
  const handleRemoveEvent = (eventId: string) => {
    void releaseHold(eventId) // antes de quitarlo: suelta lo que tuviera apartado
    removeEventCart(eventId)
    setConfirming(null)
  }

  return (
    <div className="tk-overlay" onClick={onClose}>
      <div
        className="tk-dialog tk-dialog--wide"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tk-dialog__head">
          <div>
            <h2 id="cart-title" className="tk-dialog__title">Tu carrito</h2>
            {events.length > 1 && (
              <p className="tk-dialog__sub">Cada evento se paga por separado.</p>
            )}
          </div>
          <button type="button" className="tk-close" onClick={onClose} aria-label="Cerrar carrito">
            ×
          </button>
        </div>

        {events.length === 0 ? (
          <div className="tk-empty" style={{ padding: 'var(--sp-5) 0' }}>
            <h3>Tu carrito está vacío</h3>
            <p>Elige un evento y escoge cuántos boletos quieres. Aquí los verás antes de pagar.</p>
            <div className="tk-empty__actions">
              <Link to="/" className="tk-btn tk-btn--primary" onClick={onClose}>
                Ver eventos
              </Link>
            </div>
          </div>
        ) : (
          <ul className="tk-cart">
            {events.map(([eventId, items]) => {
              const total = items.reduce((sum, i) => sum + unitPriceOf(i) * i.quantity, 0)
              const count = items.reduce((sum, i) => sum + i.quantity, 0)
              const currency = items[0]?.currency
              const name = items[0]?.event_name || 'Evento'
              const poster = items[0]?.event_poster

              return (
                <li key={eventId} className="tk-cart__event">
                  <div className="tk-cart__top">
                    {poster && <img src={poster} className="tk-cart__poster" alt="" width={56} height={70} />}
                    <div className="tk-cart__info">
                      <h3 className="tk-cart__name">{name}</h3>
                      <p className="tk-help">{pluralTickets(count)}</p>
                    </div>
                  </div>

                  <ul className="tk-cart__lines">
                    {items.map((item) => {
                      const unit = unitPriceOf(item)
                      return (
                        <li key={item.tier.id}>
                          <span>
                            {item.quantity} × {item.tier.name}
                          </span>
                          <span className="tk-num">{unit === 0 ? 'Gratis' : formatMoney(unit * item.quantity, item.currency)}</span>
                        </li>
                      )
                    })}
                  </ul>

                  <div className="tk-cart__total">
                    <span>
                      Total
                      {total > 0 && <small> · ya incluye cargos</small>}
                    </span>
                    <strong className="tk-num">{total === 0 ? 'Gratis' : formatMoney(total, currency)}</strong>
                  </div>

                  {confirming === eventId ? (
                    <div className="tk-cart__confirm" role="alert">
                      <p>¿Quitar estos boletos del carrito? Tendrás que elegirlos de nuevo.</p>
                      <div className="tk-dialog__actions">
                        <button type="button" className="tk-btn tk-btn--ghost tk-btn--sm" onClick={() => setConfirming(null)}>
                          No, dejarlos
                        </button>
                        <button type="button" className="tk-btn tk-btn--danger tk-btn--sm" onClick={() => handleRemoveEvent(eventId)}>
                          Sí, quitar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="tk-dialog__actions">
                      <button type="button" className="tk-btn tk-btn--primary" onClick={() => handleCheckout(eventId)}>
                        Pagar estos boletos
                      </button>
                      <button type="button" className="tk-btn tk-btn--ghost tk-btn--sm tk-cart__remove" onClick={() => setConfirming(eventId)}>
                        Quitar del carrito
                      </button>
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
