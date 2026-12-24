export type SessionProfile = 'US_EQUITY' | 'US_INDEX'

/**
 * US equity/index full-day market holidays in America/New_York (`YYYY-MM-DD`).
 * Both xyz session profiles treat these dates as fully closed.
 */
export const US_MARKET_HOLIDAYS_ET: readonly string[] = Object.freeze([
  '2026-12-25', // Christmas Day
  '2027-01-01', // New Year's Day
  '2027-01-18', // MLK Jr. Day
  '2027-02-15', // Presidents' Day
  '2027-03-26', // Good Friday
  '2027-05-31', // Memorial Day
  '2027-06-18', // Juneteenth observed
  '2027-07-05', // Independence Day observed
  '2027-09-06', // Labor Day
  '2027-11-25', // Thanksgiving Day
  '2027-12-24', // Christmas observed
])

/**
 * Optional early-close cutoffs in America/New_York (`HH:MM`) keyed by ET date.
 * Once the cutoff passes, the external oracle is treated as closed for the day.
 */
export const US_MARKET_EARLY_CLOSE_ET: Readonly<Record<string, string>> = Object.freeze({
  '2026-12-24': '17:00', // Christmas Eve extended-hours cutoff
})

export interface MarketProfile {
  /** Maximum number of oracle band resets before the external session reopens. */
  maxResets: number
  session: SessionProfile
  /** True when the ticker has no explicit override and uses the conservative fallback. */
  isEstimated?: boolean
}

export interface SessionMeta {
  label: string
  shortLabel: string
  rule: string
  shortRule: string
}

export const SESSION_META: Record<SessionProfile, SessionMeta> = {
  US_EQUITY: {
    label: 'US Equity',
    shortLabel: 'EQUITY',
    rule: 'External oracle active Sun 20:05 ET to Fri 20:00 ET',
    shortRule: 'Oracle Sun 20:05 ET to Fri 20:00 ET',
  },
  US_INDEX: {
    label: 'US Index',
    shortLabel: 'INDEX',
    rule: 'External oracle active Sun 18:00 ET to Fri 17:00 ET, with a daily 17:00-18:00 ET window',
    shortRule: 'Oracle Sun 18:00 ET to Fri 17:00 ET / daily 17:00-18:00 ET window',
  },
}

/**
 * Explicit ticker profiles. `maxResets` is the number of band resets (k)
 * the oracle performs before/while catching up to the external close.
 */
export const XYZ_OVERRIDES: Readonly<Record<string, MarketProfile>> = {
  'xyz:NVDA': { maxResets: 1, session: 'US_EQUITY' },
  'xyz:MSTR': { maxResets: 2, session: 'US_EQUITY' },
  'xyz:AAPL': { maxResets: 1, session: 'US_EQUITY' },
  'xyz:GOOGL': { maxResets: 2, session: 'US_EQUITY' },
  'xyz:CRCL': { maxResets: 1, session: 'US_EQUITY' },
  'xyz:SP500': { maxResets: 1, session: 'US_INDEX' },
  'xyz:BRENTOIL': { maxResets: 2, session: 'US_INDEX' },
}

/** Conservative fallback for every xyz ticker without an explicit override. */
export const FALLBACK_XYZ_PROFILE: Readonly<Required<MarketProfile>> = Object.freeze({
  maxResets: 1,
  session: 'US_EQUITY',
  isEstimated: true,
})

/** Tickers with a hand-specified profile, pinned to the top of the market selector. */
export const PINNED_XYZ_COINS: readonly string[] = Object.keys(XYZ_OVERRIDES)

export const XYZ_PREFIX = 'xyz:'
export const FALLBACK_NOTE =
  'No explicit xyz override for this ticker. Using estimated fallback: 1 reset, US equity session.'

export function toXyzCoin(ticker: string): string {
  const trimmed = ticker.trim()
  return /^xyz:/i.test(trimmed)
    ? `${XYZ_PREFIX}${trimmed.slice(XYZ_PREFIX.length)}`
    : `${XYZ_PREFIX}${trimmed}`
}

export function shortCoin(coin: string): string {
  return coin.trim().replace(/^xyz:/i, '')
}

function canonicalCoin(coin: string): string {
  return `${XYZ_PREFIX}${shortCoin(coin).toUpperCase()}`
}

export function getMarketProfile(coin: string): MarketProfile {
  return XYZ_OVERRIDES[canonicalCoin(coin)] ?? FALLBACK_XYZ_PROFILE
}

export function isPinnedCoin(coin: string): boolean {
  return PINNED_XYZ_COINS.includes(canonicalCoin(coin))
}
