import { useEffect, useState, useRef } from 'react'
import { useStripeBuyButton } from '@/hooks/useStripeBuyButton'
import {
  useSearchParams,
  useLocation,
  useNavigate,
  Link,
} from 'react-router-dom'

import { useCart } from '@/context/CartContext'
import { capturePayPalOrder } from '@/services/api'
import { BiCheckCircle } from 'react-icons/bi'
import { FaClock } from 'react-icons/fa'
import { IoCloseCircle } from 'react-icons/io5' // Para XCircle
import { PiTicketLight } from 'react-icons/pi' // Para Ticket
import { LiaHandsHelpingSolid } from 'react-icons/lia' // Para HeartHandshake
import { HiOutlineArrowLeft } from 'react-icons/hi' // Para ArrowLeft
import { GiSparkles } from 'react-icons/gi'

type PaymentStatus = 'success' | 'processing' | 'error' | 'loading'

export default function SuccessPage() {
  useStripeBuyButton()
  const [searchParams] = useSearchParams()
  const location = useLocation()
  const navigate = useNavigate()
  const { removeEventCart } = useCart()
  const [status, setStatus] = useState<PaymentStatus>('loading')
  const [message, setMessage] = useState('')
  const hasClearedRef = useRef(false)
  const captureStartedRef = useRef(false)

  const clearCorrectEvent = () => {
    const eventId = sessionStorage.getItem('checkout_event_id')

    if (eventId && !hasClearedRef.current) {
      removeEventCart(eventId)
      sessionStorage.removeItem('checkout_event_id')
      hasClearedRef.current = true
    }
  }

  useEffect(() => {
    const run = async () => {
      if (location.state?.sessionToken) {
        setStatus('success')
        setMessage(
          'Tus boletos fueron generados correctamente y enviados a tu correo.'
        )
        clearCorrectEvent()
        return
      }

      // PayPal: vuelve con ?token=<ppOrderId>&PayerID=... tras la aprobación.
      // Hay que capturar la orden explícitamente para liberar el cobro.
      const ppOrderId = searchParams.get('token')
      const payerId = searchParams.get('PayerID')

      if (ppOrderId && payerId) {
        const capturedKey = `pp_captured:${ppOrderId}`
        // Recarga después de capturar: antes se borraba el proyecto y la
        // recarga mostraba "No pudimos confirmar tu pago" aunque sí se cobró.
        if (sessionStorage.getItem(capturedKey)) {
          setStatus('success')
          setMessage('Tu pago con PayPal fue confirmado y tus boletos ya están en camino.')
          clearCorrectEvent()
          return
        }
        // StrictMode monta dos veces en desarrollo: una sola captura por orden.
        if (captureStartedRef.current) return
        captureStartedRef.current = true

        const projectUuid = sessionStorage.getItem('checkout_pp_project_uuid')

        if (!projectUuid) {
          setStatus('error')
          setMessage(
            'No pudimos confirmar tu pago con PayPal. Contáctanos si el cargo se realizó.'
          )
          return
        }

        try {
          await capturePayPalOrder(ppOrderId, projectUuid)
          sessionStorage.setItem(capturedKey, '1')
          sessionStorage.removeItem('checkout_pp_project_uuid')
          setStatus('success')
          setMessage(
            'Tu pago con PayPal fue confirmado y tus boletos ya están en camino.'
          )
          clearCorrectEvent()
        } catch (err: any) {
          setStatus('error')
          setMessage(
            err?.message ||
              'No pudimos capturar tu pago con PayPal. Contáctanos si el cargo se realizó.'
          )
        }
        return
      }

      // Mercado Pago: vuelve con ?collection_status=approved|pending|rejected
      const mpStatus = searchParams.get('collection_status')

      if (mpStatus) {
        switch (mpStatus) {
          case 'approved':
            setStatus('success')
            setMessage(
              'Tu pago fue confirmado y tus boletos ya están en camino.'
            )
            clearCorrectEvent()
            break

          case 'pending':
          case 'in_process':
            setStatus('processing')
            setMessage(
              'Estamos confirmando tu pago. Esto puede tardar unos minutos.'
            )
            break

          default:
            setStatus('error')
            setMessage(
              'No pudimos procesar el pago. No te preocupes, puedes intentarlo nuevamente.'
            )
            break
        }
        return
      }

      // Nuestro propio parámetro de failure_url/pending_url (cancelación en
      // PayPal, o fallback de Mercado Pago si no llegó collection_status).
      const ownStatus = searchParams.get('status')

      if (ownStatus) {
        switch (ownStatus) {
          case 'pending':
            setStatus('processing')
            setMessage(
              'Estamos confirmando tu pago. Esto puede tardar unos minutos.'
            )
            break

          default:
            setStatus('error')
            setMessage(
              'No pudimos procesar el pago. No te preocupes, puedes intentarlo nuevamente.'
            )
            break
        }
        return
      }

      // Stripe: vuelve con ?redirect_status=succeeded|processing|...
      const redirectStatus = searchParams.get('redirect_status')

      switch (redirectStatus) {
        case 'succeeded':
          setStatus('success')
          setMessage(
            'Tu pago fue confirmado y tus boletos ya están en camino.'
          )
          clearCorrectEvent()
          break

        case 'processing':
          setStatus('processing')
          setMessage(
            'Estamos confirmando tu pago. Te enviaremos tus boletos por correo en cuanto se acredite.'
          )
          // El cobro ya está en curso: el carrito no debe invitar a pagar otra vez.
          clearCorrectEvent()
          break

        case 'requires_payment_method':
        case 'failed':
          setStatus('error')
          setMessage(
            'No pudimos procesar el pago. No te preocupes, puedes intentarlo nuevamente.'
          )
          break

        default:
          navigate('/')
          break
      }
    }

    run()
  }, [searchParams, location, navigate, removeEventCart])

  if (status === 'loading') {
    return (
      <div className="success-page">
        <div className="success-card loading-card">
          <div className="loader-ring"></div>
          <h2>Verificando pago...</h2>
          <p>Estamos validando tu transacción.</p>
        </div>
      </div>
    )
  }

  const statusConfig = {
    success: {
      icon: <BiCheckCircle size={72} />,
      title: '¡Pago Exitoso!',
      color: 'success',
    },
    processing: {
      icon: <FaClock size={72} />,
      title: 'Pago en Proceso',
      color: 'processing',
    },
    error: {
      icon: <IoCloseCircle size={72} />,
      title: 'No se pudo completar el pago',
      color: 'error',
    },
  }

  const current = statusConfig[status]

  return (
    <div className="success-page">
      <div className={`success-card ${current.color}`}>
        <div className="card-glow"></div>

        <div className={`status-icon ${current.color}`}>
          {current.icon}
        </div>

        <h1>{current.title}</h1>

        <p className="message">{message}</p>

        {status === 'success' && (
          <>
            <div className="success-box">
              <div className="success-box-icon">
                <PiTicketLight size={18} />
              </div>
              <div>
                <strong>Boletos enviados</strong>
                <p>
                  Revisa tu correo electrónico y también tu carpeta de spam.
                </p>
              </div>
            </div>

            <div className="success-box">
              <div className="success-box-icon">
                <GiSparkles size={18} />
              </div>
              <div>
                <strong>Sin cargos ocultos</strong>
                <p>
                  En Ticketrak el precio del boleto es limpio:
                  lo que ves es lo que pagas.
                </p>
              </div>
            </div>

            <div className="donation-card">
              <div className="donation-header">
                <LiaHandsHelpingSolid size={22} />
                <strong>Apoya a Ticketrak</strong>
              </div>
              <p>
                Creamos una ticketera sin fees abusivos,
                transparente y enfocada en artistas,
                organizadores y fans.
              </p>
              <p className="donation-small">
                Si quieres ayudarnos a seguir creciendo,
                puedes dejarnos una donación ❤️
              </p>
              <div className="donation-embed">
                <stripe-buy-button
                  buy-button-id="buy_btn_1TbZKyLlq8dRY3gU2SQwffSZ"
                  publishable-key="pk_live_51Rjrm1Llq8dRY3gU3hr6InTOsEvhoKdySXQp5Mx1duUZBRoFK9DkhTw1OGQTTIaNi0rYsvtUkhunpU4QVKypQu1v00uCU3SVUV"
                ></stripe-buy-button>
              </div>
            </div>
          </>
        )}

        {status === 'processing' && (
          <div className="info-banner">
            Si el cobro ya apareció en tu banco,
            solo espera unos minutos más.
          </div>
        )}

        {status === 'error' && (
          <div className="info-banner error-banner">
            Tu banco no realizó el cargo o el método
            de pago fue rechazado.
          </div>
        )}

        <div className="actions">
          <Link to="/" className={`main-button ${current.color}`}>
            <HiOutlineArrowLeft size={18} />
            Volver al inicio
          </Link>
        </div>
      </div>

      <style>{`
        .success-page {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 32px 16px;
          background:
            radial-gradient(circle at top, var(--accent-soft), transparent 35%),
            var(--bg);
        }

        .success-card {
          position: relative;
          width: 100%;
          max-width: 720px;
          background: var(--surface-1);
          border-radius: 28px;
          padding: 40px 32px;
          box-shadow:
            0 10px 40px color-mix(in oklab, var(--bg) 60%, transparent),
            0 2px 8px color-mix(in oklab, var(--bg) 60%, transparent);
          overflow: hidden;
        }

        .card-glow {
          position: absolute;
          inset: 0;
          pointer-events: none;
          background:
            radial-gradient(circle at top right, var(--accent-soft), transparent 30%);
        }

        .status-icon {
          width: 110px;
          height: 110px;
          border-radius: 50%;
          margin: 0 auto 24px;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .status-icon.success {
          background: var(--ok-soft);
          color: var(--ok);
        }

        .status-icon.processing {
          background: var(--warn-soft);
          color: var(--warn);
        }

        .status-icon.error {
          background: var(--danger-soft);
          color: var(--danger);
        }

        h1 {
          text-align: center;
          font-size: 2rem;
          font-weight: 800;
          margin-bottom: 12px;
          color: var(--text);
        }

        .message {
          text-align: center;
          color: var(--text-muted);
          font-size: 1rem;
          line-height: 1.7;
          max-width: 520px;
          margin: 0 auto 28px;
        }

        .success-box {
          display: flex;
          gap: 14px;
          align-items: flex-start;
          padding: 16px;
          border-radius: 16px;
          background: var(--surface-2);
          border: 1px solid var(--line);
          margin-bottom: 14px;
        }

        .success-box-icon {
          width: 38px;
          height: 38px;
          border-radius: 12px;
          background: var(--accent-soft);
          display: flex;
          align-items: center;
          justify-content: center;
          color: var(--accent-ink);
          flex-shrink: 0;
        }

        .success-box strong {
          display: block;
          margin-bottom: 4px;
          color: var(--text);
        }

        .success-box p {
          margin: 0;
          color: var(--text-muted);
          font-size: 0.92rem;
          line-height: 1.5;
        }

        .donation-card {
          margin-top: 28px;
          padding: 24px;
          border-radius: 24px;
          background:
            linear-gradient(
              135deg,
              var(--accent-soft),
              var(--accent-soft)
            );
          border: 1px solid var(--accent-soft);
        }

        .donation-header {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 1.1rem;
          margin-bottom: 14px;
          color: var(--text);
        }

        .donation-card p {
          color: var(--text-muted);
          line-height: 1.7;
          margin-bottom: 12px;
        }

        .donation-small {
          font-size: 0.92rem;
          color: var(--text-muted);
        }

        .donation-embed {
          margin-top: 20px;
          display: flex;
          justify-content: center;
        }

        .info-banner {
          margin-top: 24px;
          padding: 14px 18px;
          border-radius: 14px;
          background: var(--warn-soft);
          color: var(--warn);
          text-align: center;
          font-weight: 500;
        }

        .error-banner {
          background: var(--danger-soft);
          color: var(--danger);
        }

        .actions {
          display: flex;
          justify-content: center;
          margin-top: 32px;
        }

        .main-button {
          height: 52px;
          padding: 0 24px;
          border-radius: 14px;
          display: inline-flex;
          align-items: center;
          gap: 10px;
          text-decoration: none;
          font-weight: 700;
          transition: all 0.2s ease;
        }

        .main-button.success {
          background: var(--ok);
          color: white;
        }

        .main-button.processing {
          background: var(--warn);
          color: white;
        }

        .main-button.error {
          background: var(--danger);
          color: white;
        }

        .main-button:hover {
          transform: translateY(-2px);
          opacity: 0.95;
        }

        .loading-card {
          text-align: center;
          padding: 60px 32px;
        }

        .loader-ring {
          width: 54px;
          height: 54px;
          border-radius: 50%;
          border: 4px solid var(--line);
          border-top-color: var(--accent-ink);
          margin: 0 auto 20px;
          animation: spin 0.9s linear infinite;
        }

        @keyframes spin {
          to {
            transform: rotate(360deg);
          }
        }

        @media (max-width: 768px) {
          .success-card {
            padding: 28px 20px;
            border-radius: 24px;
          }

          h1 {
            font-size: 1.6rem;
          }

          .status-icon {
            width: 90px;
            height: 90px;
          }
        }
      `}</style>
    </div>
  )
}