import { useCallback, useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import DOMPurify from 'dompurify'
import { Spinner } from '@/components/ui/Spinner'
import { TierSelector } from '@/components/event/TierSelector'
import { WaitingRoom } from '@/components/event/WaitingRoom'
import { useFetch } from '@/hooks/useFetch'
import { getEventBySlug, getEventTiers } from '@/services/api'
import { CONFIG } from '@/config'
import { formatDate, formatMoney, pluralTickets } from '@/lib/format'
import { useCart } from '@/context/CartContext'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import '@/styles/event.css'

// Evita reverse-tabnabbing en links inyectados vía HTML del backend
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    node.setAttribute('target', '_blank')
    node.setAttribute('rel', 'noopener noreferrer')
  }
})

const ALLOWED = {
  ALLOWED_TAGS: ['p', 'br', 'b', 'strong', 'i', 'em', 'u', 'ul', 'ol', 'li', 'a', 'span'],
  ALLOWED_ATTR: ['href', 'target', 'rel'],
}

export default function EventDetailPage() {
  const { slug } = useParams<{ slug: string }>()
  const navigate = useNavigate()
  const { totalItems, totalCents, items, setActiveEvent } = useCart()
  const [shareNote, setShareNote] = useState<string | null>(null)

  const eventFetcher = useCallback(() => getEventBySlug(slug!), [slug])
  const { data: event, loading: loadingEvent, error: eventError } = useFetch(eventFetcher, [slug])

  const tiersFetcher = useCallback(() => (event?.id ? getEventTiers(event.id) : Promise.resolve([])), [event?.id])
  const { data: tiers, loading: loadingTiers, error: tiersError } = useFetch(tiersFetcher, [event?.id])

  // El carrito activo es el de este evento.
  useEffect(() => {
    if (event?.id) setActiveEvent(event.id)
  }, [event?.id, setActiveEvent])

  useDocumentMeta(
    event
      ? {
          title: `${event.name} · ${CONFIG.BRAND_NAME}`,
          description: [formatDate(event.start_date), event.venue_name, event.city].filter(Boolean).join(', '),
          image: event.poster_image_url,
        }
      : null,
  )

  if (loadingEvent) {
    return (
      <div className="tk-event-loading" role="status">
        <Spinner size={48} />
        <span className="tk-visually-hidden">Cargando evento…</span>
      </div>
    )
  }

  if (eventError || !event) {
    return (
      <div className="tk-event-missing">
        <h1>No encontramos este evento</h1>
        <p>Puede que el enlace esté mal escrito o que el evento ya no esté a la venta.</p>
        <Link to="/" className="tk-btn tk-btn--primary">Ver cartelera</Link>
      </div>
    )
  }

  // Enlace para compartir: lo sirve el backend con Open Graph del evento
  // (WhatsApp y redes no ejecutan JS) y redirige a esta misma página.
  const shareUrl = `${CONFIG.API_URL}/tr/ticketplace/share/${encodeURIComponent(event.slug)}`
  const handleShare = async () => {
    try {
      if (navigator.share) {
        await navigator.share({ title: event.name, url: shareUrl })
        return
      }
      await navigator.clipboard.writeText(shareUrl)
      setShareNote('Enlace copiado.')
    } catch (err) {
      // Cancelar el menú de compartir no es un error.
      if ((err as DOMException)?.name !== 'AbortError') setShareNote('No se pudo copiar el enlace.')
    }
    setTimeout(() => setShareNote(null), 3000)
  }

  // Mientras llegan los tiers de este evento, no mostrar los del anterior.
  const eventTiers = (tiers || []).filter((t) => !t.event_id || t.event_id === event.id)
  const currency = event.currency || CONFIG.CURRENCY
  const place = [event.venue_name, event.location_address].filter(Boolean).join(', ')
  const mapsQuery = encodeURIComponent(event.address || place)
  const showBar = totalItems > 0 && items[0]?.event_id === event.id

  return (
    <article className={`tk-event ${showBar ? 'tk-event--with-bar' : ''}`}>
      <header className="tk-event__hero">
        <Link to="/" className="tk-event__back">Ver todos los eventos</Link>
        <img
          className="tk-event__poster"
          src={event.poster_image_url || 'https://placehold.co/1200x800/111/333?text=Evento'}
          alt={`Póster de ${event.name}`}
          fetchPriority="high"
        />
        <div className="tk-event__hero-text">
          {event.artist_name && event.artist_name !== event.name && (
            <p className="tk-event__artist">{event.artist_name}</p>
          )}
          <h1 className="tk-event__title">{event.name}</h1>
          <div className="tk-event__share">
            <button type="button" className="tk-btn tk-btn--ghost tk-event__share-btn" onClick={handleShare}>
              Compartir evento
            </button>
            <span className="tk-help" role="status" aria-live="polite">{shareNote}</span>
          </div>
        </div>
      </header>

      <div className="tk-event__body">
        <div className="tk-event__info">
          <dl className="tk-event__facts">
            <div>
              <dt>Fecha</dt>
              <dd>{formatDate(event.start_date)}</dd>
            </div>
            <div>
              <dt>Lugar</dt>
              <dd>
                {place || 'Por confirmar'}
                {place && (
                  <a
                    className="tk-event__map"
                    href={`https://www.google.com/maps/search/?api=1&query=${mapsQuery}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Ver en el mapa
                  </a>
                )}
              </dd>
            </div>
          </dl>

          {event.description && (
            <section className="tk-event__desc" aria-label="Descripción del evento">
              <div dangerouslySetInnerHTML={{ __html: DOMPurify.sanitize(event.description, ALLOWED) }} />
            </section>
          )}
        </div>

        <aside className="tk-event__tickets" aria-labelledby="tickets-title">
          <h2 id="tickets-title" className="tk-event__tickets-title">Elige tus boletos</h2>
          {loadingTiers ? (
            <div className="tk-event__tickets-skeleton" aria-hidden="true">
              <div className="tk-skeleton" style={{ height: 96 }} />
              <div className="tk-skeleton" style={{ height: 96 }} />
            </div>
          ) : tiersError ? (
            <div className="tk-event__tickets-error">
              <div className="tk-alert tk-alert--danger" role="alert">
                No pudimos cargar los boletos. Revisa tu conexión e intenta de nuevo.
              </div>
              <button type="button" className="tk-btn tk-btn--ghost" onClick={() => window.location.reload()}>
                Intentar de nuevo
              </button>
            </div>
          ) : eventTiers.length === 0 ? (
            <p className="tk-help">Este evento todavía no tiene boletos a la venta. Vuelve pronto.</p>
          ) : (
            <QueueGate enabled={Number(event.waiting_room_enabled) === 1} eventId={event.id}>
              <TierSelector
                tiers={eventTiers}
                currency={currency}
                event_id={event.id}
                project_id={event.project_id}
                event_name={event.name}
                event_poster={event.poster_image_url}
              />
            </QueueGate>
          )}
        </aside>
      </div>

      {showBar && (
        <div className="tk-buybar" role="region" aria-label="Tu selección">
          <div className="tk-buybar__inner">
            <div className="tk-buybar__sum">
              <strong className="tk-num">{pluralTickets(totalItems)}</strong>
              <span className="tk-buybar__total tk-num">
                {totalCents === 0 ? 'Gratis' : `Total ${formatMoney(totalCents, currency)}`}
              </span>
              {totalCents > 0 && <span className="tk-buybar__note">Ya incluye impuestos y cargos</span>}
            </div>
            <button type="button" className="tk-btn tk-btn--primary" onClick={() => navigate('/checkout')}>
              Continuar
            </button>
          </div>
        </div>
      )}
    </article>
  )
}

/** Con sala de espera activa, el selector de boletos aparece cuando a la persona le toca. */
function QueueGate({ enabled, eventId, children }: { enabled: boolean; eventId: string; children: React.ReactNode }) {
  return enabled ? <WaitingRoom eventId={eventId}>{children}</WaitingRoom> : <>{children}</>
}
