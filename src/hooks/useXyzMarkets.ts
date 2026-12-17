import { useCallback, useEffect, useRef, useState } from 'react'
import { getErrorMessage } from '../lib/format'
import { fetchXyzMarkets, type XyzMarket } from '../lib/hlClient'

const REFRESH_INTERVAL_MS = 30_000

export interface XyzMarketsState {
  markets: XyzMarket[]
  loading: boolean
  refreshing: boolean
  error: string | null
  lastUpdated: number | null
  refresh: () => void
}

export function useXyzMarkets(): XyzMarketsState {
  const [markets, setMarkets] = useState<XyzMarket[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lastUpdated, setLastUpdated] = useState<number | null>(null)
  const requestIdRef = useRef(0)

  const load = useCallback(async (silent: boolean) => {
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId

    if (silent) {
      setRefreshing(true)
    } else {
      setLoading(true)
    }
    setError(null)

    try {
      const nextMarkets = await fetchXyzMarkets()
      if (requestId !== requestIdRef.current) return
      setMarkets(nextMarkets)
      setLastUpdated(Date.now())
    } catch (loadError) {
      if (requestId !== requestIdRef.current) return
      setError(getErrorMessage(loadError))
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false)
        setRefreshing(false)
      }
    }
  }, [])

  useEffect(() => {
    void load(false)
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(true)
    }, REFRESH_INTERVAL_MS)
    return () => window.clearInterval(timer)
  }, [load])

  const refresh = useCallback(() => {
    void load(false)
  }, [load])

  return { markets, loading, refreshing, error, lastUpdated, refresh }
}
