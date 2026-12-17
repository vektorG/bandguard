import { useCallback, useEffect, useState } from 'react'
import { getMarketProfile, type MarketProfile } from '../lib/config'
import { getErrorMessage } from '../lib/format'
import { fetchAnchorClosePx, type XyzMarket } from '../lib/hlClient'
import { formatEtDateTime, getSessionStatus, type SessionStatus } from '../lib/sessionTime'

const MAX_CACHE_ENTRIES = 256
const anchorCache = new Map<string, number>()

function cacheKey(coin: string, closeTimestampMs: number): string {
  return `${coin}|${closeTimestampMs}`
}

export type AnchorSource = 'oracle-live' | 'candle-close'

export interface AnchorPriceState {
  status: 'loading' | 'ready' | 'error'
  price: number | null
  source: AnchorSource | null
  /** True when the envelope is a forecast built from the live oracle instead of a settled close. */
  simulated: boolean
  closeTimestampMs: number
  error: string | null
  profile: MarketProfile
  session: SessionStatus
  retry: () => void
}

interface AnchorRequest {
  key: string
  status: 'loading' | 'error'
  error: string | null
}

const EMPTY_REQUEST: AnchorRequest = { key: '', status: 'loading', error: null }

/**
 * Resolves anchor A0 for a market:
 * - external live: current oraclePx (projection only, flagged as simulated);
 * - off-hours: close of the last 5m candle at the most recent external close.
 */
export function useAnchorPrice(
  market: XyzMarket | null | undefined,
  nowMs: number,
): AnchorPriceState {
  const coin = market?.name ?? null
  const profile = getMarketProfile(coin ?? '')
  const session = getSessionStatus(profile.session, nowMs)
  const isLive = session.status === 'EXTERNAL_LIVE'
  const closeTimestampMs = session.lastExternalCloseMs
  const key = coin ? cacheKey(coin, closeTimestampMs) : ''
  const oraclePx = market?.oraclePx ?? null

  const [request, setRequest] = useState<AnchorRequest>(EMPTY_REQUEST)
  const [retryNonce, setRetryNonce] = useState(0)

  useEffect(() => {
    if (!coin || isLive || anchorCache.has(key)) return

    let cancelled = false
    setRequest({ key, status: 'loading', error: null })

    fetchAnchorClosePx(coin, closeTimestampMs)
      .then((price) => {
        if (cancelled) return
        if (price === null) {
          setRequest({
            key,
            status: 'error',
            error: `No 5m candle close found at ${formatEtDateTime(closeTimestampMs)}.`,
          })
          return
        }

        if (anchorCache.size >= MAX_CACHE_ENTRIES) {
          const oldestKey = anchorCache.keys().next().value
          if (oldestKey !== undefined) anchorCache.delete(oldestKey)
        }
        anchorCache.set(key, price)
        setRequest({ key, status: 'loading', error: null })
      })
      .catch((error: unknown) => {
        if (cancelled) return
        setRequest({ key, status: 'error', error: getErrorMessage(error) })
      })

    return () => {
      cancelled = true
    }
  }, [coin, isLive, key, closeTimestampMs, retryNonce])

  const retry = useCallback(() => {
    if (!key) return
    anchorCache.delete(key)
    setRetryNonce((nonce) => nonce + 1)
  }, [key])

  const base = { profile, session, closeTimestampMs, retry }

  if (!coin || !market) {
    return {
      ...base,
      status: 'loading',
      price: null,
      source: null,
      simulated: false,
      error: null,
    }
  }

  if (isLive) {
    if (oraclePx === null) {
      return {
        ...base,
        status: 'error',
        price: null,
        source: null,
        simulated: false,
        error: `Live oraclePx is unavailable for ${coin}.`,
      }
    }
    return {
      ...base,
      status: 'ready',
      price: oraclePx,
      source: 'oracle-live',
      simulated: true,
      error: null,
    }
  }

  const cached = anchorCache.get(key)
  if (cached !== undefined) {
    return {
      ...base,
      status: 'ready',
      price: cached,
      source: 'candle-close',
      simulated: false,
      error: null,
    }
  }

  if (request.key === key && request.status === 'error') {
    return {
      ...base,
      status: 'error',
      price: null,
      source: null,
      simulated: false,
      error: request.error,
    }
  }

  return {
    ...base,
    status: 'loading',
    price: null,
    source: null,
    simulated: false,
    error: null,
  }
}
