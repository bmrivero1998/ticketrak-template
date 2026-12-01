import { lazy, Suspense, type ReactNode } from 'react'
import { BrowserRouter, MemoryRouter, Routes, Route, Navigate } from 'react-router-dom'
import { CartProvider } from '@/context/CartContext'
import HomePage from '@/pages/HomePage'
import EventDetailPage from '@/pages/EventDetailPage'
import { Header } from './components/layout/Header'
import { Footer } from './components/layout/Footer'
import { ScrollToTop } from './components/ui/ScrollToTop'
import { Spinner } from './components/ui/Spinner'

// La cartelera y el detalle del evento van en el bundle inicial (son la
// entrada). Lo demás se carga al navegar: el checkout trae Stripe, la bóveda
// trae Firebase y html2canvas, y no tienen por qué frenar la primera carga.
const CheckoutPage = lazy(() => import('@/pages/CheckoutPage'))
const SuccessPage = lazy(() => import('@/pages/SuccessPage'))
const AuthPage = lazy(() => import('@/pages/AuthPage'))
const VaultPage = lazy(() => import('@/pages/VaultPage'))
const DonatePage = lazy(() => import('@/pages/DonatePage'))
const TermsPage = lazy(() => import('@/pages/TermsPage').then((m) => ({ default: m.TermsPage })))
const PrivacyPage = lazy(() => import('@/pages/PrivacyPage').then((m) => ({ default: m.PrivacyPage })))
const LegalPage = lazy(() => import('@/pages/LegalPage').then((m) => ({ default: m.LegalPage })))

function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="ticketrak-container">
      <main id="contenido" className="container-fluid py-4" style={{ minHeight: '80dvh' }}>
        <Suspense
          fallback={
            <div className="d-flex justify-content-center py-5" role="status" aria-live="polite">
              <Spinner size={40} />
              <span className="tk-visually-hidden">Cargando…</span>
            </div>
          }
        >
          {children}
        </Suspense>
      </main>
    </div>
  )
}

/**
 * Vista compacta para embeber la cartelera como sección de otro sitio.
 * Va dentro de un MemoryRouter: las tarjetas usan <Link> y sin router
 * truenan (antes este modo se rompía al montar).
 */
function FeaturedSection() {
  const handleWidgetClick = () => {
    window.dispatchEvent(new CustomEvent('metritrak:go_to_store', { detail: { source: 'featured_widget' } }))
    window.location.href = '/tienda'
  }

  return (
    <MemoryRouter>
      <div onClickCapture={handleWidgetClick} style={{ cursor: 'pointer' }}>
        <HomePage />
      </div>
    </MemoryRouter>
  )
}

interface AppProps {
  mode?: 'full' | 'featured'
}

export default function App({ mode = 'full' }: AppProps) {
  if (mode === 'featured') {
    return (
      <CartProvider>
        <FeaturedSection />
      </CartProvider>
    )
  }

  return (
    <BrowserRouter>
      <CartProvider>
        <ScrollToTop />
        <a className="tk-skip-link" href="#contenido">Saltar al contenido</a>
        <Header />
        <Routes>
          <Route path="/" element={<Layout><HomePage /></Layout>} />
          <Route path="/evento/:slug" element={<Layout><EventDetailPage /></Layout>} />
          <Route path="/auth" element={<Layout><AuthPage /></Layout>} />
          <Route path="/vault" element={<Layout><VaultPage /></Layout>} />
          <Route path="/checkout" element={<Layout><CheckoutPage /></Layout>} />
          <Route path="/success" element={<Layout><SuccessPage /></Layout>} />

          <Route path="/terms" element={<Layout><TermsPage /></Layout>} />
          <Route path="/privacy" element={<Layout><PrivacyPage /></Layout>} />
          <Route path="/legal" element={<Layout><LegalPage /></Layout>} />

          <Route path="/donate" element={<Layout><DonatePage /></Layout>} />

          {/* El footer enlazaba a /events, que nunca existió */}
          <Route path="/events" element={<Navigate to="/" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <Footer />
      </CartProvider>
    </BrowserRouter>
  )
}
