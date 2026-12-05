import { useState } from 'react'
import { useCart, unitPriceOf } from '@/context/CartContext'
import { CONFIG } from '@/config'
import { formatMoney, pluralTickets } from '@/lib/format'
import type { Tier } from '@/types'

interface Props {
  tiers: Tier[]
  currency: string
  event_id: string
  project_id: string
  event_name: string
  event_poster?: string
}

/** Aviso de disponibilidad: solo cuando ayuda a decidir. */
function stockNote(available: number): string | null {
  if (available <= 0) return null
  if (available <= 10) return `Quedan ${available}`
  return null
}

export function TierSelector({ tiers, currency, event_id, project_id, event_name, event_poster }: Props) {
  const { items, totalItems, addItem, updateQuantity, updateDonation } = useCart()
  const [donationInputs, setDonationInputs] = useState<Record<string, string>>({})

  const qtyOf = (tierId: string) => items.find((i) => i.tier.id === tierId)?.quantity ?? 0
  const freeCount = items.reduce((sum, i) => (i.tier.type === 'FREE' ? sum + i.quantity : sum), 0)
  const orderFull = totalItems >= CONFIG.MAX_TICKETS_PER_ORDER

  const handleDonationChange = (tier: Tier, value: string) => {
    setDonationInputs((prev) => ({ ...prev, [tier.id]: value }))
    const n = parseFloat(value)
    if (!Number.isNaN(n) && n > 0) updateDonation(tier.id, Math.round(n * 100))
  }

  const add = (tier: Tier) =>
    addItem(
      tier,
      1,
      event_id,
      project_id,
      event_name,
      event_poster,
      tier.type === 'DONATION' ? tier.min_donation_amount : undefined,
      currency,
    )

  return (
    <>
      <p className="tk-help tk-tiers__intro">
        Usa <strong>+</strong> y <strong>−</strong> para elegir cuántos boletos quieres de cada tipo.
      </p>
      <ul className="tk-tiers">
        {tiers.map((tier) => {
          const qty = qtyOf(tier.id)
          const cartItem = items.find((i) => i.tier.id === tier.id)
          const available = tier.stock_total - tier.stock_sold
          const soldOut = available <= 0
          const isDonation = tier.type === 'DONATION'
          const freeFull = tier.type === 'FREE' && freeCount >= CONFIG.MAX_FREE_TICKETS
          const cantAdd = soldOut || freeFull || orderFull
          const note = stockNote(available)
          const unit = cartItem ? unitPriceOf(cartItem) : 0

          const donationValue =
            donationInputs[tier.id] ??
            String((cartItem?.donationAmount || tier.min_donation_amount) / 100)
          const donationTooLow =
            donationInputs[tier.id] !== undefined && parseFloat(donationInputs[tier.id]) * 100 < tier.min_donation_amount

          const price =
            tier.type === 'FREE'
              ? 'Gratis'
              : isDonation
                ? `Desde ${formatMoney(tier.min_donation_amount, currency)}`
                : `${formatMoney(tier.price_amount, currency)} por boleto`

          return (
            <li key={tier.id} className={`tk-tier ${soldOut ? 'tk-tier--soldout' : ''} ${qty > 0 ? 'tk-tier--picked' : ''}`}>
              <div className="tk-tier__main">
                <h3 className="tk-tier__name" id={`tier-${tier.id}`}>{tier.name}</h3>
                <p className="tk-tier__price tk-num">{price}</p>
                {soldOut ? (
                  <p className="tk-tier__note tk-tier__note--out">Agotado</p>
                ) : freeFull && qty === 0 ? (
                  <p className="tk-tier__note">Límite de {CONFIG.MAX_FREE_TICKETS} gratis por persona</p>
                ) : note ? (
                  <p className="tk-tier__note tk-tier__note--low">{note}</p>
                ) : null}
                {qty > 0 && unit > 0 && (
                  <p className="tk-tier__subtotal tk-num">
                    {qty} × {formatMoney(unit, currency)} = <strong>{formatMoney(unit * qty, currency)}</strong>
                  </p>
                )}
              </div>

              {!soldOut && (
                <div className="tk-tier__action">
                  <div className="tk-stepper" role="group" aria-labelledby={`tier-${tier.id}`}>
                    <button
                      type="button"
                      onClick={() => updateQuantity(tier.id, qty - 1)}
                      disabled={qty === 0}
                      aria-label={qty === 1 ? `Quitar ${tier.name}` : `Uno menos de ${tier.name}`}
                    >
                      −
                    </button>
                    <output className="tk-num" aria-live="polite" aria-label={`${pluralTickets(qty)} de ${tier.name}`}>
                      {qty}
                    </output>
                    <button
                      type="button"
                      onClick={() => (qty === 0 ? add(tier) : updateQuantity(tier.id, qty + 1))}
                      disabled={cantAdd || qty >= available}
                      aria-label={`Uno más de ${tier.name}`}
                    >
                      +
                    </button>
                  </div>
                </div>
              )}

              {isDonation && qty > 0 && (
                <div className="tk-field tk-tier__donation">
                  <label htmlFor={`don-${tier.id}`} className="tk-label">
                    ¿Cuánto quieres donar por boleto? ({currency})
                  </label>
                  <input
                    id={`don-${tier.id}`}
                    type="number"
                    inputMode="decimal"
                    className="tk-input"
                    min={tier.min_donation_amount / 100}
                    step={1}
                    value={donationValue}
                    placeholder={`Ej. ${tier.min_donation_amount / 100}`}
                    onChange={(e) => handleDonationChange(tier, e.target.value)}
                    aria-invalid={donationTooLow}
                    aria-describedby={`don-help-${tier.id}`}
                  />
                  <p id={`don-help-${tier.id}`} className={donationTooLow ? 'tk-error-text' : 'tk-help'}>
                    {donationTooLow
                      ? `El mínimo es ${formatMoney(tier.min_donation_amount, currency)}. Escribe esa cantidad o más.`
                      : `El mínimo es ${formatMoney(tier.min_donation_amount, currency)}.`}
                  </p>
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <p className="tk-help tk-tiers__foot" role="note">
        {orderFull
          ? `Llegaste al máximo de ${CONFIG.MAX_TICKETS_PER_ORDER} boletos por compra.`
          : `Puedes llevar hasta ${CONFIG.MAX_TICKETS_PER_ORDER} boletos por compra.`}{' '}
        Cuando continúes, te apartamos los boletos unos minutos para que nadie más los tome mientras pagas.
      </p>
    </>
  )
}
