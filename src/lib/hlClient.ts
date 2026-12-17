import type { PositionSide } from './riskEngine'

export const HL_INFO_URL = 'https://api.hyperliquid.xyz/info'
const REQUEST_TIMEOUT_MS = 15_000

export interface XyzMarket {
  name: string
  maxLeverage: number
  /** True when the venue only allows isolated margin (or forbids cross). */
  onlyIsolated: boolean
  markPx: number | null
  oraclePx: number | null
  /** Open interest in base units; multiply by markPx for USD notional. */
  openInterest: number
  funding: number
  dayNtlVlm: number
  isDelisted: boolean
  marginMode?: string
}

export interface XyzPosition {
  coin: string
  side: PositionSide
  size: number
  signedSize: number
  entryPx: number | null
  liquidationPx: number | null
  leverageType: 'cross' | 'isolated'
  leverageValue: number | null
  positionValue: number | null
  unrealizedPnl: number | null
  marginUsed: number | null
}

interface RawUniverseAsset {
  name?: unknown
  maxLeverage?: unknown
  onlyIsolated?: unknown
  isDelisted?: unknown
  marginMode?: unknown
}

interface RawAssetCtx {
  markPx?: unknown
  oraclePx?: unknown
  openInterest?: unknown
  funding?: unknown
  dayNtlVlm?: unknown
}

interface RawCandle {
  t?: unknown
  c?: unknown
}

interface RawPosition {
  coin?: unknown
  szi?: unknown
  entryPx?: unknown
  liquidationPx?: unknown
  leverage?: { type?: unknown; value?: unknown }
  positionValue?: unknown
  unrealizedPnl?: unknown
  marginUsed?: unknown
}

interface RawAssetPosition {
  position?: RawPosition
}

interface RawClearinghouseState {
  assetPositions?: RawAssetPosition[]
}

function toFiniteNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const num = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(num) ? num : null
}

function toPositiveNumber(value: unknown): number | null {
  const num = toFiniteNumber(value)
  return num !== null && num > 0 ? num : null
}

async function hlInfo<T>(body: Record<string, unknown>): Promise<T> {
  let response: Response

  try {
    response = await fetch(HL_INFO_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new Error('Hyperliquid API timed out. Try again.')
    }
    throw new Error('Network error: could not reach api.hyperliquid.xyz.')
  }

  const text = await response.text()

  if (!response.ok) {
    const detail = text.trim().slice(0, 180)
    throw new Error(`Hyperliquid API returned HTTP ${response.status}${detail ? `: ${detail}` : ''}`)
  }

  let payload: unknown
  try {
    payload = JSON.parse(text)
  } catch {
    throw new Error('Hyperliquid API returned a non-JSON response.')
  }

  if (payload && typeof payload === 'object' && 'error' in payload) {
    const apiError = (payload as { error?: unknown }).error
    if (typeof apiError === 'string' && apiError) throw new Error(apiError)
  }

  return payload as T
}

/**
 * Live xyz DEX market metadata and contexts.
 * POST /info { type: "metaAndAssetCtxs", dex: "xyz" }
 */
export async function fetchXyzMarkets(): Promise<XyzMarket[]> {
  const payload = await hlInfo<unknown>({ type: 'metaAndAssetCtxs', dex: 'xyz' })

  if (!Array.isArray(payload) || payload.length < 2) {
    throw new Error('Unexpected metaAndAssetCtxs response from Hyperliquid.')
  }

  const [meta, contexts] = payload as [{ universe?: unknown }, unknown]
  if (!meta || !Array.isArray(meta.universe) || !Array.isArray(contexts)) {
    throw new Error('Unexpected metaAndAssetCtxs response from Hyperliquid.')
  }

  const markets: XyzMarket[] = []

  meta.universe.forEach((rawAsset, index) => {
    if (!rawAsset || typeof rawAsset !== 'object') return
    const asset = rawAsset as RawUniverseAsset
    if (typeof asset.name !== 'string' || !asset.name) return

    const maxLeverage = toFiniteNumber(asset.maxLeverage)
    if (maxLeverage === null || maxLeverage < 1) return

    const rawCtx = contexts[index]
    const ctx: RawAssetCtx =
      rawCtx && typeof rawCtx === 'object' ? (rawCtx as RawAssetCtx) : {}
    const marginMode = typeof asset.marginMode === 'string' ? asset.marginMode : undefined

    markets.push({
      name: asset.name,
      maxLeverage,
      onlyIsolated:
        asset.onlyIsolated === true ||
        marginMode === 'noCross' ||
        marginMode === 'strictIsolated',
      markPx: toPositiveNumber(ctx.markPx),
      oraclePx: toPositiveNumber(ctx.oraclePx),
      openInterest: toFiniteNumber(ctx.openInterest) ?? 0,
      funding: toFiniteNumber(ctx.funding) ?? 0,
      dayNtlVlm: toFiniteNumber(ctx.dayNtlVlm) ?? 0,
      isDelisted: asset.isDelisted === true,
      marginMode,
    })
  })

  if (markets.length === 0) {
    throw new Error('Hyperliquid returned no xyz markets.')
  }

  return markets
}

