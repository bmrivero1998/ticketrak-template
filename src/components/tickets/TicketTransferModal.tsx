import { useRef, useState, type FormEvent } from 'react'
import { useDialog } from '@/hooks/useDialog'
import { renewTicketCode, transferTicket, type RenewedCode } from '@/services/api'
import { Spinner } from '../ui/Spinner'

interface Props {
  mode: 'renew' | 'transfer'
  onClose: () => void
  ticketId: string
  eventName: string
  onRenewed: (code: RenewedCode) => void
  onTransferred: (toEmail: string) => void
  /** Falló o no hubo respuesta: el boleto pudo cambiar, hay que volver a pedirlo. */
  onFailed: () => void
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

const DOOR_NOTE =
  'Hazlo antes de llegar al evento: si en la entrada trabajan sin internet, el código nuevo sirve hasta que actualicen su lista.'

/** Renovar el código del boleto o pasarlo a otra persona. En ambos casos el código anterior muere. */
export function TicketTransferModal({ mode, onClose, ticketId, eventName, onRenewed, onTransferred, onFailed }: Props) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [touched, setTouched] = useState(false)
  const [reviewing, setReviewing] = useState(false)
  // Un doble toque en «Continuar» no debe confirmar sin haber leído.
  const reviewingSince = useRef(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const close = () => {
    if (!busy) onClose()
  }
  const dialogRef = useDialog<HTMLFormElement>(true, close)

  const isTransfer = mode === 'transfer'
  const nameError = touched && name.trim().length < 2
  const emailError = touched && !EMAIL_RE.test(email.trim())

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    setError(null)

    if (isTransfer && !reviewing) {
      setTouched(true)
      if (name.trim().length < 2) return document.getElementById('transfer-name')?.focus()
      if (!EMAIL_RE.test(email.trim())) return document.getElementById('transfer-email')?.focus()
      reviewingSince.current = Date.now()
      setReviewing(true)
      return
    }
    if (isTransfer && Date.now() - reviewingSince.current < 600) return

    setBusy(true)
    try {
      if (isTransfer) {
        const { to_email } = await transferTicket(ticketId, { name: name.trim(), email: email.trim() })
        onTransferred(to_email)
      } else {
        onRenewed(await renewTicketCode(ticketId))
      }
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'No pudimos hacer el cambio. Intenta de nuevo.')
      setReviewing(false)
      setBusy(false)
      onFailed()
    }
  }

  return (
    // Con datos escritos, tocar fuera no cierra (se perderían).
    <div className="tk-overlay tk-overlay--top" onClick={isTransfer ? undefined : close}>
      <form
        className="tk-dialog"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="transfer-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        noValidate
      >
        <div className="tk-dialog__head">
          <div>
            <h2 id="transfer-title" className="tk-dialog__title">
              {!isTransfer ? 'Renovar código' : reviewing ? '¿Los datos están bien?' : 'Transferir boleto'}
            </h2>
            <p className="tk-dialog__sub">{eventName}</p>
          </div>
          <button type="button" className="tk-close" onClick={close} aria-label="Cerrar">
            ×
          </button>
        </div>

        {!isTransfer && (
          <div className="tk-ticket-note">
            <p>
              Te damos un código nuevo y <strong>el anterior deja de servir</strong>, también en capturas, en el correo
              y en Google Wallet. Úsalo si alguien más tiene tu código.
            </p>
            <p className="tk-help">{DOOR_NOTE}</p>
          </div>
        )}

        {isTransfer && !reviewing && (
          <>
            <p className="tk-ticket-note">
              El boleto pasa a la otra persona con un código nuevo que le llega por correo. El tuyo deja de servir.
            </p>
            <div className="tk-field">
              <label htmlFor="transfer-name" className="tk-label">Nombre y apellido de quien lo recibe</label>
              <input
                id="transfer-name"
                className="tk-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={60}
                autoComplete="off"
                autoCapitalize="words"
                aria-invalid={nameError}
                aria-describedby={nameError ? 'transfer-name-error' : undefined}
              />
              {nameError && <p id="transfer-name-error" className="tk-error-text">Escribe su nombre y apellido.</p>}
            </div>
            <div className="tk-field">
              <label htmlFor="transfer-email" className="tk-label">Su correo</label>
              <input
                id="transfer-email"
                type="email"
                inputMode="email"
                className="tk-input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                maxLength={254}
                autoComplete="off"
                autoCapitalize="none"
                aria-invalid={emailError}
                aria-describedby={emailError ? 'transfer-email-error' : undefined}
              />
              {emailError && <p id="transfer-email-error" className="tk-error-text">Escribe un correo válido.</p>}
            </div>
            <p className="tk-help">{DOOR_NOTE}</p>
          </>
        )}

        {isTransfer && reviewing && (
          <div className="tk-ticket-note">
            <p style={{ overflowWrap: 'anywhere' }}>
              Tu boleto será de <strong>{name.trim()}</strong>, <strong>{email.trim()}</strong>.
            </p>
            <p>Ya no podrás usarlo ni recuperarlo: solo esa persona podría regresártelo.</p>
          </div>
        )}

        {error && (
          <div className="tk-alert tk-alert--danger" role="alert">
            {error}
          </div>
        )}

        <div className="tk-dialog__actions">
          <button
            type="button"
            className="tk-btn tk-btn--ghost"
            onClick={reviewing ? () => setReviewing(false) : close}
            disabled={busy}
          >
            {reviewing ? 'Corregir' : 'Cancelar'}
          </button>
          <button type="submit" className="tk-btn tk-btn--primary" disabled={busy}>
            {busy ? (
              <>
                <Spinner size={16} /> Un momento…
              </>
            ) : !isTransfer ? (
              'Renovar código'
            ) : reviewing ? (
              'Sí, transferir'
            ) : (
              'Continuar'
            )}
          </button>
        </div>
      </form>
    </div>
  )
}
