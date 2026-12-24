import { useState } from 'react'
import { setRefundReceived, type RefundRequest } from '@/services/api'
import { Spinner } from '../ui/Spinner'

const METHOD_LABELS: Record<string, string> = {
  gateway: 'por la pasarela de pago',
  cash: 'en efectivo',
  transfer: 'por transferencia',
  other: 'por otro medio',
}

const VERIFICATION_NOTES: Record<string, string> = {
  verified: 'Verificado: la pasarela de pago confirmó el reembolso cuando se registró. Puede tardar unos días en verse, según tu banco.',
  pending: 'En proceso: la pasarela de pago confirmó que el reembolso existe, pero no había terminado cuando se registró.',
  unverified: 'Sin verificar: no lo pudimos comprobar. Es lo que nos dijo el organizador.',
}

interface Props {
  request: RefundRequest
  onChange: (request: RefundRequest) => void
  onOpenChat: () => void
}

/** Reembolso que el organizador ya registró: cuánto, cómo, con qué comprobante, y qué hacer si no llegó. */
export function RefundReceipt({ request, onChange, onOpenChat }: Props) {
  const [isSending, setIsSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const claimed = Boolean(request.not_received_at)
  const amount = ((request.refunded_cents ?? request.amount_requested_cents) / 100).toFixed(2)
  const method = request.refund_method ? ` ${METHOD_LABELS[request.refund_method] ?? ''}` : ''

  const send = async (received: boolean) => {
    setIsSending(true)
    setError(null)
    try {
      onChange(await setRefundReceived(request.id, received))
      if (!received) onOpenChat()
    } catch (err: any) {
      setError(err?.message || 'No pudimos avisarle al organizador. Intenta de nuevo en un momento.')
    } finally {
      setIsSending(false)
    }
  }

  return (
    <>
      <div className={`tk-alert ${claimed ? 'tk-alert--warn' : 'tk-alert--ok'} tk-ticket-note`} role="status">
        <p>
          <strong>
            {claimed
              ? 'Le avisamos al organizador que no te llegó el dinero'
              : `El organizador registró que te devolvió $${amount}${method}`}
          </strong>
        </p>
        {claimed && <p>Había registrado ${amount}{method}. Te responderá en la conversación del reembolso.</p>}
        {request.refund_reference && <p>Comprobante: {request.refund_reference}</p>}
        <p>{VERIFICATION_NOTES[request.refund_verification ?? 'unverified']}</p>
      </div>

      {error && (
        <div className="tk-alert tk-alert--danger" role="alert">
          {error}
        </div>
      )}

      {request.chat_uuid && (
        <button type="button" className="tk-btn tk-btn--ghost tk-btn--sm" onClick={onOpenChat}>
          Ver conversación del reembolso
        </button>
      )}
      <button type="button" className="tk-btn tk-btn--ghost tk-btn--sm" onClick={() => send(claimed)} disabled={isSending}>
        {isSending ? <Spinner size={16} /> : claimed ? 'Ya me llegó el dinero' : 'No me llegó el dinero'}
      </button>
    </>
  )
}