export function isValidWalletAddress(address: string): boolean {
  return /^0x[a-fA-F0-9]{40}$/.test(address.trim())
}

/**
 * Open positions for an address on the xyz DEX.
 * POST /info { type: "clearinghouseState", user, dex: "xyz" }
 */
export async function fetchUserPositions(address: string): Promise<XyzPosition[]> {
  const user = address.trim()
  if (!isValidWalletAddress(user)) {
    throw new Error('Invalid address. Expected 0x followed by 40 hex characters.')
  }

  const payload = await hlInfo<RawClearinghouseState>({
    type: 'clearinghouseState',
    user,
    dex: 'xyz',
  })

  if (!payload || !Array.isArray(payload.assetPositions)) {
    throw new Error('Unexpected clearinghouseState response from Hyperliquid.')
  }

  const positions: XyzPosition[] = []

  for (const entry of payload.assetPositions) {
    const raw = entry?.position
    if (!raw || typeof raw.coin !== 'string' || !raw.coin) continue

    const signedSize = toFiniteNumber(raw.szi)
    if (signedSize === null || signedSize === 0) continue

    const leverageValue = toFiniteNumber(raw.leverage?.value)
    const leverageType = raw.leverage?.type === 'cross' ? 'cross' : 'isolated'

    positions.push({
      coin: raw.coin,
      side: signedSize > 0 ? 'LONG' : 'SHORT',
      size: Math.abs(signedSize),
      signedSize,
      entryPx: toPositiveNumber(raw.entryPx),
      liquidationPx: toPositiveNumber(raw.liquidationPx),
      leverageType,
      leverageValue,
      positionValue: toFiniteNumber(raw.positionValue),
      unrealizedPnl: toFiniteNumber(raw.unrealizedPnl),
      marginUsed: toFiniteNumber(raw.marginUsed),
    })
  }

  positions.sort((a, b) => (b.positionValue ?? 0) - (a.positionValue ?? 0))
  return positions
}

/**
 * Close price of the last 5m candle starting at or before the session close.
 * POST /info { type: "candleSnapshot", req: { coin, interval: "5m", startTime, endTime } }
 */
export async function fetchAnchorClosePx(
  coin: string,
  closeTimestampMs: number,
): Promise<number | null> {
  const payload = await hlInfo<unknown>({
    type: 'candleSnapshot',
    req: {
      coin,
      interval: '5m',
      startTime: closeTimestampMs - 15 * 60 * 1000,
      endTime: closeTimestampMs + 5 * 60 * 1000,
    },
  })

  if (!Array.isArray(payload) || payload.length === 0) return null

  let latestTimestamp = -Infinity
  let closePrice: number | null = null

  for (const rawCandle of payload as RawCandle[]) {
    if (!rawCandle || typeof rawCandle !== 'object') continue
    const timestamp = toFiniteNumber(rawCandle.t)
    const close = toPositiveNumber(rawCandle.c)
    if (timestamp === null || close === null) continue
    if (timestamp <= closeTimestampMs && timestamp > latestTimestamp) {
      latestTimestamp = timestamp
      closePrice = close
    }
  }

  return closePrice
}
