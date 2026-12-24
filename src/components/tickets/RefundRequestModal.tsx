import { useState, type FormEvent } from 'react'
import { useDialog } from '@/hooks/useDialog'
import { requestTicketRefund } from '@/services/api'
import { Spinner } from '../ui/Spinner'

interface Props {
  isOpen: boolean
  onClose: () => void
  ticketId: string
  eventName: string
  onSubmitted: (chatUuid: string, vendorEmail: string | null) => void
}

/**
 * Solicitud de reembolso del comprador. Ticketrak no devuelve el dinero: la
 * solicitud se registra y abre una conversación con el organizador, que la
 * aprueba y hace la devolución con su propio medio de cobro.
 */
export function RefundRequestModal({ isOpen, onClose, ticketId, eventName, onSubmitted }: Props) {
  const dialogRef = useDialog<HTMLFormElement>(isOpen, onClose)
  const [reason, setReason] = useState('')
  const [touched, setTouched] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!isOpen) return null

  const reasonMissing = touched && !reason.trim()

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setTouched(true)
    if (!reason.trim()) {
      document.getElementById('refund-reason')?.focus()
      return
    }

    setIsSubmitting(true)
    setError(null)

    try {
      const { chat_uuid, vendor_email } = await requestTicketRefund(ticketId, reason.trim())
      setReason('')
      setTouched(false)
      onSubmitted(chat_uuid, vendor_email)
    } catch (err: any) {
      setError(
        err?.message
          ? `${err.message} Intenta de nuevo en un momento.`
          : 'No pudimos enviar tu solicitud. Revisa tu conexión e intenta de nuevo.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="tk-overlay tk-overlay--top" onClick={onClose}>
      <form
        className="tk-dialog"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="refund-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        noValidate
      >
        <div className="tk-dialog__head">
          <div>
            <h2 id="refund-title" className="tk-dialog__title">Pedir reembolso</h2>
            <p className="tk-dialog__sub">{eventName}</p>
          </div>
          <button type="button" className="tk-close" onClick={onClose} aria-label="Cerrar">
            ×
          </button>
        </div>

        <section aria-labelledby="refund-how">
          <h3 id="refund-how" className="tk-label" style={{ margin: '0 0 var(--sp-3)' }}>
            ¿Qué pasa cuando lo pides?
          </h3>
          <ol className="tk-next">
            <li>Le mandamos tu motivo al organizador del evento. Él decide si aprueba el reembolso.</li>
            <li>
              Se abre una conversación con él. La encuentras en <strong>Mis boletos</strong>, en{' '}
              <strong>Mensajes con organizadores</strong>.
            </li>
            <li>
              Si lo aprueba, el organizador te devuelve el dinero. El tiempo en que se refleja depende de él y de tu
              banco. Te avisaremos por qué medio lo hizo y con qué comprobante; si no te llega, podrás reclamarlo desde
              este boleto.
            </li>
          </ol>
        </section>

        <div className="tk-field">
          <label htmlFor="refund-reason" className="tk-label">¿Por qué pides el reembolso?</label>
          <textarea
            id="refund-reason"
            className="tk-input"
            placeholder="Ej. Ya no puedo ir porque cambiaron la fecha y ese día trabajo."
            maxLength={1000}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onBlur={() => setTouched(true)}
            aria-invalid={reasonMissing}
            aria-describedby="refund-reason-help"
            required
          />
          {reasonMissing ? (
            <p id="refund-reason-help" className="tk-error-text">Cuéntale al organizador el motivo para poder enviarla.</p>
          ) : (
            <p id="refund-reason-help" className="tk-help">Con una o dos frases basta.</p>
          )}
        </div>

        {error && (
          <div className="tk-alert tk-alert--danger" role="alert">
            {error}
          </div>
        )}

        <div className="tk-dialog__actions">
          <button type="button" className="tk-btn tk-btn--ghost" onClick={onClose} disabled={isSubmitting}>
            Cancelar
          </button>
          <button type="submit" className="tk-btn tk-btn--primary" disabled={isSubmitting}>
            {isSubmitting ? (
              <>
                <Spinner size={16} /> Enviando…
              </>
            ) : (
              'Enviar solicitud'
            )}
          </button>
        </div>
      </form>
    </div>
  )
}
