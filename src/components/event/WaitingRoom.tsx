import { useEffect, useRef, useState, type ReactNode } from 'react'
import { claimQueue, getQueueProgress, joinQueue, readQueuePass, saveQueuePass } from '@/services/api'

/**
 * Sala de espera: en eventos con mucha demanda, antes de elegir boletos la
 * persona se forma. Mientras espera solo consulta el avance de la fila
 * (cacheado en el servidor); cuando le toca canjea su turno por un pase de
 * 20 minutos y aparece el selector de boletos (children).
 *
 * El turno se guarda en localStorage: recargar la página no hace perder el lugar.
 */

interface Place {
  token: string
  seq: number
}

type Phase =
  | { kind: 'joining' }
  | { kind: 'waiting'; ahead: number; eta: number }
  | { kind: 'admitted' }
  | { kind: 'error'; message: string }

const PLACE_KEY = (eventId: string) => `queue_place:${eventId}`

function readPlace(eventId: string): Place | null {
  try {
    const raw = localStorage.getItem(PLACE_KEY(eventId))
    return raw ? (JSON.parse(raw) as Place) : null
  } catch {
    return null
  }
}

function savePlace(eventId: string, place: Place | null) {
  try {
    if (place) localStorage.setItem(PLACE_KEY(eventId), JSON.stringify(place))
    else localStorage.removeItem(PLACE_KEY(eventId))
  } catch {
    /* sin storage: el lugar dura lo que la pestaña */
  }
}

/** Mientras más lejos, menos seguido se pregunta (con variación para no llegar todos juntos). */
function pollDelay(ahead: number): number {
  const base = ahead > 2000 ? 20_000 : ahead > 300 ? 10_000 : 4_000
  return base + Math.floor(Math.random() * 2_000)
}

const fmt = new Intl.NumberFormat('es-MX')

export function WaitingRoom({ eventId, children }: { eventId: string; children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>(() =>
    readQueuePass(eventId) ? { kind: 'admitted' } : { kind: 'joining' },
  )
  const [retry, setRetry] = useState(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    if (phase.kind === 'admitted' && readQueuePass(eventId)) return
    let cancelled = false
    const later = (fn: () => void, ms: number) => {
      timer.current = setTimeout(() => !cancelled && fn(), ms)
    }

    const claim = async (place: Place) => {
      const res = await claimQueue(eventId, place.token)
      if (cancelled) return
      if (res.enabled === false) return setPhase({ kind: 'admitted' })
      if (res.admitted && res.passToken) {
        saveQueuePass(eventId, res.passToken, res.expiresInMs ?? 20 * 60_000)
        setPhase({ kind: 'admitted' })
        return
      }
      const ahead = res.ahead ?? 1
      setPhase({ kind: 'waiting', ahead, eta: res.etaMinutes ?? 1 })
      later(() => void poll(place), pollDelay(ahead))
    }

    const poll = async (place: Place) => {
      try {
        const p = await getQueueProgress(eventId)
        if (cancelled) return
        if (!p.enabled) return setPhase({ kind: 'admitted' })
        const ahead = Math.max(0, place.seq - (p.admitted ?? 0))
        if (ahead === 0) return void (await claim(place))
        setPhase({ kind: 'waiting', ahead, eta: Math.ceil(ahead / Math.max(1, p.rate ?? 100)) })
        later(() => void poll(place), pollDelay(ahead))
      } catch {
        // Un fallo de red no saca a nadie de la fila: se reintenta.
        later(() => void poll(place), 8_000)
      }
    }

    const start = async () => {
      try {
        let place = readPlace(eventId)
        if (!place) {
          const j = await joinQueue(eventId)
          if (cancelled) return
          if (!j.enabled || !j.placeToken || !j.seq) return setPhase({ kind: 'admitted' })
          place = { token: j.placeToken, seq: j.seq }
          savePlace(eventId, place)
        }
        await claim(place)
      } catch (err) {
        if (cancelled) return
        const message = err instanceof Error ? err.message : ''
        // Turno vencido o inválido: se forma de nuevo.
        if (/no es válido|venció/i.test(message) && readPlace(eventId)) {
          savePlace(eventId, null)
          later(() => setRetry((n) => n + 1), 500)
          return
        }
        setPhase({ kind: 'error', message: 'No pudimos conectarte a la fila. Revisa tu conexión e intenta de nuevo.' })
      }
    }

    void start()
    return () => {
      cancelled = true
      if (timer.current) clearTimeout(timer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eventId, retry])

  if (phase.kind === 'admitted') return <>{children}</>

  return (
    <div className="tk-queue" role="region" aria-labelledby="queue-title">
      <h3 id="queue-title" className="tk-queue__title">Estás en la fila</h3>
      {phase.kind === 'joining' && <p className="tk-queue__lead" role="status">Apartando tu lugar en la fila…</p>}
      {phase.kind === 'waiting' && (
        <>
          <p className="tk-queue__ahead" aria-live="polite">
            <strong className="tk-num">{fmt.format(phase.ahead)}</strong>
            <span>{phase.ahead === 1 ? 'persona adelante' : 'personas adelante'}</span>
          </p>
          <p className="tk-queue__lead">
            {phase.eta <= 1 ? 'Te toca en menos de un minuto.' : `Te toca en unos ${phase.eta} minutos.`}
          </p>
        </>
      )}
      {phase.kind === 'error' ? (
        <>
          <div className="tk-alert tk-alert--danger" role="alert">{phase.message}</div>
          <button
            type="button"
            className="tk-btn tk-btn--ghost tk-queue__retry"
            onClick={() => {
              setPhase({ kind: 'joining' })
              setRetry((n) => n + 1)
            }}
          >
            Intentar de nuevo
          </button>
        </>
      ) : (
        <ul className="tk-next tk-queue__steps">
          <li>Hay mucha gente comprando al mismo tiempo, por eso te formamos en una fila. No necesitas hacer nada.</li>
          <li>Deja esta página abierta. Si la recargas o se cierra, no pierdes tu lugar.</li>
          <li>Cuando te toque, aquí mismo aparecerán los boletos y tendrás 20 minutos para elegirlos.</li>
        </ul>
      )}
    </div>
  )
}
