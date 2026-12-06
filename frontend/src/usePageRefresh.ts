import { useEffect, useReducer } from 'react'

// A page includes revision in its data-loading effect. Bumping it loads fresh data
// after a saved change or when the reader comes back from another tab.
export function usePageRefresh() {
  const [revision, reload] = useReducer((previous: number) => previous + 1, 0)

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
