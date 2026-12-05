import { useEffect, useState, type FormEvent } from 'react'
import { useCart, unitPriceOf } from '@/context/CartContext'
import { formatMoney, pluralTickets } from '@/lib/format'
import type { CouponPreviewResponse } from '@/types'
import { holdSentence, parseServerDate } from '@/lib/checkout'

/**
 * Resumen del pedido con forma de talón de boleto: datos del evento arriba,
 * perforación, y abajo el cupón, el total y el tiempo de apartado.
 */
interface CartSummaryProps {
  currency: string
  /** Se puede quitar boletos solo mientras no exista un apartado. */
  editable: boolean
  /** Cupón: solo se muestra cuando ya tenemos el correo del comprador. */
  couponEnabled: boolean
  couponBusy: boolean
  appliedCoupon: CouponPreviewResponse | null
  couponMessage: string | null
  onApplyCoupon: (code: string) => void
  /** Fin del apartado (UTC del servidor). */
  expiresAt: string | null
  onExpire: () => void
}

export function CartSummary({
  currency,
  editable,
  couponEnabled,
  couponBusy,
  appliedCoupon,
  couponMessage,
  onApplyCoupon,
  expiresAt,
  onExpire,
}: CartSummaryProps) {
  const { items, totalCents, totalItems, removeItem } = useCart()
  const [code, setCode] = useState('')

  const discountCents = appliedCoupon?.applied ? Math.min(appliedCoupon.discountCents || 0, totalCents) : 0
  const finalCents = Math.max(totalCents - discountCents, 0)
  const event = items[0]

  const submitCoupon = (e: FormEvent) => {
    e.preventDefault()
    if (code.trim()) onApplyCoupon(code.trim())
  }

  useEffect(() => {
    if (appliedCoupon?.applied) setCode('')
  }, [appliedCoupon])

  return (
    <section className="tk-stub" aria-labelledby="stub-title">
      <div className="tk-stub__top">
        {event?.event_poster && (
          <img className="tk-stub__poster" src={event.event_poster} alt="" width={64} height={80} />
        )}
        <div className="tk-stub__event">
          <p className="tk-stub__kicker">Tu pedido</p>
          <h2 id="stub-title" className="tk-stub__name">{event?.event_name || 'Tu pedido'}</h2>
          <p className="tk-stub__count">{pluralTickets(totalItems)}</p>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="tk-stub__empty">Todavía no elegiste boletos. Vuelve al evento para elegirlos.</p>
      ) : (
        <ul className="tk-stub__lines">
          {items.map((item) => {
            const unit = unitPriceOf(item)
            return (
              <li key={item.tier.id} className="tk-stub__line">
                <span className="tk-stub__qty tk-num">{item.quantity}×</span>
                <span className="tk-stub__tier">
                  {item.tier.name}
                  <small>
                    {item.tier.type === 'FREE'
                      ? 'Gratis'
                      : item.tier.type === 'DONATION'
                        ? `Donación de ${formatMoney(unit, currency)}`
                        : `${formatMoney(unit, currency)} c/u`}
                  </small>
                </span>
                <span className="tk-stub__amount tk-num">
                  {unit === 0 ? 'Gratis' : formatMoney(unit * item.quantity, currency)}
                </span>
                {editable && (
                  <button
                    type="button"
                    className="tk-stub__remove"
                    onClick={() => removeItem(item.tier.id)}
                    aria-label={`Quitar ${item.tier.name} del pedido`}
                    title="Quitar del pedido"
                  >
                    ×
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      <div className="tk-stub__perf" aria-hidden="true" />

      <div className="tk-stub__bottom">
        {couponEnabled && totalCents > 0 && (
          <form className="tk-stub__coupon" onSubmit={submitCoupon}>
            <label htmlFor="coupon" className="tk-label">
              ¿Tienes un código de descuento? <span className="tk-optional">(opcional)</span>
            </label>
            <div className="tk-stub__coupon-row">
              <input
                id="coupon"
                className="tk-input"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                autoComplete="off"
                spellCheck={false}
                placeholder="Ej. AMIGOS10"
                disabled={couponBusy}
                aria-describedby="coupon-status"
              />
              <button type="submit" className="tk-btn tk-btn--ghost" disabled={couponBusy || !code.trim()}>
                {couponBusy ? 'Revisando…' : 'Aplicar código'}
              </button>
            </div>
            <p id="coupon-status" className="tk-help" aria-live="polite">
              {couponMessage
                ? couponMessage
                : appliedCoupon?.applied
                  ? `${appliedCoupon.code ? `Cupón ${appliedCoupon.code}` : 'Descuento automático'} aplicado.`
                  : ''}
            </p>
          </form>
        )}

        <dl className="tk-stub__totals">
          {discountCents > 0 && (
            <>
              <dt>Boletos</dt>
              <dd className="tk-num">{formatMoney(totalCents, currency)}</dd>
              <dt>Descuento</dt>
              <dd className="tk-num tk-stub__discount">−{formatMoney(discountCents, currency)}</dd>
            </>
          )}
          <dt className="tk-stub__total-label">Total a pagar</dt>
          <dd className="tk-stub__total tk-num">{finalCents === 0 ? 'Gratis' : formatMoney(finalCents, currency)}</dd>
        </dl>
        {finalCents > 0 && (
          <p className="tk-help">
            Este es el total final: ya incluye impuestos y cargos por servicio. No se cobra nada extra al pagar.
          </p>
        )}

        {expiresAt && <HoldCountdown expiresAt={expiresAt} onExpire={onExpire} />}
      </div>
    </section>
  )
}

function HoldCountdown({ expiresAt, onExpire }: { expiresAt: string; onExpire: () => void }) {
  const end = parseServerDate(expiresAt)
  const [left, setLeft] = useState(() => Math.max(0, Math.floor((end - Date.now()) / 1000)))

  useEffect(() => {
    let fired = false
    const tick = () => {
      const s = Math.max(0, Math.floor((end - Date.now()) / 1000))
      setLeft(s)
      if (s === 0 && !fired) {
        fired = true
        onExpire()
      }
    }
    tick()
    const id = setInterval(tick, 1000)
    return () => clearInterval(id)
    // onExpire puede cambiar de identidad entre renders; el intervalo solo depende del fin.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [end])

  if (Number.isNaN(end)) return null
  const mm = String(Math.floor(left / 60)).padStart(2, '0')
  const ss = String(left % 60).padStart(2, '0')
  const urgent = left <= 120
  // La frase cambia una vez por minuto: es lo que se anuncia al lector de pantalla.
  const sentence = holdSentence(left)

  return (
    <div className={`tk-hold ${urgent ? 'tk-hold--urgent' : ''}`}>
      <div className="tk-hold__row">
        <strong className="tk-hold__sentence" aria-live="polite">{sentence}</strong>
        <span className="tk-hold__clock tk-num" aria-hidden="true">{mm}:{ss}</span>
      </div>
      <p className="tk-hold__help">
        Apartamos tus boletos para que nadie más los compre. Si no terminas a tiempo, vuelven a la venta y puedes
        apartarlos de nuevo.
      </p>
    </div>
  )
}
