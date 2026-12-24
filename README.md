# Ticketrak — Plantilla Cliente

Plantilla React + Vite + TypeScript para el flujo público de venta de boletos de Ticketrak.

## Stack

- **Vite** + **React 18** + **TypeScript**
- **React Router v6** para navegación
- **Context API** para carrito de compras
- Sin dependencias de estado externo (Zustand/Redux)

## Páginas incluidas

| Ruta | Descripción |
|------|-------------|
| `/` | Cartelera de eventos |
| `/evento/:slug` | Detalle del evento + selección de boletos |
| `/checkout` | Confirmación y pago (Stripe) |
| `/success?session_id=...` | Página de éxito post-pago |

## Inicio rápido

```bash
# 1. Instalar dependencias
npm install

# 2. Configurar variables de entorno
cp .env.example .env
# Editar .env con tu VITE_PROJECT_ID y VITE_API_URL

# 3. Correr en desarrollo
npm run dev

# 4. Build de producción
npm run build
```

## Configuración

Toda la configuración está centralizada en `src/config.ts`. También puedes usar variables de entorno (prefijo `VITE_`).

| Variable | Descripción | Default |
|----------|-------------|---------|
| `VITE_API_URL` | URL base de la API | `https://api.ticketrak.com` |
| `VITE_PROJECT_ID` | UUID del proyecto | — |
| `VITE_BRAND_NAME` | Nombre de la marca | `Ticketrak` |
| `VITE_BRAND_TAGLINE` | Tagline del hero | `Vive la experiencia.` |
| `VITE_LOGO_URL` | URL del logo (opcional) | — |
| `VITE_SITE_URL` | URL base del sitio | `http://localhost:5173` |
| `VITE_TURNSTILE_SITE_KEY` | Llave pública de Cloudflare Turnstile (verificación humana al apartar). Publícala antes de poner `TURNSTILE_SECRET_KEY` en el worker | — (apagada) |

## Estructura del proyecto

```
src/
├── config.ts           # ← Config central + helpers de formato
├── types/index.ts      # Tipos TypeScript (alineados con OpenAPI spec)
├── services/api.ts     # Cliente HTTP (todos los endpoints del spec)
├── context/
│   └── CartContext.tsx # Estado global del carrito
├── hooks/
│   └── useFetch.ts     # Hook genérico de fetching
├── components/
│   ├── layout/Header.tsx
│   ├── ui/Spinner.tsx
│   ├── event/EventCard.tsx
│   ├── event/TierSelector.tsx
│   └── checkout/CartSummary.tsx
├── pages/
│   ├── HomePage.tsx
│   ├── EventDetailPage.tsx
│   ├── CheckoutPage.tsx
│   └── SuccessPage.tsx
├── styles/main.css     # Design system completo
└── App.tsx             # Router + providers
```

## Flujo de pago

```
EventDetailPage
  → Seleccionar tiers (TierSelector)
  → Sticky CTA aparece
  → navigate('/checkout')

CheckoutPage
  → Ingresar email
  → POST /tr/engine/reserve   (bloquea inventario)
  → POST /tr/engine/checkout/session  (genera sesión Stripe)
  → redirect a Stripe

SuccessPage (?session_id=...)
  → GET /tr/engine/checkout/session/:id
  → Muestra estado (complete / open / expired)
```

## Diseño

Los colores salen de `CONFIG.THEME` (5 valores por cliente). `src/theme.ts` los escribe como variables CSS y
`src/styles/tokens.css` deriva todo lo demás: superficies, un acento legible sobre fondo oscuro (`--accent-ink`)
y los estados. No uses hex sueltos en componentes nuevos; usa los tokens.

- Tipografía: Archivo (variable, autoalojada). Los titulares usan el eje de ancho condensado.
- Radios: `--r-card` (16px) para contenedores, `--r-control` (10px) para botones e inputs.
- Dinero y fechas: siempre con `formatMoney` / `formatDate` de `src/lib/format.ts`.

## Compartir eventos (Open Graph)

WhatsApp y las redes no ejecutan JavaScript, así que no ven el título que pone React.

- El botón **Compartir** del detalle del evento usa `/v1/tr/ticketplace/share/:slug` del worker: devuelve el
  evento con Open Graph y redirige a `https://www.ticketrak.com.mx/evento/:slug` (variable `TICKETRAK_SITE_URL`
  del worker).
- Si la tienda se hospeda en **Cloudflare Pages**, `functions/evento/[slug].ts` además inyecta las etiquetas en el
  enlace directo `/evento/:slug`. Variable opcional en Pages: `TICKETRAK_API_URL`.

## Pruebas

```bash
npm test        # vitest
npm run build   # tsc + vite
```

## Carrito y evento activo

El carrito guarda un carrito por evento (`localStorage`). El evento activo lo fija `setActiveEvent()` del
`CartContext` (lo llama el detalle del evento) y se recuerda en `sessionStorage` para sobrevivir recargas.
