import { useEffect, useState } from 'react'

/** The current time in Unix seconds, refreshed every minute and when the page becomes visible again. */
export function useMinute(): number {
  const [now, setNow] = useState(() => Date.now() / 1000)
  useEffect(() => {
    const refresh = () => setNow(Date.now() / 1000)
    const timer = setInterval(refresh, 60_000)
    document.addEventListener('visibilitychange', refresh)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', refresh) }
  }, [])
  return now
}
