/**
 * Cloudflare Pages Function (solo corre si la tienda está hospedada en Pages;
 * en otro hosting este archivo se ignora).
 *
 * Inyecta Open Graph del evento en el HTML de /evento/:slug para que WhatsApp
 * y las redes muestren nombre, fecha y póster al compartir el enlace directo.
 * La SPA sigue funcionando igual: solo cambian las etiquetas del <head>.
 *
 * Variable opcional en Pages: TICKETRAK_API_URL (por defecto, la del worker).
 */

interface Env {
  ASSETS: { fetch: (req: Request) => Promise<Response> }
  TICKETRAK_API_URL?: string
}

interface EventData {
  name: string
  start_date?: string | null
  venue_name?: string | null
  city?: string | null
  poster_image_url?: string | null
}

const DEFAULT_API = 'https://metritrak-workers.kripto-bmrp.workers.dev/v1'

const esc = (v: string) =>
  v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export const onRequestGet = async (context: {
  request: Request
  env: Env
  params: { slug: string }
}): Promise<Response> => {
  const { request, env, params } = context
  // Siempre se sirve el index.html de la SPA; las rutas del cliente las resuelve React.
  const page = await env.ASSETS.fetch(new Request(new URL('/', request.url).toString(), request))

  let event: EventData | null = null
  try {
    const api = (env.TICKETRAK_API_URL || DEFAULT_API).replace(/\/+$/, '')
    const res = await fetch(`${api}/tr/ticketplace/e/${encodeURIComponent(params.slug)}`, {
      cf: { cacheTtl: 300, cacheEverything: true },
    } as RequestInit)
    if (res.ok) event = ((await res.json()) as { data?: EventData }).data ?? null
  } catch {
    event = null
  }
  if (!event?.name) return page

  const when = event.start_date
    ? new Intl.DateTimeFormat('es-MX', {
        weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
        timeZone: 'America/Mexico_City',
      }).format(new Date(event.start_date))
    : ''
  const description = [when, [event.venue_name, event.city].filter(Boolean).join(', ')].filter(Boolean).join(' · ')
  const tags = [
    `<meta property="og:type" content="website">`,
    `<meta property="og:title" content="${esc(event.name)}">`,
    `<meta property="og:description" content="${esc(description)}">`,
    `<meta property="og:url" content="${esc(request.url)}">`,
    event.poster_image_url ? `<meta property="og:image" content="${esc(event.poster_image_url)}">` : '',
    `<meta name="twitter:card" content="${event.poster_image_url ? 'summary_large_image' : 'summary'}">`,
    `<meta name="description" content="${esc(description)}">`,
  ].join('')

  // @ts-ignore HTMLRewriter existe en el runtime de Pages/Workers.
  return new HTMLRewriter()
    .on('title', { element: (el: any) => el.setInnerContent(event!.name) })
    .on('meta[property^="og:"], meta[name="description"]', { element: (el: any) => el.remove() })
    .on('head', { element: (el: any) => el.append(tags, { html: true }) })
    .transform(page)
}
