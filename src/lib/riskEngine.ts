export type PositionSide = 'LONG' | 'SHORT'

export type RiskVerdict =
  | 'DANGER_INSIDE_ENVELOPE'
  | 'SAFE_OUTSIDE_ENVELOPE'
  | 'CROSS_SHARED_RISK'
  | 'LIQUIDATION_UNKNOWN'

export type RiskTone = 'risk' | 'warn' | 'safe' | 'neutral'

export interface RiskInput {
  /** Anchor price A0: close of the last external session, or live oraclePx for a projection. */
  anchorPx: number
  /** Current mark, used only for display/reference. */
  markPx?: number | null
  /** Strictly from the live xyz API. */
  maxLeverage: number
  /** Number of band resets k. */
  maxResets: number
  side: PositionSide
  /** Position liquidation price; null when the venue does not publish one. */
  liquidationPx?: number | null
  leverageType?: 'cross' | 'isolated' | string | null
  /** Current leverage (position leverage or simulator input). */
  leverage?: number | null
}

export interface RiskResult {
  side: PositionSide
  anchorPx: number
  markPx: number | null
  maxLeverage: number
  /** b = 1 / maxLeverage */
  bandHalfWidth: number
  bandWidthPct: number
  currentBandLow: number
  currentBandHigh: number
  envelopeLow: number
  envelopeHigh: number
  /** Envelope bounds relative to anchor, in percent (negative / positive). */
  envelopeLowPct: number
  envelopeHighPct: number
  maxResets: number
  /** Envelope edge on the adverse side: envelopeLow for LONG, envelopeHigh for SHORT. */
  dangerousEdgePx: number
  dangerousEdgeSide: 'FLOOR' | 'CEILING'
  /** Adverse move from anchor to the dangerous edge, in percent (negative for LONG, positive for SHORT). */
  adverseEdgeMovePct: number
  liquidationPx: number | null
  leverageType: 'cross' | 'isolated'
  isCross: boolean
  currentLeverage: number | null
  /** True when liquidation is at or inside the full k-reset envelope. Null when no liq price. */
  insideEnvelope: boolean | null
  /**
   * Signed distance from liquidationPx to the dangerous envelope edge, as % of liquidationPx.
   * Positive = liquidation sits beyond the edge (cushion); negative = inside (breach).
   */
  distanceToEdgePct: number | null
  verdict: RiskVerdict
  tone: RiskTone
}

