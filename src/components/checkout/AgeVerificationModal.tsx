// src/components/checkout/AgeVerificationModal.tsx
import { useState } from 'react'
import { useDialog } from '@/hooks/useDialog'
import { BiErrorCircle } from 'react-icons/bi'

interface AgeVerificationModalProps {
  isOpen: boolean
  onConfirm: () => void
  onReject: () => void
}

export function AgeVerificationModal({ isOpen, onConfirm, onReject }: AgeVerificationModalProps) {
  // Sin Escape: hay que responder la pregunta para continuar.
  const dialogRef = useDialog<HTMLFormElement>(isOpen)
  const [day, setDay] = useState('')
  const [month, setMonth] = useState('')
  const [year, setYear] = useState('')
  const [error, setError] = useState('')

  if (!isOpen) return null

  const calculateAge = (birthDate: Date) => {
    const today = new Date()
    let age = today.getFullYear() - birthDate.getFullYear()
    const monthDiff = today.getMonth() - birthDate.getMonth()
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
      age--
    }
    return age
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!day || !month || !year) {
      setError('Escribe el día, el mes y el año en que naciste.')
      return
    }

    const dayNum = parseInt(day)
    const monthNum = parseInt(month) - 1
    const yearNum = parseInt(year)

    if (dayNum < 1 || dayNum > 31) {
      setError('El día debe ser un número del 1 al 31.')
      return
    }

    if (monthNum < 0 || monthNum > 11) {
      setError('El mes debe ser un número del 1 al 12. Por ejemplo, agosto es 8.')
      return
    }

    if (!(yearNum >= 1900 && yearNum <= new Date().getFullYear())) {
      setError('Escribe el año con 4 números, por ejemplo 1995.')
      return
    }

    const birthDate = new Date(yearNum, monthNum, dayNum)
    const age = calculateAge(birthDate)

    if (age < 18) {
      setError('Necesitas tener al menos 18 años para comprar boletos.')
      return
    }

    // Guardar en sessionStorage para no volver a preguntar
    try {
      sessionStorage.setItem('age_verified', 'true')
      sessionStorage.setItem('age_verified_at', new Date().toISOString())
    } catch {
      /* sin sessionStorage: se vuelve a preguntar en la siguiente visita */
    }
    onConfirm()
  }

  return (
    <div className="tk-overlay">
      <form
        className="tk-dialog"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="age-title"
        aria-describedby="age-desc"
        onSubmit={handleSubmit}
        noValidate
      >
        <div>
          <h2 id="age-title" className="tk-dialog__title">Confirma tu edad</h2>
          <p id="age-desc" className="tk-dialog__sub">
            Para comprar boletos necesitas ser mayor de 18 años. Escribe tu fecha de nacimiento para continuar.
          </p>
        </div>

        <fieldset className="tk-age__fields">
          <legend className="tk-label">Fecha de nacimiento</legend>
          <div className="tk-age__row">
            <div className="tk-field">
              <label htmlFor="age-day" className="tk-help">Día</label>
              <input
                id="age-day"
                className="tk-input tk-num"
                inputMode="numeric"
                type="number"
                placeholder="Ej. 15"
                value={day}
                onChange={(e) => setDay(e.target.value)}
                min="1"
                max="31"
                aria-invalid={Boolean(error) && !day}
              />
            </div>
            <div className="tk-field">
              <label htmlFor="age-month" className="tk-help">Mes</label>
              <input
                id="age-month"
                className="tk-input tk-num"
                inputMode="numeric"
                type="number"
                placeholder="Ej. 8"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                min="1"
                max="12"
                aria-invalid={Boolean(error) && !month}
              />
            </div>
            <div className="tk-field">
              <label htmlFor="age-year" className="tk-help">Año</label>
              <input
                id="age-year"
                className="tk-input tk-num"
                inputMode="numeric"
                type="number"
                placeholder="Ej. 1995"
                value={year}
                onChange={(e) => setYear(e.target.value)}
                min="1900"
                max={new Date().getFullYear()}
                aria-invalid={Boolean(error) && !year}
              />
            </div>
          </div>
        </fieldset>

        {error && (
          <div className="tk-alert tk-alert--danger" role="alert">
            <BiErrorCircle size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: 2 }} />
            {error}
          </div>
        )}

        <div className="tk-dialog__actions">
          <button type="button" className="tk-btn tk-btn--ghost" onClick={onReject}>
            Soy menor de edad
          </button>
          <button type="submit" className="tk-btn tk-btn--primary">
            Confirmar y continuar
          </button>
        </div>

        <p className="tk-help">
          Al confirmar, declaras bajo protesta de decir verdad que eres mayor de 18 años.
        </p>
      </form>

      <style>{`
        .tk-age__fields { border: 0; padding: 0; margin: 0; display: grid; gap: var(--sp-2); min-width: 0; }
        .tk-age__fields legend { padding: 0; margin-bottom: var(--sp-2); }
        .tk-age__row { display: grid; grid-template-columns: 1fr 1fr 1.4fr; gap: var(--sp-3); }
        .tk-age__row .tk-input { padding: 0 var(--sp-3); text-align: center; }
      `}</style>
    </div>
  )
}
