const compactUsdFormatter = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  notation: 'compact',
  maximumFractionDigits: 2,
})

const integerFormatter = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
})

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  if (typeof error === 'string' && error) return error
  return 'Unexpected error.'
}

/** Price with a sensible precision for both BTC-sized and micro-cap assets. */
export function formatPrice(value: number): string {
  if (!Number.isFinite(value)) return '—'
  const abs = Math.abs(value)
  let minimumFractionDigits = 0
  let maximumFractionDigits = 2

  if (abs >= 1000) {
    minimumFractionDigits = 2
    maximumFractionDigits = 2
  } else if (abs >= 1) {
    minimumFractionDigits = 2
    maximumFractionDigits = 4
  } else if (abs >= 0.01) {
    minimumFractionDigits = 2
    maximumFractionDigits = 5
  } else if (abs > 0) {
    minimumFractionDigits = 2
    maximumFractionDigits = 8
  }

  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(value)
}

export function formatUsd(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—'
  const sign = value < 0 ? '-' : ''
  return `${sign}$${formatPrice(Math.abs(value))}`
}

/** OI notional in compact USD, e.g. $461.7M. */
export function formatUsdCompact(value: number): string {
  if (!Number.isFinite(value)) return '—'
  if (Math.abs(value) < 1000) return `$${formatPrice(value)}`
  return compactUsdFormatter.format(value)
}

export function formatSignedPct(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—'
  const threshold = 0.5 * 10 ** -digits
  const sign = value > threshold ? '+' : value < -threshold ? '-' : ''
  return `${sign}${Math.abs(value).toFixed(digits)}%`
}

export function formatAbsPct(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—'
  return `${Math.abs(value).toFixed(digits)}%`
}

/** Position size without forced trailing zeros. */
export function formatSize(value: number): string {
  if (!Number.isFinite(value)) return '—'
  return new Intl.NumberFormat('en-US', { maximumFractionDigits: 8 }).format(value)
}

export function formatLeverage(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—'
  return Number(value.toFixed(2)).toString()
}

/** Plain numeric string for a controlled input, without grouping separators. */
export function formatInputNumber(value: number): string {
  if (!Number.isFinite(value)) return ''
  return Number(value.toFixed(8)).toString()
}

export function formatInteger(value: number): string {
  return integerFormatter.format(value)
}

/** Parse user-entered numbers, tolerating "$", spaces and decimal commas. */
export function parseNumericInput(raw: string): number | null {
  let cleaned = raw.trim().replace(/[$_\s]/g, '')
  if (cleaned === '') return null
  if (cleaned.includes(',') && !cleaned.includes('.')) {
    cleaned = cleaned.replace(',', '.')
  } else {
    cleaned = cleaned.replace(/,/g, '')
  }
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null
  const value = Number(cleaned)
  return Number.isFinite(value) ? value : null
}

export function truncateAddress(address: string, head = 6, tail = 4): string {
  if (address.length <= head + tail + 1) return address
  return `${address.slice(0, head)}...${address.slice(-tail)}`
}
