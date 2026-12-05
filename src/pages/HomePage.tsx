import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { EventCard } from '@/components/event/EventCard'
import { getMarketplaceEvents } from '@/services/api'
import { CONFIG } from '@/config'
import { formatDate } from '@/lib/format'
import { useDocumentMeta } from '@/hooks/useDocumentMeta'
import type { EventSummary } from '@/types'
import '@/styles/home.css'

const PAGE_SIZE = 24

/**
 * Cartelera.
 *
 * El héroe es el próximo evento real (su póster), no un titular genérico.
 * Antes la portada mostraba cifras fijas ("+100 Eventos, +50 Artistas") que no
 * salían de ningún dato, ignoraba BRAND_TAGLINE y traía 100 eventos de golpe
 * para paginarlos en el navegador: del 101 en adelante no se podían ver.
 */
export default function HomePage() {
  const location = useLocation()
  const ageRejected = Boolean((location.state as { ageRejected?: boolean } | null)?.ageRejected)

  const [events, setEvents] = useState<EventSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  const [search, setSearch] = useState('')
  const [debounced, setDebounced] = useState('')
  const [city, setCity] = useState('')

  useDocumentMeta({
    title: `${CONFIG.BRAND_NAME} · Boletos para eventos`,
    description: CONFIG.BRAND_TAGLINE,
  })

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 350)
    return () => clearTimeout(t)
  }, [search])

  // Primera página (y cada vez que cambia la búsqueda).
  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    getMarketplaceEvents(debounced, PAGE_SIZE, 0)
      .then((data) => {
        if (cancelled) return
        setEvents(data)
        setHasMore(data.length === PAGE_SIZE)
      })
      .catch((err) => {
        if (!cancelled) setError('No pudimos cargar los eventos. Revisa tu conexión e intenta de nuevo.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [debounced, reloadKey])

  const loadMore = async () => {
    if (loadingMore) return
    setLoadingMore(true)
    try {
      const next = await getMarketplaceEvents(debounced, PAGE_SIZE, events.length)
      setEvents((prev) => {
        const seen = new Set(prev.map((e) => e.id))
        return [...prev, ...next.filter((e) => !seen.has(e.id))]
      })
      setHasMore(next.length === PAGE_SIZE)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos cargar más eventos.')
    } finally {
      setLoadingMore(false)
    }
  }

  const cities = useMemo(
    () => [...new Set(events.map((e) => e.city).filter((c): c is string => Boolean(c)))].sort((a, b) => a.localeCompare(b)),
    [events],
  )

  const visible = useMemo(() => {
    const list = city ? events.filter((e) => e.city === city) : events
    return [...list].sort((a, b) => Date.parse(a.start_date) - Date.parse(b.start_date))
  }, [events, city])

  const filtering = Boolean(debounced || city)
  const featured = !filtering ? visible[0] : undefined
  const rest = featured ? visible.slice(1) : visible

  return (
    <div className="tk-home">
      {ageRejected && (
        <div className="tk-alert tk-alert--warn" role="status">
          Para comprar boletos de estos eventos necesitas ser mayor de edad.
        </div>
      )}

      <header className="tk-home__head">
        <h1 className="tk-home__title">{CONFIG.BRAND_TAGLINE}</h1>
        <form className="tk-home__filters" role="search" onSubmit={(e) => e.preventDefault()}>
          <div className="tk-home__field">
            <label htmlFor="search" className="tk-label">Buscar eventos</label>
            <input
              id="search"
              type="search"
              className="tk-input"
              placeholder="Ej. nombre del artista, evento o lugar"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              autoComplete="off"
            />
          </div>
          {cities.length > 1 && (
            <div className="tk-home__field">
              <label htmlFor="city" className="tk-label">Ciudad</label>
              <select id="city" className="tk-input" value={city} onChange={(e) => setCity(e.target.value)}>
                <option value="">Todas las ciudades</option>
                {cities.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          )}
        </form>
      </header>

      {loading ? (
        <div className="tk-home__grid" aria-hidden="true">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="tk-skeleton" style={{ aspectRatio: '4 / 5' }} />
          ))}
        </div>
      ) : error && events.length === 0 ? (
        <div className="tk-home__empty">
          <p>{error}</p>
          <button type="button" className="tk-btn tk-btn--primary" onClick={() => setReloadKey((k) => k + 1)}>
            Intentar de nuevo
          </button>
        </div>
      ) : visible.length === 0 ? (
        <div className="tk-home__empty">
          <p>{filtering ? 'Ningún evento coincide con tu búsqueda.' : 'Todavía no hay eventos a la venta.'}</p>
          {filtering && (
            <button type="button" className="tk-btn tk-btn--ghost" onClick={() => { setSearch(''); setCity('') }}>
              Ver todos los eventos
            </button>
          )}
        </div>
      ) : (
        <>
          {featured && (
            <Link to={`/evento/${featured.slug}`} className="tk-feature" aria-labelledby="feature-name">
              <img
                className="tk-feature__poster"
                src={featured.poster_image_url || 'https://placehold.co/1200x800/111/333?text=Evento'}
                alt=""
                fetchPriority="high"
              />
              <div className="tk-feature__text">
                <p className="tk-feature__when">Próximo · {formatDate(featured.start_date, 'day')}</p>
                <h2 id="feature-name" className="tk-feature__name">{featured.name}</h2>
                <p className="tk-feature__place">{[featured.venue_name, featured.city].filter(Boolean).join(', ')}</p>
                <span className="tk-btn tk-btn--primary tk-feature__cta">Ver boletos</span>
              </div>
            </Link>
          )}

          {rest.length > 0 && (
            <section aria-label={featured ? 'Más eventos' : 'Eventos'}>
              {featured && <h2 className="tk-home__section">Más fechas</h2>}
              <div className="tk-home__grid">
                {rest.map((event, i) => (
                  <EventCard key={event.id} event={event} priority={!featured && i < 2} />
                ))}
              </div>
            </section>
          )}

          {hasMore && !city && (
            <div className="tk-home__more">
              <button type="button" className="tk-btn tk-btn--ghost" onClick={loadMore} disabled={loadingMore}>
                {loadingMore ? 'Cargando…' : 'Ver más eventos'}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
