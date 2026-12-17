import { useEffect, useState } from 'react'

/** Wall clock that re-renders on an interval; defaults to once per second. */
export function useNow(intervalMs = 1000): number {
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), intervalMs)
    return () => window.clearInterval(timer)
  }, [intervalMs])

  return nowMs
}
