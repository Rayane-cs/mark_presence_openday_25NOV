import { useEffect } from 'react'

export function useNoIndexMeta() {
  useEffect(() => {
    let meta = document.querySelector('meta[name="robots"]')
    let created = false
    const prevContent = meta ? meta.getAttribute('content') : null

    if (!meta) {
      meta = document.createElement('meta')
      meta.setAttribute('name', 'robots')
      document.head.appendChild(meta)
      created = true
    }

    meta.setAttribute('content', 'noindex, nofollow')

    return () => {
      if (created) {
        meta.remove()
      } else if (prevContent !== null) {
        meta.setAttribute('content', prevContent)
      } else {
        meta.removeAttribute('content')
      }
    }
  }, [])
}