function assertFinitePositive(value: number, label: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${label} must be a positive number.`)
  }
}

/**
 * Core off-hours risk model.
 *
 *   b = 1 / maxLeverage
 *   currentBandLow  = A0 * (1 - b)
 *   currentBandHigh = A0 * (1 + b)
 *   envelopeLow     = A0 * (1 - b)^(k + 1)
 *   envelopeHigh    = A0 * (1 + b)^(k + 1)
 *
 * A LONG is unsafe when liquidationPx >= envelopeLow.
 * A SHORT is unsafe when liquidationPx <= envelopeHigh.
 * Cross positions are always flagged CROSS_SHARED_RISK because xyz collateral
 * is shared across the whole DEX.
 */
export function evaluatePositionRisk(input: RiskInput): RiskResult {
  assertFinitePositive(input.anchorPx, 'anchorPx')
  assertFinitePositive(input.maxLeverage, 'maxLeverage')
  if (!Number.isFinite(input.maxResets) || input.maxResets < 0) {
    throw new Error('maxResets must be zero or a positive number.')
  }
  if (input.side !== 'LONG' && input.side !== 'SHORT') {
    throw new Error('side must be LONG or SHORT.')
  }

  const k = Math.floor(input.maxResets)
  const b = 1 / input.maxLeverage
  const steps = k + 1
  const anchorPx = input.anchorPx

  const currentBandLow = anchorPx * (1 - b)
  const currentBandHigh = anchorPx * (1 + b)
  const envelopeLow = anchorPx * Math.pow(1 - b, steps)
  const envelopeHigh = anchorPx * Math.pow(1 + b, steps)

  const isLong = input.side === 'LONG'
  const dangerousEdgePx = isLong ? envelopeLow : envelopeHigh
  const dangerousEdgeSide = isLong ? 'FLOOR' : 'CEILING'
  const adverseEdgeMovePct = (dangerousEdgePx / anchorPx - 1) * 100

  const isCross = input.leverageType === 'cross'
  const liquidationPx =
    input.liquidationPx != null && Number.isFinite(input.liquidationPx) && input.liquidationPx > 0
      ? input.liquidationPx
      : null

  let insideEnvelope: boolean | null = null
  let distanceToEdgePct: number | null = null

  if (liquidationPx !== null) {
    // Relative epsilon so an exact boundary hit is not decided by float noise
    // (e.g. 100 * 1.1^2 = 121.00000000000001).
    const EDGE_EPSILON = 1e-9
    insideEnvelope = isLong
      ? liquidationPx >= envelopeLow * (1 - EDGE_EPSILON)
      : liquidationPx <= envelopeHigh * (1 + EDGE_EPSILON)

    // Positive when liquidation is farther from the anchor than the envelope edge.
    const cushion = isLong
      ? (envelopeLow - liquidationPx) / liquidationPx
      : (liquidationPx - envelopeHigh) / liquidationPx
    distanceToEdgePct = cushion * 100
    if (Math.abs(distanceToEdgePct) < 1e-7) distanceToEdgePct = 0
  }

  let verdict: RiskVerdict
  if (isCross) {
    verdict = 'CROSS_SHARED_RISK'
  } else if (liquidationPx === null) {
    verdict = 'LIQUIDATION_UNKNOWN'
  } else if (insideEnvelope) {
    verdict = 'DANGER_INSIDE_ENVELOPE'
  } else {
    verdict = 'SAFE_OUTSIDE_ENVELOPE'
  }

  const tone: RiskTone =
    verdict === 'DANGER_INSIDE_ENVELOPE' || verdict === 'LIQUIDATION_UNKNOWN'
      ? 'risk'
      : verdict === 'CROSS_SHARED_RISK'
        ? 'warn'
        : 'safe'

  const currentLeverage =
    input.leverage != null && Number.isFinite(input.leverage) && input.leverage > 0
      ? input.leverage
      : null

  return {
    side: input.side,
    anchorPx,
    markPx:
      input.markPx != null && Number.isFinite(input.markPx) && input.markPx > 0
        ? input.markPx
        : null,
    maxLeverage: input.maxLeverage,
    bandHalfWidth: b,
    bandWidthPct: b * 100,
    currentBandLow,
    currentBandHigh,
    envelopeLow,
    envelopeHigh,
    envelopeLowPct: (envelopeLow / anchorPx - 1) * 100,
    envelopeHighPct: (envelopeHigh / anchorPx - 1) * 100,
    maxResets: k,
    dangerousEdgePx,
    dangerousEdgeSide,
    adverseEdgeMovePct,
    liquidationPx,
    leverageType: isCross ? 'cross' : 'isolated',
    isCross,
    currentLeverage,
    insideEnvelope,
    distanceToEdgePct,
    verdict,
    tone,
  }
}

/** Alias kept for call sites that prefer the shorter name. */
export const calculateRisk = evaluatePositionRisk

/**
 * Rough isolated-margin liquidation estimate from leverage, ignoring fees and
 * maintenance margin. LONG: entry * (1 - 1/L); SHORT: entry * (1 + 1/L).
 */
export function estimateLiquidationPrice(
  entryPx: number,
  leverage: number,
  side: PositionSide,
): number | null {
  if (
    !Number.isFinite(entryPx) ||
    entryPx <= 0 ||
    !Number.isFinite(leverage) ||
    leverage < 1
  ) {
    return null
  }
  const offset = 1 / leverage
  const price = side === 'LONG' ? entryPx * (1 - offset) : entryPx * (1 + offset)
  return Number.isFinite(price) && price > 0 ? price : null
}

/** Inverse of estimateLiquidationPrice: effective leverage implied by a liquidation price. */
export function impliedLeverageFromLiquidation(
  entryPx: number,
  liquidationPx: number,
  side: PositionSide,
): number | null {
  if (
    !Number.isFinite(entryPx) ||
    entryPx <= 0 ||
    !Number.isFinite(liquidationPx) ||
    liquidationPx <= 0
  ) {
    return null
  }
  const validSide = side === 'LONG' ? liquidationPx < entryPx : liquidationPx > entryPx
  if (!validSide) return null
  return entryPx / Math.abs(entryPx - liquidationPx)
}
