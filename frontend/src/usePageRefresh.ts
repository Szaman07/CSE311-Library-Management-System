import { useEffect, useState } from 'react'

// Every page puts revision in its data-loading effect.
// Calling reload() adds 1 to revision, which fetches fresh data after a change
// or when the user switches back to this browser tab.
export function usePageRefresh() {
  const [revision, setRevision] = useState(0)

  function reload() {
    setRevision(previous => previous + 1)
  }

  useEffect(() => {
    function reloadVisiblePage() {
      if (document.visibilityState === 'visible') reload()
    }
    window.addEventListener('focus', reload)
    document.addEventListener('visibilitychange', reloadVisiblePage)
    return () => {
      window.removeEventListener('focus', reload)
      document.removeEventListener('visibilitychange', reloadVisiblePage)
    }
  }, [])

  return { revision, reload }
}
