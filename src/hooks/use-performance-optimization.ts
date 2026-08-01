import { useEffect } from 'react'

export function usePerformanceOptimization() {
  useEffect(() => {
    // Pause while hidden, then explicitly recover on focus/pageshow as well as
    // visibilitychange. Some browsers restore a BFCache page without delivering
    // the matching visibility event, which can otherwise strand marquees paused.
    const togglePause = () => {
      if (document.hidden) {
        document.body.classList.add('is-paused')
      } else {
        document.body.classList.remove('is-paused')
      }
    }

    togglePause()
    document.addEventListener('visibilitychange', togglePause, { passive: true })
    window.addEventListener('focus', togglePause, { passive: true })
    window.addEventListener('pageshow', togglePause, { passive: true })

    return () => {
      document.removeEventListener('visibilitychange', togglePause)
      window.removeEventListener('focus', togglePause)
      window.removeEventListener('pageshow', togglePause)
      document.body.classList.remove('is-paused')
    }
  }, [])
}
