import { useEffect, useRef, useState } from 'react'
import { useDialog } from '@/hooks/useDialog'
import html2canvas from 'html2canvas'
import { getTicketGoogleWallet, getTicketRefundRequest, startVendorChat, type RefundRequest, type RenewedCode } from '@/services/api'
import { Spinner } from '../ui/Spinner'
import { isTicketUsable, type EventDataVault, type TicketVault } from '@/types'
import { TicketView } from './TicketView'
import { VendorChatModal } from './VendorChatModal'
import { RefundRequestModal } from './RefundRequestModal'
import { TicketTransferModal } from './TicketTransferModal'
import { RefundReceipt } from './RefundReceipt'

interface Props {
  isOpen: boolean
  onClose: () => void
  ticket: TicketVault
  event: EventDataVault
  onRenewed: (code: RenewedCode) => void
  onTransferred: (ticketId: string, toEmail: string) => void
  /** Volver a pedir los boletos: el que se ve pudo haber cambiado. */
  onStale: () => void
}

const ACTIVE_REFUND_STATUSES = ['PENDING', 'IN_REVIEW', 'APPROVED']

const refundStatusLabels: Record<string, string> = {
  PENDING: 'Pediste un reembolso',
  IN_REVIEW: 'El organizador está revisando tu reembolso',
  APPROVED: 'Tu reembolso fue aprobado',
}

/** Qué significa cada estado para el comprador y qué sigue. */
const REFUND_NOTES: Record<string, string> = {
  PENDING: 'El organizador todavía no la revisa. Te responderá en la conversación del reembolso.',
  IN_REVIEW: 'Te avisará su decisión en la conversación del reembolso.',
  APPROVED:
    'El organizador te devolverá el dinero. El tiempo en que se refleja depende de él y de tu banco; si tienes dudas, escríbele en la conversación.',
}

