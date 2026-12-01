import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useCart } from '@/context/CartContext'
import { CONFIG } from '@/config'
import { TicketVaultModal } from '../TicketVaultModal'
import { FiShoppingCart } from 'react-icons/fi'

/**
 * Header de la tienda. Muestra el logo o nombre del cliente
 * (CONFIG.LOGO_URL / BRAND_NAME); antes siempre decía "TickeTrak" aunque el
 * cliente configurara su marca. Sin marca propia, se ve el wordmark de Ticketrak.
 */
export function Header() {
  const { cartMap } = useCart()
  const [open, setOpen] = useState(false)

  const totalItems = useMemo(
    () => Object.values(cartMap).reduce((sum, list) => sum + list.reduce((s, i) => s + i.quantity, 0), 0),
    [cartMap],
  )
  const cartLabel = totalItems === 0 ? 'Carrito vacío' : `Carrito: ${totalItems} ${totalItems === 1 ? 'boleto' : 'boletos'}`

  return (
    <>
      <header className="tk-header">
        <div className="tk-header__inner">
          <Link to="/" className="tk-header__brand">
            {CONFIG.LOGO_URL ? (
              <img src={CONFIG.LOGO_URL} alt={CONFIG.BRAND_NAME} height={32} />
            ) : CONFIG.BRAND_NAME === 'Ticketrak' ? (
              // Wordmark de la plataforma (se conserva tal cual).
              <span>
                Ticke<span style={{ color: 'var(--platform-mark)' }}>Trak</span>
              </span>
            ) : (
              CONFIG.BRAND_NAME
            )}
          </Link>

          <nav className="tk-header__actions" aria-label="Cuenta y carrito">
            <Link to="/auth" className="tk-header__link">Mis boletos</Link>
            <button type="button" className="tk-header__cart" onClick={() => setOpen(true)} aria-label={cartLabel}>
              <FiShoppingCart size={20} aria-hidden="true" />
              {totalItems > 0 && <span className="tk-header__badge tk-num" aria-hidden="true">{totalItems}</span>}
            </button>
          </nav>
        </div>
      </header>

      <TicketVaultModal isOpen={open} onClose={() => setOpen(false)} />
    </>
  )
}
