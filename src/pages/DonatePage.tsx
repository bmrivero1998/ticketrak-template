import { Link } from 'react-router-dom'
import { useStripeBuyButton } from '@/hooks/useStripeBuyButton'
import { LiaHandsHelpingSolid } from 'react-icons/lia'
import { HiOutlineArrowLeft } from 'react-icons/hi'

export default function DonatePage() {
  useStripeBuyButton()
  return (
    <div className="donate-page">
      <div className="donate-card">
        <div className="card-glow"></div>

        <div className="donate-header-icon">
          <LiaHandsHelpingSolid size={48} />
        </div>

        <h1>Apoya a Ticketrak</h1>

        <p className="description">
          Hecho por fans, para fans. Sin fees escondidos, sin transas.
          <br />
          Tu donación nos ayuda a seguir creciendo 🧡
        </p>

        {/* Botón de Stripe - igual que en SuccessPage */}
        <div className="stripe-container">
          <stripe-buy-button
            buy-button-id="buy_btn_1TbZKyLlq8dRY3gU2SQwffSZ"
            publishable-key="pk_live_51Rjrm1Llq8dRY3gU3hr6InTOsEvhoKdySXQp5Mx1duUZBRoFK9DkhTw1OGQTTIaNi0rYsvtUkhunpU4QVKypQu1v00uCU3SVUV"
          ></stripe-buy-button>
        </div>

        <p className="small-note">
          💳 Pago 100% seguro vía Stripe
        </p>

        <div className="actions">
          <Link to="/" className="back-button">
            <HiOutlineArrowLeft size={18} />
            Volver al inicio
          </Link>
        </div>
      </div>

      <style>{`
        .donate-page {
          min-height: 100vh;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 32px 16px;
          background:
            radial-gradient(circle at top, var(--accent-soft), transparent 35%),
            var(--bg);
        }

        .donate-card {
          position: relative;
          width: 100%;
          max-width: 480px;
          background: var(--surface-1);
          border-radius: 28px;
          padding: 40px 32px;
          box-shadow: 0 10px 40px color-mix(in oklab, var(--bg) 60%, transparent);
          text-align: center;
        }

        .card-glow {
          position: absolute;
          inset: 0;
          pointer-events: none;
          background: radial-gradient(circle at top right, var(--accent-soft), transparent 30%);
        }

        .donate-header-icon {
          width: 80px;
          height: 80px;
          background: var(--accent-soft);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          margin: 0 auto 24px;
          color: var(--accent-ink);
        }

        h1 {
          font-size: 2rem;
          font-weight: 800;
          margin-bottom: 16px;
          color: var(--text);
        }

        .description {
          color: var(--text-muted);
          font-size: 1rem;
          line-height: 1.6;
          margin-bottom: 32px;
        }

        .stripe-container {
          margin: 16px 0;
        }

        .small-note {
          font-size: 0.75rem;
          color: var(--text-muted);
          margin-top: 16px;
        }

        .actions {
          margin-top: 28px;
        }

        .back-button {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 12px 24px;
          background: var(--surface-2);
          color: var(--text);
          text-decoration: none;
          border-radius: 40px;
          font-weight: 600;
          transition: color 0.2s ease, background-color 0.2s ease, border-color 0.2s ease, transform 0.2s ease;
        }

        .back-button:hover {
          background: var(--line);
          transform: translateY(-2px);
        }
      `}</style>
    </div>
  )
}