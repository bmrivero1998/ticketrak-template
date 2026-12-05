import { formatDateShort } from '@/config'
import { useDialog } from '@/hooks/useDialog'
import { formatMoney } from '@/lib/format'
import { isTicketUsable } from '@/types'

const priceLabel = (t: any): string => (t.tier_type === 'FREE' || !t.amount_paid ? 'Gratis' : formatMoney(t.amount_paid))

export function EventTicketsPanel({ event, onClose, onSelectTicket }: any) {
  const dialogRef = useDialog(Boolean(event), onClose)
  if (!event) return null

  // Antes todo lo que no fuera USED/EXPIRED caía en "Activos" con su QR,
  // incluidos los boletos reembolsados o revocados.
  const active = event.tickets.filter((t: any) => isTicketUsable(t.status))
  const used = event.tickets.filter((t: any) => t.status === 'USED')
  const voided = event.tickets.filter((t: any) => !isTicketUsable(t.status) && t.status !== 'USED')

  const renderGroup = (id: string, title: string, help: string, list: any[], action: string) => {
    if (!list.length) return null
    return (
      <section className="tk-tickets__group" aria-labelledby={id}>
        <h3 id={id}>
          {title} ({list.length})
        </h3>
        <p className="tk-help">{help}</p>
        <ul className="tk-tickets__list">
          {list.map((t: any) => (
            <li key={t.ticket_id}>
              <button type="button" className="tk-ticket-btn" onClick={() => onSelectTicket(t)}>
                <span>
                  {t.tier_name}
                  <small className="tk-num">{priceLabel(t)}</small>
                </span>
                <span className="tk-ticket-btn__go">{action}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    )
  }

  return (
    <div className="tk-overlay tk-overlay--side" onClick={onClose}>
      <div
        className="tk-dialog tk-dialog--side"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-tickets-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="tk-dialog__head">
          <div>
            <h2 id="event-tickets-title" className="tk-dialog__title">{event.event_name}</h2>
            <p className="tk-dialog__sub">
              {[formatDateShort(event.event_date), event.venue_name].filter(Boolean).join(' · ')}
            </p>
          </div>
          <button type="button" onClick={onClose} className="tk-close" aria-label="Cerrar">
            ×
          </button>
        </div>

        {event.poster_image_url && <img src={event.poster_image_url} alt="" className="tk-tickets__poster" />}

        {renderGroup(
          'grp-active',
          'Listos para usar',
          'Toca un boleto para ver su código QR, guardarlo o pedir un reembolso.',
          active,
          'Ver boleto',
        )}
        {renderGroup('grp-used', 'Ya usados', 'Estos boletos ya se registraron en la entrada.', used, 'Ver')}
        {renderGroup(
          'grp-void',
          'Sin validez',
          'Estos boletos se reembolsaron o se cancelaron. Ya no sirven para entrar.',
          voided,
          'Ver',
        )}
      </div>
    </div>
  )
}
