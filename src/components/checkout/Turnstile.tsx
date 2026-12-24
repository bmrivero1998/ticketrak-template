import { useEffect, useRef } from 'react'

const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'

interface TurnstileApi {
  render: (el: HTMLElement, options: Record<string, unknown>) => string
  remove: (id: string) => void
}

const api = () => (window as unknown as { turnstile?: TurnstileApi }).turnstile

let loading: Promise<void> | null = null
function loadScript(): Promise<void> {
  if (api()) return Promise.resolve()
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SCRIPT_SRC
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      s.remove()
      loading = null
      reject(new Error('No cargó la verificación.'))
    }
    document.head.appendChild(s)
  })
  return loading
}

/** Token listo, `null` mientras se resuelve, `false` si la verificación no cargó. */
export type HumanCheck = string | null | false

/**
 * Verificación humana de Cloudflare. Cada token sirve una sola vez: para pedir
 * otro, cambia la `key` del componente.
 */
export function Turnstile({ siteKey, onToken }: { siteKey: string; onToken: (token: HumanCheck) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const callback = useRef(onToken)
  callback.current = onToken

  useEffect(() => {
    let id: string | undefined
    let cancelled = false
    callback.current(null)
    loadScript()
      .then(() => {
        if (cancelled || !box.current) return
        id = api()?.render(box.current, {
          sitekey: siteKey,
          theme: 'dark',
          language: 'es',
          size: 'flexible',
          callback: (token: string) => callback.current(token),
          'expired-callback': () => callback.current(null),
          'error-callback': () => callback.current(false),
        })
      })
      .catch(() => {
        // Bloqueado o sin red: se deja intentar; si el servidor la exige, lo dice claro.
        if (!cancelled) callback.current(false)
      })
    return () => {
      cancelled = true
      if (id) api()?.remove(id)
    }
  }, [siteKey])

  return <div ref={box} />
}