export function VaultTicketModal({ isOpen, onClose, ticket, event, onRenewed, onTransferred, onStale }: Props) {
  const exportRef = useRef<HTMLDivElement>(null)

  const [isProcessing, setIsProcessing] = useState(false)
  const [isAddingWallet, setIsAddingWallet] = useState(false)
  const [isOpeningChat, setIsOpeningChat] = useState(false)
  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false)
  const [activeChat, setActiveChat] = useState<{ uuid: string; vendorEmail: string | null } | null>(null)
  const [codeModal, setCodeModal] = useState<'renew' | 'transfer' | null>(null)
  const [renewed, setRenewed] = useState(false)
  // Con el reembolso o el chat abiertos encima, Escape cierra solo esos.
  const dialogRef = useDialog(isOpen && Boolean(ticket), isRefundModalOpen || activeChat || codeModal ? undefined : onClose)
  const [existingRefundRequest, setExistingRefundRequest] = useState<RefundRequest | null>(null)
  const [doneRefund, setDoneRefund] = useState<RefundRequest | null>(null)
  const [isCheckingRefundStatus, setIsCheckingRefundStatus] = useState(true)
  const [notice, setNotice] = useState<string | null>(null)
  const [refundSent, setRefundSent] = useState(false)

  useEffect(() => {
    if (!isOpen || !ticket) return

    let cancelled = false
    setIsCheckingRefundStatus(true)
    setNotice(null)
    setRefundSent(false)
    setCodeModal(null)
    setRenewed(false)
    setDoneRefund(null)

    getTicketRefundRequest(ticket.ticket_id)
      .then((request) => {
        if (cancelled) return
        setDoneRefund(request?.status === 'REFUNDED' ? request : null)
        setExistingRefundRequest(
          request && ACTIVE_REFUND_STATUSES.includes(request.status) ? request : null,
        )
      })
      .catch((err) => console.error('Error consultando estado de reembolso:', err))
      .finally(() => {
        if (!cancelled) setIsCheckingRefundStatus(false)
      })

    return () => {
      cancelled = true
    }
  }, [isOpen, ticket?.ticket_id])

  if (!isOpen || !ticket || !event) return null

  const canRequestRefund = ticket.status === 'ACTIVE'
  const canChangeCode =
    ticket.status === 'ACTIVE' &&
    ticket.entry_code !== undefined &&
    !['FINISHED', 'CANCELLED'].includes(event.status) &&
    !isCheckingRefundStatus &&
    !existingRefundRequest

  const handleOpenExistingRefundChat = () => {
    if (existingRefundRequest?.chat_uuid) {
      setActiveChat({ uuid: existingRefundRequest.chat_uuid, vendorEmail: null })
    }
  }

  const handleOpenVendorChat = async () => {
    try {
      setIsOpeningChat(true)
      setNotice(null)
      const { chat_uuid, vendor_email } = await startVendorChat(ticket.ticket_id)
      setActiveChat({ uuid: chat_uuid, vendorEmail: vendor_email })
    } catch (err: any) {
      setNotice(err?.message || 'No pudimos abrir el chat con el organizador. Intenta de nuevo en un momento.')
    } finally {
      setIsOpeningChat(false)
    }
  }

  // 🧠 CAPTURA LIMPIA (SIN GLITCH)
  const generateImage = async () => {
    if (!exportRef.current) return null

    setIsProcessing(true)
    setNotice(null)

    try {
      const canvas = await html2canvas(exportRef.current, {
        scale: 2,
        backgroundColor: '#000',
        useCORS: true,
      })

      return canvas
    } catch (error) {
      console.error(error)
      setNotice('No pudimos crear la imagen del boleto. Intenta de nuevo o toma una captura de pantalla.')
      return null
    } finally {
      setIsProcessing(false)
    }
  }

  const handleDownload = async () => {
    const canvas = await generateImage()
    if (!canvas) return

    const link = document.createElement('a')
    link.download = `Ticket_${event.event_name}.jpg`
    link.href = canvas.toDataURL('image/jpeg', 0.95)
    link.click()
  }

  const handleShare = async () => {
    const canvas = await generateImage()
    if (!canvas) return

    canvas.toBlob(async (blob) => {
      if (!blob) return

      const file = new File([blob], 'ticket.jpg', { type: 'image/jpeg' })

      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        // Cerrar el menú de compartir no es un error.
        await navigator.share({ files: [file] }).catch(() => undefined)
      } else {
        handleDownload()
      }
    })
  }

  const handleGoogleWallet = async () => {
    try {
      setIsAddingWallet(true)
      setNotice(null)
      const res = await getTicketGoogleWallet(ticket.ticket_id)
      if (res.url) window.open(res.url, '_blank', 'noopener')
      else setNotice('Google Wallet no está disponible para este boleto. Puedes descargar la imagen en su lugar.')
    } catch (err) {
      setNotice(
        err instanceof Error && err.message
          ? err.message
          : 'Google Wallet no está disponible para este boleto. Puedes descargar la imagen en su lugar.',
      )
    } finally {
      setIsAddingWallet(false)
    }
  }

  const refundNote = existingRefundRequest ? REFUND_NOTES[existingRefundRequest.status] : null

  return (
    <>
      {/* Copia fuera de pantalla para exportar la imagen del boleto. */}
      <div style={{ position: 'fixed', top: '-9999px', left: 0 }} aria-hidden="true">
        <TicketView refProp={exportRef} ticket={ticket} event={event} clean />
      </div>

      <div className="tk-overlay" onClick={onClose}>
        <div
          className="tk-dialog tk-ticket-modal"
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-label={`Boleto ${ticket.tier_name} de ${event.event_name}`}
          onClick={(e) => e.stopPropagation()}
        >
          <button type="button" className="tk-close tk-ticket-modal__close" onClick={onClose} aria-label="Cerrar boleto">
            ×
          </button>

          <div className="tk-ticket-paper">
            <div className="tk-ticket-paper__main">
              <TicketView ticket={ticket} event={event} />
            </div>
            <div className="tk-ticket-paper__stub">
              <div>
                Folio del boleto
                <strong className="tk-num">{ticket.entry_code ? ticket.entry_code.toUpperCase() : ticket.ticket_id}</strong>
              </div>
              <div style={{ textAlign: 'right' }}>
                Muéstralo en
                <strong>la entrada</strong>
              </div>
            </div>
          </div>

          {!isTicketUsable(ticket.status) && (
            <div className="tk-alert tk-alert--warn" role="note">
              {ticket.status === 'USED'
                ? 'Este boleto ya se usó para entrar.'
                : 'Este boleto ya no es válido: se reembolsó o se canceló.'}
            </div>
          )}

          {refundSent && (
            <div className="tk-alert tk-alert--ok" role="status">
              Enviamos tu solicitud de reembolso al organizador. Te responderá en la conversación del reembolso.
            </div>
          )}

          {renewed && (
            <div className="tk-alert tk-alert--ok" role="status">
              Este es tu código nuevo. El anterior ya no sirve.
            </div>
          )}

          {notice && (
            <div className="tk-alert tk-alert--danger" role="alert">
              {notice}
            </div>
          )}

          <div className="tk-ticket-actions">
            {canChangeCode && (
              <>
                <p className="tk-help" style={{ margin: 0 }}>
                  No compartas la captura de tu código: solo entra la primera persona que lo use. Para pasarle el boleto
                  a alguien, usa <strong>Transferir boleto</strong>.
                </p>
                <div className="tk-ticket-actions__row">
                  <button type="button" className="tk-btn tk-btn--ghost tk-btn--sm" onClick={() => setCodeModal('transfer')}>
                    Transferir boleto
                  </button>
                  <button type="button" className="tk-btn tk-btn--ghost tk-btn--sm" onClick={() => setCodeModal('renew')}>
                    Renovar código
                  </button>
                </div>
              </>
            )}
            <button type="button" className="tk-btn tk-btn--primary" onClick={handleGoogleWallet} disabled={isAddingWallet}>
              {isAddingWallet ? <Spinner size={18} /> : 'Guardar en Google Wallet'}
            </button>

            <div className="tk-ticket-actions__row">
              <button type="button" className="tk-btn tk-btn--ghost tk-btn--sm" onClick={handleDownload} disabled={isProcessing}>
                {isProcessing ? <Spinner size={16} /> : 'Descargar imagen'}
              </button>
              <button type="button" className="tk-btn tk-btn--ghost tk-btn--sm" onClick={handleShare} disabled={isProcessing}>
                Compartir
              </button>
            </div>

            <button type="button" className="tk-btn tk-btn--ghost tk-btn--sm" onClick={handleOpenVendorChat} disabled={isOpeningChat}>
              {isOpeningChat ? <Spinner size={16} /> : 'Escribir al organizador'}
            </button>

            {doneRefund && (
              <RefundReceipt
                request={doneRefund}
                onChange={setDoneRefund}
                onOpenChat={() => doneRefund.chat_uuid && setActiveChat({ uuid: doneRefund.chat_uuid, vendorEmail: null })}
              />
            )}
            {canRequestRefund && !isCheckingRefundStatus && existingRefundRequest && (
              <div className="tk-alert tk-alert--warn tk-ticket-note" role="status">
                <div>
                  <p>
                    <strong>{refundStatusLabels[existingRefundRequest.status] || 'Reembolso en curso'}</strong>
                  </p>
                  {refundNote && <p>{refundNote}</p>}
                </div>
              </div>
            )}
            {canRequestRefund && !isCheckingRefundStatus && existingRefundRequest?.chat_uuid && (
              <button type="button" className="tk-btn tk-btn--ghost tk-btn--sm" onClick={handleOpenExistingRefundChat}>
                Ver conversación del reembolso
              </button>
            )}
            {canRequestRefund && !isCheckingRefundStatus && !existingRefundRequest && (
              <button type="button" className="tk-btn tk-btn--ghost tk-btn--sm" onClick={() => setIsRefundModalOpen(true)}>
                Pedir reembolso
              </button>
            )}
          </div>
        </div>
      </div>

      <RefundRequestModal
        isOpen={isRefundModalOpen}
        onClose={() => setIsRefundModalOpen(false)}
        ticketId={ticket.ticket_id}
        eventName={event.event_name}
        onSubmitted={(chatUuid, vendorEmail) => {
          setIsRefundModalOpen(false)
          setRefundSent(true)
          setActiveChat({ uuid: chatUuid, vendorEmail })
          getTicketRefundRequest(ticket.ticket_id)
            .then((request) =>
              setExistingRefundRequest(
                request && ACTIVE_REFUND_STATUSES.includes(request.status) ? request : null,
              ),
            )
            .catch((err) => console.error('Error consultando estado de reembolso:', err))
        }}
      />

      {codeModal && (
        <TicketTransferModal
          mode={codeModal}
          onClose={() => setCodeModal(null)}
          ticketId={ticket.ticket_id}
          eventName={event.event_name}
          onRenewed={(code) => {
            setCodeModal(null)
            setRenewed(true)
            onRenewed(code)
          }}
          onTransferred={(toEmail) => {
            setCodeModal(null)
            onTransferred(ticket.ticket_id, toEmail)
          }}
          onFailed={onStale}
        />
      )}

      {activeChat && (
        <VendorChatModal
          isOpen={!!activeChat}
          onClose={() => setActiveChat(null)}
          chatUuid={activeChat.uuid}
          vendorEmail={activeChat.vendorEmail}
        />
      )}
    </>
  )
}