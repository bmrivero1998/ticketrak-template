import { useEffect } from 'react'
import { CONFIG } from '@/config'

interface Meta {
  title: string
  description?: string
  image?: string
}

function setMeta(attr: 'name' | 'property', key: string, value: string | undefined) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!value) {
    el?.remove()
    return
  }
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.content = value
}

/**
 * Título, descripción y Open Graph por página: al compartir un evento en
 * WhatsApp o redes ahora sale su nombre y su póster, no "Ticketrak".
 */
export function useDocumentMeta(meta: Meta | null) {
  useEffect(() => {
    if (!meta) return
    const prevTitle = document.title
    document.title = meta.title
    setMeta('name', 'description', meta.description)
    setMeta('property', 'og:title', meta.title)
    setMeta('property', 'og:description', meta.description)
    setMeta('property', 'og:image', meta.image)
    setMeta('property', 'og:type', 'website')
    return () => {
      document.title = prevTitle || CONFIG.BRAND_NAME
    }
  }, [meta?.title, meta?.description, meta?.image])
}
