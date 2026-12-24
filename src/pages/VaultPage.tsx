import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { getMyTickets, type RenewedCode } from '@/services/api'
import { Spinner } from '@/components/ui/Spinner'
import { formatEventDate } from '@/config'
import { pluralTickets } from '@/lib/format'
import { VaultTicketModal } from '@/components/tickets/VaultTicketModal'
import { EventTicketsPanel } from '@/components/tickets/EventTicketsPanel'
import { VaultChatsPanel } from '@/components/tickets/VaultChatsPanel'
import type { EventDataVault } from '@/types'
import '@/styles/account.css'

type Filter = 'ALL' | 'ACTIVE' | 'FINISHED'

const FILTER_LABELS: Record<Filter, string> = {
  ALL: 'Todos',
  ACTIVE: 'Próximos',
  FINISHED: 'Ya pasaron',
}

export default function VaultPage() {
  const navigate = useNavigate()

  const [activeTab, setActiveTab] = useState<'tickets' | 'chats'>('tickets')
  const [events, setEvents] = useState<EventDataVault[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [selectedTicket, setSelectedTicket] = useState<any>(null)
  const [selectedEvent, setSelectedEvent] = useState<any>(null)

  const [transferredTo, setTransferredTo] = useState<string | null>(null)

  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState<Filter>('ALL')

  const loadTickets = async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await getMyTickets()
      setEvents(data?.events || [])
    } catch (err: any) {
      setError(err?.message || 'Revisa tu conexión e intenta de nuevo.')
    } finally {
      setLoading(false)
    }
  }

  /** Aplica un cambio a los boletos y a lo que esté abierto en pantalla. */
  const applyEvents = (next: EventDataVault[], eventId?: string, ticketId?: string) => {
    const ev = next.find((e) => e.event_id === eventId) ?? null
    setEvents(next)
    setSelectedEvent(ev)
    setSelectedTicket((ev?.tickets as any[] | undefined)?.find((t) => t.ticket_id === ticketId) ?? null)
  }

  const handleRenewed = (code: RenewedCode) => {
    applyEvents(
      events.map((ev) => ({
        ...ev,
        tickets: (ev.tickets as any[]).map((t) => (t.ticket_id === code.ticket_id ? { ...t, ...code } : t)),
      })),
      selectedEvent?.event_id,
      code.ticket_id,
    )
  }

  const handleTransferred = (ticketId: string, toEmail: string) => {
    applyEvents(
      events
        .map((ev) => ({ ...ev, tickets: (ev.tickets as any[]).filter((t) => t.ticket_id !== ticketId) }))
        .filter((ev) => ev.tickets.length > 0),
    )
    setTransferredTo(toEmail)
    window.scrollTo({ top: 0 })
  }

  // Si se cortó la conexión al renovar, el código pudo cambiar sin que llegara
  // la respuesta: se vuelve a pedir para no enseñar uno que ya no sirve.
  const refreshOpenTicket = async () => {
    try {
      const data = await getMyTickets()
      applyEvents(data?.events || [], selectedEvent?.event_id, selectedTicket?.ticket_id)
    } catch {
      /* sin conexión: se queda lo que había */
    }
  }

  useEffect(() => {
    // Sin sesión no hay boletos que cargar: directo a iniciar sesión. Antes
    // salía «No se proporcionó un token de acceso (Fan)» con un botón de reintentar.
    let hasToken = false
    try { hasToken = !!localStorage.getItem('MT_FAN_TOKEN') } catch { /* almacenamiento bloqueado */ }
    if (!hasToken) {
      navigate('/auth', { replace: true })
      return
    }
    loadTickets()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const handleLogout = () => {
    try { localStorage.removeItem('MT_FAN_TOKEN') } catch { /* almacenamiento bloqueado */ }
    navigate('/')
  }

  // El filtro siempre corre sobre todos los eventos; nunca bloquea el render.
  const filteredEvents = useMemo(() => {
    const q = search.trim().toLowerCase()
    return events.filter((ev) => {
      const matchSearch =
        !q || ev.event_name.toLowerCase().includes(q) || (ev.venue_name || '').toLowerCase().includes(q)
      const matchFilter =
        filter === 'ALL' ||
        (filter === 'ACTIVE' && ev.status !== 'FINISHED') ||
        (filter === 'FINISHED' && ev.status === 'FINISHED')
      return matchSearch && matchFilter
    })
  }, [events, search, filter])

  const hasActiveFilters = search.trim() !== '' || filter !== 'ALL'
  const clearFilters = () => {
    setSearch('')
    setFilter('ALL')
  }

  const header = (
    <>
      <header className="tk-vault__head">
        <div>
          <h1 className="tk-vault__title">Mis boletos</h1>
          <p className="tk-vault__lead">
            {activeTab === 'tickets'
              ? 'Toca un evento para ver tus boletos con su código QR. El día del evento muéstralo en la entrada.'
              : 'Aquí están tus conversaciones con los organizadores: dudas y solicitudes de reembolso.'}
          </p>
        </div>
        <button type="button" onClick={handleLogout} className="tk-btn tk-btn--ghost tk-btn--sm">
          Cerrar sesión
        </button>
      </header>

      <div className="tk-chips tk-vault__tabs" role="group" aria-label="Qué quieres ver">
        <button
          type="button"
          className="tk-chip"
          aria-pressed={activeTab === 'tickets'}
          onClick={() => setActiveTab('tickets')}
        >
          Mis boletos
        </button>
        <button
          type="button"
          className="tk-chip"
          aria-pressed={activeTab === 'chats'}
          onClick={() => setActiveTab('chats')}
        >
          Mensajes con organizadores
        </button>
      </div>
    </>
  )

  // La pestaña de mensajes no depende de los boletos: se muestra siempre.
  if (activeTab === 'chats') {
    return (
      <div className="tk-vault">
        {header}
        <VaultChatsPanel />
      </div>
    )
  }

  let content: React.ReactNode
  if (loading) {
    content = (
      <div className="tk-vault-loading" role="status">
        <Spinner size={40} />
        <p>Cargando tus boletos…</p>
      </div>
    )
  } else if (error) {
    content = (
      <div className="tk-empty" role="alert">
        <h2>No pudimos cargar tus boletos</h2>
        <p>{error}</p>
        <div className="tk-empty__actions">
          <button type="button" onClick={loadTickets} className="tk-btn tk-btn--primary">
            Intentar de nuevo
          </button>
        </div>
      </div>
    )
  } else if (events.length === 0) {
    content = (
      <div className="tk-empty">
        <h2>Todavía no tienes boletos con este correo</h2>
        <p>
          Si ya compraste, revisa que hayas entrado con el mismo correo que usaste al pagar. Si acabas de pagar,
          espera unos minutos y vuelve a entrar.
        </p>
        <div className="tk-empty__actions">
          <Link to="/" className="tk-btn tk-btn--primary">Ver eventos</Link>
          <button type="button" onClick={handleLogout} className="tk-btn tk-btn--ghost">
            Entrar con otro correo
          </button>
        </div>
      </div>
    )
  } else {
    content = (
      <>
        <div className="tk-vault__tools">
          <div className="tk-field">
            <label htmlFor="vault-search" className="tk-label">Buscar</label>
            <input
              id="vault-search"
              type="search"
              placeholder="Ej. nombre del evento o lugar"
              className="tk-input"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              autoComplete="off"
            />
          </div>
          <div className="tk-chips" role="group" aria-label="Mostrar eventos">
            {(Object.keys(FILTER_LABELS) as Filter[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilter(f)}
                className="tk-chip"
                aria-pressed={filter === f}
              >
                {FILTER_LABELS[f]}
              </button>
            ))}
          </div>
        </div>

        <div className="tk-vault__count" aria-live="polite">
          <span>
            {filteredEvents.length} {filteredEvents.length === 1 ? 'evento' : 'eventos'}
          </span>
          {hasActiveFilters && (
            <button type="button" className="tk-btn tk-btn--link tk-btn--link-tap" onClick={clearFilters}>
              Quitar filtros
            </button>
          )}
        </div>

        {filteredEvents.length === 0 ? (
          <div className="tk-empty">
            <h2>Ningún evento coincide</h2>
            <p>Prueba con otra palabra o quita los filtros.</p>
            <div className="tk-empty__actions">
              <button type="button" className="tk-btn tk-btn--ghost" onClick={clearFilters}>
                Quitar filtros
              </button>
            </div>
          </div>
        ) : (
          <ul className="tk-vault__grid">
            {filteredEvents.map((ev) => {
              const finished = ev.status === 'FINISHED'
              return (
                <li key={ev.event_id}>
                  <button type="button" className="tk-vcard" onClick={() => { setTransferredTo(null); setSelectedEvent(ev) }}>
                    <div className="tk-vcard__img">
                      {ev.poster_image_url && <img src={ev.poster_image_url} alt="" loading="lazy" />}
                      <span className={`tk-badge ${finished ? '' : 'tk-badge--ok'}`}>
                        {finished ? 'Ya pasó' : 'Próximo'}
                      </span>
                    </div>
                    <div className="tk-vcard__body">
                      <p className="tk-vcard__date">{formatEventDate(ev.event_date)}</p>
                      <h2 className="tk-vcard__name">{ev.event_name}</h2>
                      {ev.venue_name && <p className="tk-vcard__venue">{ev.venue_name}</p>}
                      <span className="tk-vcard__cta">
                        <span>Ver mis boletos</span>
                        <span className="tk-num">{pluralTickets(ev.tickets.length)}</span>
                      </span>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        <aside className="tk-vault__hint" aria-labelledby="refund-hint">
          <h2 id="refund-hint">¿Ya no puedes ir o tienes una duda?</h2>
          <p>
            Abre el evento, toca tu boleto y elige <strong>Pedir reembolso</strong> o{' '}
            <strong>Escribir al organizador</strong>. Las respuestas te llegan en{' '}
            <strong>Mensajes con organizadores</strong>.
          </p>
        </aside>
      </>
    )
  }

  return (
    <>
      <div className="tk-vault">
        {header}
        {transferredTo && (
          <div className="tk-alert tk-alert--ok" role="status" style={{ marginBottom: 'var(--sp-4)', overflowWrap: 'anywhere' }}>
            Listo, transferiste tu boleto. Le mandamos el código nuevo a {transferredTo}.
          </div>
        )}
        {content}
      </div>

      <EventTicketsPanel
        event={selectedEvent}
        // Con un boleto abierto encima, Escape cierra solo el boleto.
        onClose={() => {
          if (!selectedTicket) setSelectedEvent(null)
        }}
        onSelectTicket={(ticket: any) => setSelectedTicket(ticket)}
      />

      <VaultTicketModal
        isOpen={!!selectedTicket}
        ticket={selectedTicket}
        event={selectedEvent}
        onClose={() => setSelectedTicket(null)}
        onRenewed={handleRenewed}
        onTransferred={handleTransferred}
        onStale={refreshOpenTicket}
      />
    </>
  )
}
