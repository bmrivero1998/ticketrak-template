import { Link } from 'react-router-dom'
import type { EventSummary } from '@/types'
import { formatDate } from '@/lib/format'

interface Props {
  event: EventSummary
  /** El primer póster visible se carga con prioridad (LCP). */
  priority?: boolean
}

export function EventCard({ event, priority = false }: Props) {
  const place = [event.venue_name, event.city].filter(Boolean).join(' · ')

  return (
    <Link to={`/evento/${event.slug}`} className="tk-card">
      <div className="tk-card__poster">
        <img
          src={event.poster_image_url || 'https://placehold.co/400x500/111/333?text=Evento'}
          alt=""
          loading={priority ? 'eager' : 'lazy'}
          width={400}
          height={500}
        />
      </div>
      <p className="tk-card__date">{formatDate(event.start_date, 'day')}</p>
      <h3 className="tk-card__name">{event.name}</h3>
      {event.artist_name && event.artist_name !== event.name && (
        <p className="tk-card__artist">{event.artist_name}</p>
      )}
      {place && <p className="tk-card__place">{place}</p>}
    </Link>
  )
}
