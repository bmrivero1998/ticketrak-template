import { useState, useEffect, useMemo, useRef, useCallback, type FormEvent } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { loadStripe } from '@stripe/stripe-js'
import { Elements, PaymentElement, useStripe, useElements } from '@stripe/react-stripe-js'

import { CartSummary } from '@/components/checkout/CartSummary'
import { reservationMatchesCart } from '@/lib/checkout'
import { AgeVerificationModal } from '@/components/checkout/AgeVerificationModal'
import { Spinner } from '@/components/ui/Spinner'
import { useCart, unitPriceOf } from '@/context/CartContext'
import { CONFIG } from '@/config'
import { formatMoney } from '@/lib/format'
import {
  createReservation,
  createCheckoutSession,
  getHandshake,
  getPublicSettings,
  previewCoupon,
} from '@/services/api'
import type { CouponPreviewResponse } from '@/types'
import '@/styles/checkout.css'

type Step = 'email' | 'details' | 'preparing' | 'pay'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const STEP_INDEX: Record<Step, number> = { email: 0, details: 1, preparing: 2, pay: 2 }
const STEP_LABELS = ['Correo', 'Tus datos', 'Pago']

const EMPTY_BILLING = {
  tax_id: '',
  legal_name: '',
  postal_code: '',
  address: '',
  neighborhood: '',
  city: '',
  state: '',
  tax_system: '',
}

// ─────────────────────────────────────────────
// Formulario de Stripe
// ─────────────────────────────────────────────
function StripePaymentForm({ totalLabel, onBusyChange }: { totalLabel: string; onBusyChange: (b: boolean) => void }) {
  const stripe = useStripe()
  const elements = useElements()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!stripe || !elements || busy) return
    setBusy(true)
    onBusyChange(true)
    setError(null)

    const { error } = await stripe.confirmPayment({
      elements,
      confirmParams: { return_url: `${window.location.origin}/success` },
    })

    // Si no hubo error, Stripe ya redirigió.
    if (error) {
      setError(error.message || 'No se pudo procesar el pago. Revisa los datos de tu tarjeta.')
      setBusy(false)
      onBusyChange(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="tk-panel" aria-labelledby="pay-title">
      <h2 id="pay-title" className="tk-panel__title">Pago</h2>
      <PaymentElement />
      {error && (
        <div className="tk-alert tk-alert--danger" role="alert">
          {error}
        </div>
      )}
      <button type="submit" className="tk-btn tk-btn--primary tk-btn--block" disabled={busy || !stripe}>
        {busy ? 'Procesando pago…' : `Pagar ${totalLabel}`}
      </button>
    </form>
  )
}

