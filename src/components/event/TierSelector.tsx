import { useState } from 'react'
import { useCart } from '@/context/CartContext'
import { CONFIG } from '@/config'
import { formatMoney } from '@/lib/format'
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

  return (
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
              : formatMoney(tier.price_amount, currency)

        return (
          <li key={tier.id} className={`tk-tier ${soldOut ? 'tk-tier--soldout' : ''}`}>
            <div className="tk-tier__main">
              <h3 className="tk-tier__name">{tier.name}</h3>
              <p className="tk-tier__price tk-num">{price}</p>
              {soldOut ? (
                <p className="tk-tier__note tk-tier__note--out">Agotado</p>
              ) : freeFull && qty === 0 ? (
                <p className="tk-tier__note">Límite de {CONFIG.MAX_FREE_TICKETS} por persona</p>
              ) : note ? (
                <p className="tk-tier__note tk-tier__note--low">{note}</p>
              ) : null}
            </div>

            <div className="tk-tier__action">
              {soldOut ? null : qty === 0 ? (
                <button
                  type="button"
                  className="tk-btn tk-btn--ghost tk-tier__add"
                  disabled={cantAdd}
                  onClick={() =>
                    addItem(
                      tier,
                      1,
                      event_id,
                      project_id,
                      event_name,
                      event_poster,
                      isDonation ? tier.min_donation_amount : undefined,
                      currency,
                    )
                  }
                  aria-label={`Agregar ${tier.name}`}
                >
                  Agregar
                </button>
              ) : (
                <div className="tk-stepper" role="group" aria-label={`Cantidad de ${tier.name}`}>
                  <button
                    type="button"
                    onClick={() => updateQuantity(tier.id, qty - 1)}
                    aria-label={qty === 1 ? `Quitar ${tier.name}` : `Uno menos de ${tier.name}`}
                  >
                    −
                  </button>
                  <output className="tk-num" aria-live="polite">{qty}</output>
                  <button
                    type="button"
                    onClick={() => updateQuantity(tier.id, qty + 1)}
                    disabled={qty >= available || cantAdd}
                    aria-label={`Uno más de ${tier.name}`}
                  >
                    +
                  </button>
                </div>
              )}
            </div>

            {isDonation && qty > 0 && (
              <div className="tk-field tk-tier__donation">
                <label htmlFor={`don-${tier.id}`} className="tk-label">
                  Tu donativo por boleto ({currency})
                </label>
                <input
                  id={`don-${tier.id}`}
                  type="number"
                  inputMode="decimal"
                  className="tk-input"
                  min={tier.min_donation_amount / 100}
                  step={1}
                  value={donationValue}
                  onChange={(e) => handleDonationChange(tier, e.target.value)}
                  aria-invalid={donationTooLow}
                  aria-describedby={`don-help-${tier.id}`}
                />
                <p id={`don-help-${tier.id}`} className={donationTooLow ? 'tk-error-text' : 'tk-help'}>
                  El mínimo es {formatMoney(tier.min_donation_amount, currency)}.
                </p>
              </div>
            )}
          </li>
        )
      })}
      {orderFull && (
        <li className="tk-help" role="note">
          Llegaste al máximo de {CONFIG.MAX_TICKETS_PER_ORDER} boletos por compra.
        </li>
      )}
    </ul>
  )
}
