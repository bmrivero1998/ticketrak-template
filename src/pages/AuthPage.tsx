import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { requestVaultCode, vaultLogin } from '@/services/api'
import { Spinner } from '@/components/ui/Spinner'
import '@/styles/account.css'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/**
 * Entrada a "Mis boletos" sin contraseña: el comprador escribe el correo con
 * el que compró, le llega un código de 6 números y con eso entra.
 */
export default function AuthPage() {
  const [email, setEmail] = useState('')
  const [emailTouched, setEmailTouched] = useState(false)
  const [code, setCode] = useState('')
  const [step, setStep] = useState<1 | 2>(1)
  const [loading, setLoading] = useState(false)
  const [resent, setResent] = useState(false)
  const [error, setError] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).get('sesion') === 'vencida'
      ? 'Tu sesión terminó por seguridad. Pide un código nuevo para volver a ver tus boletos.'
      : null,
  )
  const [cooldown, setCooldown] = useState(0)
  const navigate = useNavigate()

  const emailValid = EMAIL_RE.test(email.trim())

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setInterval(() => setCooldown((c) => c - 1), 1000)
    return () => clearInterval(timer)
  }, [cooldown])

  // Si ya hay sesión, directo a sus boletos.
  useEffect(() => {
    let token: string | null = null
    try {
      token = localStorage.getItem('MT_FAN_TOKEN')
    } catch {
      /* almacenamiento bloqueado */
    }
    if (token) navigate('/vault', { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const sendCode = async () => {
    setError(null)
    setLoading(true)
    try {
      await requestVaultCode(email.trim())
      setCooldown(30)
      return true
    } catch {
      setError('No pudimos enviar el código. Revisa que tu correo esté bien escrito e intenta de nuevo.')
      return false
    } finally {
      setLoading(false)
    }
  }

  const handleRequest = async (e: FormEvent) => {
    e.preventDefault()
    setEmailTouched(true)
    if (!emailValid || cooldown > 0 || loading) return
    if (await sendCode()) {
      setResent(false)
      setStep(2)
    }
  }

  const handleResend = async () => {
    if (cooldown > 0 || loading) return
    setCode('')
    if (await sendCode()) setResent(true)
  }

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault()
    if (loading) return
    if (code.length !== 6) {
      setError('El código tiene 6 números. Revisa el correo que te enviamos.')
      return
    }
    setError(null)
    setLoading(true)
    try {
      await vaultLogin(email.trim(), code)
      navigate('/vault', { replace: true })
    } catch {
      setError('Ese código no es correcto o ya venció. Revisa el último correo que te enviamos o pide uno nuevo.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="tk-auth">
      <div className="tk-auth__card">
        <header className="tk-auth__head">
          <p className="tk-auth__step">Paso {step} de 2</p>
          <h1 className="tk-auth__title">Mis boletos</h1>
          <p className="tk-auth__lead">
            {step === 1
              ? 'Aquí ves los boletos que compraste. No necesitas contraseña: te mandamos un código a tu correo.'
              : 'Te enviamos un código de 6 números. Escríbelo aquí para entrar.'}
          </p>
        </header>

        {error && (
          <div className="tk-alert tk-alert--danger" role="alert">
            {error}
          </div>
        )}

        {step === 1 ? (
          <form className="tk-auth__form" onSubmit={handleRequest} noValidate>
            <div className="tk-field">
              <label htmlFor="auth-email" className="tk-label">Correo con el que compraste</label>
              <input
                id="auth-email"
                type="email"
                inputMode="email"
                autoComplete="email"
                className="tk-input"
                placeholder="nombre@correo.com"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value)
                  setError(null)
                }}
                onBlur={() => setEmailTouched(true)}
                aria-invalid={emailTouched && !emailValid}
                aria-describedby="auth-email-help"
                required
                autoFocus
              />
              {emailTouched && !emailValid ? (
                <p id="auth-email-help" className="tk-error-text">Revisa tu correo: debe verse así, nombre@correo.com.</p>
              ) : (
                <p id="auth-email-help" className="tk-help">Usa el mismo correo que escribiste al pagar tus boletos.</p>
              )}
            </div>

            <button className="tk-btn tk-btn--primary tk-btn--block" type="submit" disabled={loading || cooldown > 0}>
              {loading ? (
                <>
                  <Spinner size={18} /> Enviando código…
                </>
              ) : cooldown > 0 ? (
                `Puedes pedir otro código en ${cooldown} s`
              ) : (
                'Enviarme el código'
              )}
            </button>

            <ol className="tk-next tk-auth__how" aria-label="Cómo funciona">
              <li>Escribe tu correo y toca <strong>Enviarme el código</strong>.</li>
              <li>Abre el correo que te llega (revisa spam o promociones si no lo ves).</li>
              <li>Escribe aquí el código de 6 números y listo.</li>
            </ol>
          </form>
        ) : (
          <form className="tk-auth__form" onSubmit={handleLogin} noValidate>
            <p className="tk-auth__sent" role="status">
              {resent ? 'Te enviamos un código nuevo a ' : 'Lo enviamos a '}
              <strong>{email.trim()}</strong>
            </p>

            <div className="tk-field">
              <label htmlFor="auth-code" className="tk-label">Código de 6 números</label>
              <input
                id="auth-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]*"
                className="tk-input tk-auth__code tk-num"
                placeholder="123456"
                maxLength={6}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, ''))
                  setError(null)
                }}
                aria-describedby="auth-code-help"
                autoFocus
                required
              />
              <p id="auth-code-help" className="tk-help">
                Tarda hasta un minuto en llegar. Si no lo ves, revisa spam o promociones.
              </p>
            </div>

            <button className="tk-btn tk-btn--primary tk-btn--block" type="submit" disabled={loading}>
              {loading ? (
                <>
                  <Spinner size={18} /> Revisando…
                </>
              ) : (
                'Ver mis boletos'
              )}
            </button>

            <div className="tk-auth__alt">
              <button
                type="button"
                className="tk-btn tk-btn--link tk-btn--link-tap"
                onClick={handleResend}
                disabled={loading || cooldown > 0}
              >
                {cooldown > 0 ? `Reenviar código en ${cooldown} s` : 'Reenviar código'}
              </button>
              <button
                type="button"
                className="tk-btn tk-btn--link tk-btn--link-tap"
                onClick={() => {
                  setStep(1)
                  setCode('')
                  setError(null)
                }}
              >
                Usar otro correo
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