// ─────────────────────────────────────────────
// Página
// ─────────────────────────────────────────────
export default function CheckoutPage() {
  const navigate = useNavigate()
  const { items, totalCents, totalItems, clearCart, activeEventId } = useCart()

  const eventId = items[0]?.event_id ?? activeEventId ?? null
  const projectId = items[0]?.project_id ?? null
  const currency = items[0]?.currency || CONFIG.CURRENCY

  const [step, setStep] = useState<Step>('email')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expired, setExpired] = useState(false)

  const [email, setEmail] = useState('')
  const [emailTouched, setEmailTouched] = useState(false)
  const [customerName, setCustomerName] = useState('')
  const [phone, setPhone] = useState('')
  const [wantsInvoice, setWantsInvoice] = useState(false)
  const [billing, setBilling] = useState(EMPTY_BILLING)
  const [colonias, setColonias] = useState<string[]>([])
  const [loadingCP, setLoadingCP] = useState(false)

  const [reservationId, setReservationId] = useState<string | null>(null)
  const [expiresAt, setExpiresAt] = useState<string | null>(null)
  const [clientSecret, setClientSecret] = useState<string | null>(null)
  const [stripeConfig, setStripeConfig] = useState<{ key: string; account?: string } | null>(null)
  const [stripeConfigError, setStripeConfigError] = useState(false)
  const [paying, setPaying] = useState(false)

  const [ageVerified, setAgeVerified] = useState(() => {
    try {
      return sessionStorage.getItem('age_verified') === 'true'
    } catch {
      return false
    }
  })

  // ── Cupón ──
  // appliedCoupon es siempre el mejor resultado visto: un código peor o
  // inválido nunca reemplaza a uno que ya daba descuento.
  const [appliedCoupon, setAppliedCoupon] = useState<CouponPreviewResponse | null>(null)
  const [couponMessage, setCouponMessage] = useState<string | null>(null)
  const [couponBusy, setCouponBusy] = useState(false)
  const autoCouponChecked = useRef(false)

  const discountCents = appliedCoupon?.applied ? Math.min(appliedCoupon.discountCents || 0, totalCents) : 0
  const finalCents = Math.max(totalCents - discountCents, 0)
  const emailValid = EMAIL_RE.test(email.trim())

  const couponItems = useMemo(
    () =>
      items.map((i) => ({
        item_id: i.tier.id,
        quantity: i.quantity,
        unit_price_cents: unitPriceOf(i),
        event_id: i.event_id,
      })),
    [items],
  )

  const runCouponPreview = useCallback(
    async (code?: string): Promise<CouponPreviewResponse | null> => {
      if (!projectId || !emailValid) return null
      try {
        return await previewCoupon(projectId, {
          code: code || undefined,
          customer_email: email.trim(),
          items: couponItems,
        })
      } catch {
        return null
      }
    },
    [projectId, emailValid, email, couponItems],
  )

  // ── Stripe: llave pública del proyecto ──
  useEffect(() => {
    if (!eventId) return
    let cancelled = false
    getPublicSettings(eventId)
      .then((cfg) => {
        if (!cancelled && cfg?.stripe_public_key) setStripeConfig({ key: cfg.stripe_public_key, account: cfg.stripe_account })
      })
      .catch(() => {
        // Solo importa si el proyecto cobra con Stripe; se avisa al llegar al pago.
        if (!cancelled) setStripeConfigError(true)
      })
    return () => {
      cancelled = true
    }
  }, [eventId])

  const stripePromise = useMemo(
    () => (stripeConfig?.key ? loadStripe(stripeConfig.key, stripeConfig.account ? { stripeAccount: stripeConfig.account } : undefined) : null),
    [stripeConfig],
  )

  // ── Crear el cobro ──
  const preparePayment = useCallback(
    async (resId: string, couponCode?: string | null, nameOverride?: string) => {
      if (!projectId || !eventId) return
      setStep('preparing')
      setError(null)
      try {
        sessionStorage.setItem('checkout_event_id', eventId)
      } catch {
        /* sin sessionStorage: la página de éxito no podrá limpiar este carrito */
      }

      try {
        const session = await createCheckoutSession({
          reservation_id: resId,
          project_uuid: projectId,
          customer_data: { email: email.trim(), name: (nameOverride ?? customerName).trim() },
          success_url: `${window.location.origin}/success`,
          failure_url: `${window.location.origin}/success?status=failed`,
          pending_url: `${window.location.origin}/success?status=pending`,
          coupon_code: couponCode || undefined,
        })

        if (session.isFree) {
          clearCart()
          navigate('/success', { state: { sessionToken: session.session_token, free: true } })
          return
        }

        if (session.provider === 'mercadopago' || session.provider === 'paypal') {
          if (!session.redirectUrl) throw new Error('No se pudo generar el enlace de pago.')
          if (session.provider === 'paypal') sessionStorage.setItem('checkout_pp_project_uuid', projectId)
          window.location.href = session.redirectUrl
          return
        }

        if (!session.clientSecret) throw new Error('No se pudo iniciar el pago.')
        setClientSecret(session.clientSecret)
        setStep('pay')
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo iniciar el pago.')
      }
    },
    [projectId, eventId, email, customerName, clearCart, navigate],
  )

  const appliedCode = appliedCoupon?.applied ? appliedCoupon.code ?? null : null

  // ── Paso 1: correo ──
  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setEmailTouched(true)
    if (!emailValid || busy) return
    if (!projectId || !eventId) {
      setError('Tu carrito no tiene un evento válido. Vuelve a elegir tus boletos.')
      return
    }

    setBusy(true)
    setError(null)

    // Descuento automático: se busca una sola vez, al confirmar el correo
    // (antes se consultaba en cada tecla del campo de correo).
    let coupon = appliedCoupon
    if (!autoCouponChecked.current) {
      autoCouponChecked.current = true
      const auto = await runCouponPreview()
      if (auto?.applied) {
        coupon = auto
        setAppliedCoupon(auto)
      }
    }

    try {
      const rows = await getHandshake(email.trim(), projectId)
      if (rows?.length && reservationMatchesCart(rows, items, eventId)) {
        const res = rows.find((r) => r.event_id === eventId)!
        setCustomerName(res.customer_name || '')
        setPhone(res.contact_phone || '')
        setReservationId(res.id)
        setExpiresAt(res.expires_at)
        setBusy(false)
        await preparePayment(res.id, coupon?.applied ? coupon.code : null, res.customer_name || '')
        return
      }
      if (rows?.[0]) {
        setCustomerName((n) => n || rows[0].customer_name || '')
        setPhone((p) => p || rows[0].contact_phone || '')
      }
    } catch {
      // El handshake solo sirve para retomar un apartado; si falla, seguimos normal.
    }
    setBusy(false)
    setStep('details')
  }

  // ── Paso 2: datos y apartado ──
  const handleDetailsSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy || !projectId || !eventId) return

    if (!customerName.trim()) {
      setError('Escribe tu nombre para emitir los boletos.')
      return
    }
    if (wantsInvoice && (!billing.tax_id || !billing.legal_name || !billing.postal_code || !billing.address)) {
      setError('Para facturar necesitamos RFC, razón social, código postal y dirección.')
      return
    }

    setBusy(true)
    setError(null)
    setExpired(false)

    try {
      const reservation = await createReservation({
        project_id: projectId,
        event_id: eventId,
        customer_email: email.trim(),
        customer_name: customerName.trim(),
        contact_phone: phone,
        billing_details: wantsInvoice ? billing : undefined,
        items: items.map((i) => ({
          tier_id: i.tier.id,
          quantity: i.quantity,
          donation_amount: i.tier.type === 'DONATION' ? unitPriceOf(i) : undefined,
        })),
      })

      const res = reservation[0]
      setReservationId(res.id)
      setExpiresAt(res.expires_at)
      setBusy(false)
      await preparePayment(res.id, appliedCode)
    } catch (err) {
      setBusy(false)
      setError(err instanceof Error ? err.message : 'No pudimos apartar tus boletos.')
    }
  }

  // ── Cupón manual ──
  const handleApplyCoupon = async (code: string) => {
    if (couponBusy) return
    setCouponBusy(true)
    setCouponMessage(null)
    const result = await runCouponPreview(code)
    setCouponBusy(false)

    if (!result) {
      setCouponMessage('No se pudo validar el código. Intenta de nuevo.')
      return
    }

    const better = (result.applied ? result.discountCents || 0 : 0) > discountCents
    if (better) {
      setAppliedCoupon(result)
      // Si el cobro ya estaba creado, se rehace con el cupón: antes el
      // descuento se mostraba pero Stripe cobraba el precio completo.
      if (reservationId && (step === 'pay' || step === 'preparing')) {
        await preparePayment(reservationId, result.code ?? code)
      }
    } else if (result.codeError) {
      setCouponMessage(result.codeError)
    } else if (discountCents > 0) {
      setCouponMessage('Ya tienes un descuento mayor aplicado; se mantiene ese.')
    } else {
      setCouponMessage('Ese código no aplica a estos boletos.')
    }
  }

  // ── Factura: código postal ──
  const handlePostalCodeChange = async (cp: string) => {
    setBilling((prev) => ({ ...prev, postal_code: cp }))
    if (cp.length !== 5) return
    setLoadingCP(true)
    try {
      const res = await fetch(`https://api.zippopotam.us/mx/${cp}`)
      const data = await res.json()
      const places: any[] = data.places || []
      const list = places.map((p) => p['place name'])
      setColonias(list)
      setBilling((prev) => ({
        ...prev,
        state: places[0]?.state || prev.state,
        neighborhood: list.length === 1 ? list[0] : prev.neighborhood,
      }))
    } catch {
      setColonias([])
    } finally {
      setLoadingCP(false)
    }
  }

  // ── Vencimiento del apartado ──
  const handleExpire = useCallback(() => {
    if (paying) return // Stripe ya está confirmando; no interrumpir.
    setExpired(true)
    setReservationId(null)
    setExpiresAt(null)
    setClientSecret(null)
    setStep(emailValid ? 'details' : 'email')
  }, [paying, emailValid])

  // ─────────────────────────────
  // Estados vacíos
  // ─────────────────────────────
  if (totalItems === 0 && !reservationId) {
    return (
      <div className="tk-checkout">
        <div className="tk-panel" style={{ maxWidth: 520 }}>
          <h1 className="tk-panel__title">Tu carrito está vacío</h1>
          <p className="tk-panel__lead" style={{ margin: 0 }}>
            Elige boletos en la cartelera y vuelve aquí para pagarlos.
          </p>
          <Link to="/" className="tk-btn tk-btn--primary">Ver cartelera</Link>
        </div>
      </div>
    )
  }

  const current = STEP_INDEX[step]

  return (
    <>
      <AgeVerificationModal
        isOpen={!ageVerified}
        onConfirm={() => setAgeVerified(true)}
        onReject={() => navigate('/', { state: { ageRejected: true } })}
      />

      {ageVerified && (
        <div className="tk-checkout">
          <header className="tk-checkout__head">
            <h1 className="tk-checkout__title">Pagar boletos</h1>
          </header>

          <div className="tk-checkout__grid">
            <div>
              <ol className="tk-steps" aria-label="Pasos de la compra">
                {STEP_LABELS.map((label, i) => (
                  <li
                    key={label}
                    data-state={i < current ? 'done' : i === current ? 'current' : 'todo'}
                    aria-current={i === current ? 'step' : undefined}
                  >
                    {label}
                  </li>
                ))}
              </ol>

              {expired && (
                <div className="tk-alert tk-alert--warn" role="alert" style={{ marginBottom: 'var(--sp-4)' }}>
                  Tu apartado venció y los boletos volvieron a la venta. Confirma tus datos para apartarlos de nuevo.
                </div>
              )}

              {/* Paso 1 */}
              {step === 'email' && (
                <form className="tk-panel" onSubmit={handleEmailSubmit} noValidate aria-labelledby="email-title">
                  <h2 id="email-title" className="tk-panel__title">¿A qué correo enviamos tus boletos?</h2>
                  <div className="tk-field">
                    <label htmlFor="email" className="tk-label">Correo electrónico</label>
                    <input
                      id="email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      className="tk-input"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      onBlur={() => setEmailTouched(true)}
                      aria-invalid={emailTouched && !emailValid}
                      aria-describedby="email-help"
                      required
                      autoFocus
                    />
                    {emailTouched && !emailValid ? (
                      <p id="email-help" className="tk-error-text">Escribe un correo válido, por ejemplo nombre@correo.com.</p>
                    ) : (
                      <p id="email-help" className="tk-help">Ahí llegan tus boletos con su código QR.</p>
                    )}
                  </div>
                  {error && <div className="tk-alert tk-alert--danger" role="alert">{error}</div>}
                  <button type="submit" className="tk-btn tk-btn--primary tk-btn--block" disabled={busy}>
                    {busy ? 'Revisando…' : 'Continuar'}
                  </button>
                </form>
              )}

              {/* Paso 2 */}
              {step === 'details' && (
                <form className="tk-panel" onSubmit={handleDetailsSubmit} noValidate aria-labelledby="details-title">
                  <h2 id="details-title" className="tk-panel__title">Tus datos</h2>
                  <div className="tk-recap">
                    <span>Boletos para <strong>{email}</strong></span>
                    <button type="button" className="tk-btn tk-btn--link" onClick={() => { setError(null); setStep('email') }}>
                      Cambiar
                    </button>
                  </div>

                  <div className="tk-row-2">
                    <div className="tk-field">
                      <label htmlFor="name" className="tk-label">Nombre completo</label>
                      <input
                        id="name"
                        className="tk-input"
                        autoComplete="name"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        required
                      />
                    </div>
                    <div className="tk-field">
                      <label htmlFor="phone" className="tk-label">Teléfono <span className="tk-help">(opcional)</span></label>
                      <input
                        id="phone"
                        type="tel"
                        inputMode="tel"
                        autoComplete="tel"
                        className="tk-input"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value.replace(/[^\d+]/g, ''))}
                      />
                    </div>
                  </div>

                  <label className="tk-check">
                    <input type="checkbox" checked={wantsInvoice} onChange={(e) => setWantsInvoice(e.target.checked)} />
                    Necesito factura
                  </label>

                  {wantsInvoice && (
                    <fieldset className="tk-invoice">
                      <legend className="tk-visually-hidden">Datos de facturación</legend>
                      <div className="tk-row-2">
                        <div className="tk-field">
                          <label htmlFor="rfc" className="tk-label">RFC</label>
                          <input id="rfc" className="tk-input" value={billing.tax_id} autoComplete="off"
                            onChange={(e) => setBilling({ ...billing, tax_id: e.target.value.toUpperCase() })} />
                        </div>
                        <div className="tk-field">
                          <label htmlFor="cp" className="tk-label">Código postal</label>
                          <input id="cp" className="tk-input" inputMode="numeric" maxLength={5} autoComplete="postal-code"
                            value={billing.postal_code} aria-busy={loadingCP}
                            onChange={(e) => handlePostalCodeChange(e.target.value.replace(/\D/g, ''))} />
                        </div>
                      </div>
                      <div className="tk-field">
                        <label htmlFor="legal" className="tk-label">Razón social</label>
                        <input id="legal" className="tk-input" value={billing.legal_name} autoComplete="organization"
                          onChange={(e) => setBilling({ ...billing, legal_name: e.target.value })} />
                      </div>
                      <div className="tk-row-2">
                        <div className="tk-field">
                          <label htmlFor="state" className="tk-label">Estado</label>
                          <input id="state" className="tk-input" value={billing.state} autoComplete="address-level1"
                            onChange={(e) => setBilling({ ...billing, state: e.target.value })} />
                        </div>
                        <div className="tk-field">
                          <label htmlFor="colonia" className="tk-label">Colonia</label>
                          {colonias.length > 1 ? (
                            <select id="colonia" className="tk-input" value={billing.neighborhood}
                              onChange={(e) => setBilling({ ...billing, neighborhood: e.target.value })}>
                              <option value="">Elige tu colonia</option>
                              {colonias.map((c) => <option key={c}>{c}</option>)}
                            </select>
                          ) : (
                            <input id="colonia" className="tk-input" value={billing.neighborhood}
                              onChange={(e) => setBilling({ ...billing, neighborhood: e.target.value })} />
                          )}
                        </div>
                      </div>
                      <div className="tk-field">
                        <label htmlFor="address" className="tk-label">Calle y número</label>
                        <input id="address" className="tk-input" value={billing.address} autoComplete="street-address"
                          onChange={(e) => setBilling({ ...billing, address: e.target.value })} />
                      </div>
                    </fieldset>
                  )}

                  {error && <div className="tk-alert tk-alert--danger" role="alert">{error}</div>}

                  <button type="submit" className="tk-btn tk-btn--primary tk-btn--block" disabled={busy}>
                    {busy ? 'Apartando boletos…' : 'Continuar al pago'}
                  </button>
                </form>
              )}

              {/* Paso 3: preparando */}
              {step === 'preparing' && (
                <div className="tk-panel" aria-live="polite">
                  {error ? (
                    <>
                      <div className="tk-alert tk-alert--danger" role="alert">{error}</div>
                      <div className="tk-row-2">
                        <button
                          type="button"
                          className="tk-btn tk-btn--primary"
                          onClick={() => (reservationId ? preparePayment(reservationId, appliedCode) : setStep('details'))}
                        >
                          Reintentar
                        </button>
                        <button type="button" className="tk-btn tk-btn--ghost" onClick={() => { setError(null); setStep('details') }}>
                          Revisar mis datos
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="tk-preparing">
                      <Spinner size={36} />
                      <p>Preparando tu pago…</p>
                    </div>
                  )}
                </div>
              )}

              {/* Paso 3: pago con Stripe */}
              {step === 'pay' && clientSecret && stripePromise && (
                <Elements
                  key={clientSecret}
                  stripe={stripePromise}
                  options={{
                    clientSecret,
                    locale: 'es-419',
                    appearance: {
                      theme: 'night',
                      variables: {
                        colorPrimary: CONFIG.THEME.PRIMARY,
                        colorBackground: CONFIG.THEME.BACKGROUND,
                        borderRadius: '10px',
                        fontFamily: 'Archivo Variable, system-ui, sans-serif',
                      },
                    },
                  }}
                >
                  <StripePaymentForm totalLabel={formatMoney(finalCents, currency)} onBusyChange={setPaying} />
                </Elements>
              )}
              {step === 'pay' && (!clientSecret || !stripePromise) && (
                <div className="tk-panel">
                  <div className="tk-alert tk-alert--danger" role="alert">
                    {stripeConfigError
                      ? 'No pudimos cargar el formulario de pago. Recarga la página para intentar de nuevo.'
                      : 'Cargando el formulario de pago…'}
                  </div>
                </div>
              )}
            </div>

            <aside className="tk-checkout__aside">
              <CartSummary
                currency={currency}
                editable={!reservationId}
                couponEnabled={step !== 'email' && emailValid}
                couponBusy={couponBusy || step === 'preparing'}
                appliedCoupon={appliedCoupon}
                couponMessage={couponMessage}
                onApplyCoupon={handleApplyCoupon}
                expiresAt={expiresAt}
                onExpire={handleExpire}
              />
            </aside>
          </div>
        </div>
      )}
    </>
  )
}
