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
import { forgetHold } from '@/lib/holds'
import { BiCheckCircle } from 'react-icons/bi'
import { FaClock } from 'react-icons/fa'
import { IoCloseCircle } from 'react-icons/io5'
import { LiaHandsHelpingSolid } from 'react-icons/lia'
import { Spinner } from '@/components/ui/Spinner'
import '@/styles/account.css'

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

  // Pago en curso (OXXO, transferencia…): si después cambia su carrito, estos
  // boletos no se deben soltar.
  const keepSeats = () => {
    const eventId = sessionStorage.getItem('checkout_event_id')
    if (eventId) forgetHold(eventId)
  }

  useEffect(() => {
    const run = async () => {
      if (location.state?.sessionToken) {
        setStatus('success')
        setMessage(
          'Tus boletos ya están listos y te los enviamos por correo.'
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
            'No pudimos confirmar tu pago con PayPal. Si ves el cobro en tu cuenta, no pagues de nuevo: escríbele al organizador del evento.'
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
              'No pudimos confirmar tu pago con PayPal. Si ves el cobro en tu cuenta, no pagues de nuevo: escríbele al organizador del evento.'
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
            keepSeats()
            break

          default:
            setStatus('error')
            setMessage(
              'No se hizo ningún cobro. Puedes intentarlo de nuevo.'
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
            keepSeats()
            break

          default:
            setStatus('error')
            setMessage(
              'No se hizo ningún cobro. Puedes intentarlo de nuevo.'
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
            'No se hizo ningún cobro. Puedes intentarlo de nuevo.'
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
      <div className="tk-result">
        <div className="tk-result__card" role="status" aria-live="polite">
          <div className="tk-result__icon tk-result__icon--processing" aria-hidden="true">
            <Spinner size={40} />
          </div>
          <h1 className="tk-result__title">Revisando tu pago…</h1>
          <p className="tk-result__msg">Esto toma unos segundos. No cierres esta página.</p>
        </div>
      </div>
    )
  }

  const statusConfig = {
    success: { icon: <BiCheckCircle size={56} />, title: '¡Listo! Tu compra está confirmada' },
    processing: { icon: <FaClock size={48} />, title: 'Estamos confirmando tu pago' },
    error: { icon: <IoCloseCircle size={56} />, title: 'No se completó el pago' },
  }

  const current = statusConfig[status]

  return (
    <div className="tk-result">
      <div className="tk-result__card">
        <div className={`tk-result__icon tk-result__icon--${status}`} aria-hidden="true">
          {current.icon}
        </div>

        <div role={status === 'error' ? 'alert' : 'status'}>
          <h1 className="tk-result__title">{current.title}</h1>
          <p className="tk-result__msg" style={{ marginTop: 'var(--sp-3)' }}>{message}</p>
        </div>

        {status === 'success' && (
          <section className="tk-result__section" aria-labelledby="next-title">
            <h2 id="next-title">¿Qué sigue?</h2>
            <ol className="tk-next">
              <li>
                <strong>Revisa tu correo.</strong> Te llega un mensaje con tus boletos y su código QR en unos minutos.
                Si no lo ves, busca en spam o promociones.
              </li>
              <li>
                <strong>También están en Mis boletos.</strong> Entra con el mismo correo; te mandamos un código para
                que no necesites contraseña.
              </li>
              <li>
                <strong>El día del evento</strong> muestra el código QR en la entrada, desde tu celular o impreso.
              </li>
            </ol>
          </section>
        )}

        {status === 'processing' && (
          <section className="tk-result__section" aria-labelledby="next-title">
            <h2 id="next-title">¿Qué sigue?</h2>
            <ol className="tk-next">
              <li>Tu banco o medio de pago todavía está confirmando el cobro. Puede tardar unos minutos.</li>
              <li>En cuanto se confirme, te enviamos tus boletos por correo. No necesitas pagar otra vez.</li>
              <li>Si en unas horas no te llegan, revisa <strong>Mis boletos</strong> o escríbele al organizador.</li>
            </ol>
          </section>
        )}

        {status === 'error' && (
          <section className="tk-result__section" aria-labelledby="next-title">
            <h2 id="next-title">¿Qué puedes hacer?</h2>
            <ol className="tk-next">
              <li>Lo más común es que el banco haya rechazado la tarjeta o que el pago se cancelara. Tus boletos siguen en tu carrito.</li>
              <li>Revisa los datos de tu tarjeta o prueba con otra, y vuelve a intentarlo.</li>
              <li>Si ves un cobro en tu banco, no pagues de nuevo: escríbele al organizador del evento.</li>
            </ol>
          </section>
        )}

        <div className="tk-result__actions">
          {status === 'error' ? (
            <>
              <Link to="/checkout" className="tk-btn tk-btn--primary">Intentar pagar de nuevo</Link>
              <Link to="/" className="tk-btn tk-btn--ghost">Ver eventos</Link>
            </>
          ) : (
            <>
              <Link to="/auth" className="tk-btn tk-btn--primary">Ver mis boletos</Link>
              <Link to="/" className="tk-btn tk-btn--ghost">Ver más eventos</Link>
            </>
          )}
        </div>

        {status === 'success' && (
          <section className="tk-result__donate" aria-labelledby="donate-title">
            <h2 id="donate-title">
              <LiaHandsHelpingSolid size={20} aria-hidden="true" /> Apoya a Ticketrak <span className="tk-optional">(opcional)</span>
            </h2>
            <p>
              En Ticketrak el precio del boleto es limpio: lo que ves es lo que pagas. Si quieres ayudarnos a seguir
              así, puedes dejarnos un donativo.
            </p>
            <div className="tk-result__embed">
              <stripe-buy-button
                buy-button-id="buy_btn_1TbZKyLlq8dRY3gU2SQwffSZ"
                publishable-key="pk_live_51Rjrm1Llq8dRY3gU3hr6InTOsEvhoKdySXQp5Mx1duUZBRoFK9DkhTw1OGQTTIaNi0rYsvtUkhunpU4QVKypQu1v00uCU3SVUV"
              ></stripe-buy-button>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
