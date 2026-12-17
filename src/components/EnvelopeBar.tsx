import { useEffect, useRef, useState } from 'react'
import {
  CircleCheck,
  CircleHelp,
  OctagonAlert,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react'
import {
  formatAbsPct,
  formatLeverage,
  formatSignedPct,
  formatUsd,
} from '../lib/format'
import type { RiskResult, RiskVerdict } from '../lib/riskEngine'

interface EnvelopeBarProps {
  risk: RiskResult
  markPx?: number | null
  /** Clean summary bar for the hero card: no marker labels, metrics or grid lines. */
  compact?: boolean
}

type MarkerId = 'env-low' | 'band-low' | 'anchor' | 'mark' | 'band-high' | 'env-high' | 'liq'

interface MarkerStyle {
  label: string
  value: string
  leader: string
}

interface Marker {
  id: MarkerId
  label: string
  formatted: string
  value: number
  style: MarkerStyle
}

interface PlacedMarker extends Marker {
  xPct: number
  centerPx: number
  widthPx: number
  leftPx: number
  lane: number
}

interface VerdictMeta {
  label: string
  container: string
  text: string
  icon: LucideIcon
}

const VERDICT_META: Record<RiskVerdict, VerdictMeta> = {
  DANGER_INSIDE_ENVELOPE: {
    label: 'Liquidation inside reset envelope',
    container: 'border-risk/45 bg-risk/10',
    text: 'text-risk',
    icon: OctagonAlert,
  },
  SAFE_OUTSIDE_ENVELOPE: {
    label: 'Safe outside full envelope',
    container: 'border-safe/35 bg-safe/10',
    text: 'text-safe',
    icon: CircleCheck,
  },
  CROSS_SHARED_RISK: {
    label: 'Cross margin — shared DEX risk',
    container: 'border-warn/40 bg-warn/10',
    text: 'text-warn',
    icon: ShieldAlert,
  },
  LIQUIDATION_UNKNOWN: {
    label: 'Liquidation price unavailable',
    container: 'border-risk/45 bg-risk/10',
    text: 'text-risk',
    icon: CircleHelp,
  },
}

const MARKER_STYLES: Record<'env' | 'band' | 'anchor' | 'mark' | 'liq', MarkerStyle> = {
  env: {
    label: 'text-muted',
    value: 'text-text',
    leader: 'bg-border-strong',
  },
  band: {
    label: 'text-warn/90',
    value: 'text-warn',
    leader: 'bg-warn/45',
  },
  anchor: {
    label: 'text-warn',
    value: 'text-warn',
    leader: 'bg-warn/75',
  },
  mark: {
    label: 'text-bright',
    value: 'text-bright',
    leader: 'bg-bright/60',
  },
  liq: {
    label: 'text-risk',
    value: 'text-risk',
    leader: 'bg-risk',
  },
}

const MARKER_ORDER: Record<MarkerId, number> = {
  'env-low': 0,
  'band-low': 1,
  anchor: 2,
  mark: 3,
  'band-high': 4,
  'env-high': 5,
  liq: 6,
}

const LANE_HEIGHT = 32
const LABEL_GAP = 8
const CHAR_WIDTH_LABEL = 6.2
const CHAR_WIDTH_VALUE = 6.9
const LABEL_PADDING = 14
const TOP_LABEL_SPACE = 2

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function getVerdictMessage(risk: RiskResult): string {
  const liq = risk.liquidationPx
  const edge = formatUsd(risk.dangerousEdgePx)
  const edgeName = risk.side === 'LONG' ? 'floor' : 'ceiling'
  const distance = risk.distanceToEdgePct

  switch (risk.verdict) {
    case 'DANGER_INSIDE_ENVELOPE':
      return `Liquidation ${formatUsd(liq)} sits inside the full ${risk.maxResets}-reset envelope (${edgeName} ${edge}). An oracle catch-up can take it out.`
    case 'SAFE_OUTSIDE_ENVELOPE':
      return `Liquidation ${formatUsd(liq)} sits ${formatAbsPct(distance ?? 0)} beyond the full ${risk.maxResets}-reset envelope ${edgeName} ${edge}.`
    case 'CROSS_SHARED_RISK':
      if (liq === null) {
        return 'No position-level liquidation price at current equity. Cross margin is shared across the entire xyz DEX.'
      }
      if (risk.insideEnvelope) {
        return `Liquidation ${formatUsd(liq)} is inside the full envelope, and cross margin is shared across the entire xyz DEX.`
      }
      return `Liquidation ${formatUsd(liq)} is beyond this market's full envelope, but other xyz positions can still drain shared cross collateral.`
    case 'LIQUIDATION_UNKNOWN':
      return 'No liquidation price is available for this isolated position, so envelope distance cannot be measured.'
  }
}

function getDistanceSubLabel(distance: number | null): string {
  if (distance === null) return 'no liquidation price'
  if (distance > 0) return 'beyond edge / cushion'
  if (distance < 0) return 'inside edge / breach'
  return 'exactly on the edge'
}

function buildMarkers(risk: RiskResult, markPx: number | null): Marker[] {
  const markers: Marker[] = [
    {
      id: 'env-low',
      label: 'Envelope Low',
      formatted: formatUsd(risk.envelopeLow),
      value: risk.envelopeLow,
      style: MARKER_STYLES.env,
    },
    {
      id: 'band-low',
      label: 'Band Low',
      formatted: formatUsd(risk.currentBandLow),
      value: risk.currentBandLow,
      style: MARKER_STYLES.band,
    },
    {
      id: 'anchor',
      label: 'Anchor A0',
      formatted: formatUsd(risk.anchorPx),
      value: risk.anchorPx,
      style: MARKER_STYLES.anchor,
    },
    {
      id: 'band-high',
      label: 'Band High',
      formatted: formatUsd(risk.currentBandHigh),
      value: risk.currentBandHigh,
      style: MARKER_STYLES.band,
    },
    {
      id: 'env-high',
      label: 'Envelope High',
      formatted: formatUsd(risk.envelopeHigh),
      value: risk.envelopeHigh,
      style: MARKER_STYLES.env,
    },
  ]

  if (markPx !== null) {
    markers.push({
      id: 'mark',
      label: 'Current Mark',
      formatted: formatUsd(markPx),
      value: markPx,
      style: MARKER_STYLES.mark,
    })
  }

  if (risk.liquidationPx !== null) {
    markers.push({
      id: 'liq',
      label: 'LIQ',
      formatted: formatUsd(risk.liquidationPx),
      value: risk.liquidationPx,
      style: MARKER_STYLES.liq,
    })
  }

  return markers
}

function layoutMarkers(
  markers: Marker[],
  width: number,
  domainLow: number,
  domainHigh: number,
): PlacedMarker[] {
  const domainSpan = domainHigh - domainLow

  const measured = markers
    .map((marker) => {
      const rawPct = ((marker.value - domainLow) / domainSpan) * 100
      const xPct = clamp(rawPct, 0, 100)
      const centerPx = (xPct / 100) * width
      const widthPx =
        Math.max(marker.label.length * CHAR_WIDTH_LABEL, marker.formatted.length * CHAR_WIDTH_VALUE) +
        LABEL_PADDING
      return { ...marker, xPct, centerPx, widthPx }
    })
    .sort((a, b) => a.centerPx - b.centerPx || MARKER_ORDER[a.id] - MARKER_ORDER[b.id])

  const laneEnds: number[] = []

  return measured.map((marker) => {
    const maxLeft = Math.max(0, width - marker.widthPx)
    const leftPx = clamp(marker.centerPx - marker.widthPx / 2, 0, maxLeft)
    const rightPx = leftPx + marker.widthPx

    let lane = 0
    while (lane < laneEnds.length && laneEnds[lane] + LABEL_GAP > leftPx) {
      lane += 1
    }
    laneEnds[lane] = rightPx

    return { ...marker, leftPx, lane, widthPx: marker.widthPx }
  })
}

interface MetricProps {
  label: string
  value: string
  sub: string
  tone?: 'neutral' | 'warn' | 'safe' | 'risk'
  className?: string
}

const METRIC_TONE: Record<NonNullable<MetricProps['tone']>, string> = {
  neutral: 'text-bright',
  warn: 'text-warn',
  safe: 'text-safe',
  risk: 'text-risk',
}

function Metric({ label, value, sub, tone = 'neutral', className = '' }: MetricProps) {
  return (
    <div className={`min-w-0 ${className}`}>
      <div className="label">{label}</div>
      <div className={`mt-1 text-[14px] font-semibold leading-none tabular-nums ${METRIC_TONE[tone]}`}>
        {value}
      </div>
      <div className="mt-1.5 text-[10px] leading-tight text-dim">{sub}</div>
    </div>
  )
}

/**
 * Horizontal instrument: full envelope, current band, anchor, mark and a thick
 * red LIQ needle on one axis, followed by the one-line verdict and key figures.
 */
export function EnvelopeBar({ risk, markPx = risk.markPx, compact = false }: EnvelopeBarProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const element = containerRef.current
    if (!element) return

    const updateWidth = () => setWidth(element.getBoundingClientRect().width)
    updateWidth()

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateWidth)
      return () => window.removeEventListener('resize', updateWidth)
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0]
      if (entry) setWidth(entry.contentRect.width)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  // Keep the envelope readable when a cross liquidation price is astronomically
  // far away: the domain extends at most 1.5x the envelope width past each edge,
  // and the LIQ needle pins to the scale boundary instead of squashing the band.
  const envelopeSpan = Math.max(risk.envelopeHigh - risk.envelopeLow, Number.EPSILON)
  const outerLimit = envelopeSpan * 1.5
  const candidates = [risk.envelopeLow, risk.envelopeHigh, risk.anchorPx]
  if (markPx !== null) candidates.push(markPx)
  if (risk.liquidationPx !== null) candidates.push(risk.liquidationPx)

  const rawLow = Math.min(...candidates)
  const rawHigh = Math.max(...candidates)
  const boundedLow = Math.max(rawLow, risk.envelopeLow - outerLimit)
  const boundedHigh = Math.min(rawHigh, risk.envelopeHigh + outerLimit)
  const boundedSpan = Math.max(boundedHigh - boundedLow, Number.EPSILON)
  const padding = boundedSpan * 0.04
  const domainLow = boundedLow - padding
  const domainHigh = boundedHigh + padding
  const domainSpan = domainHigh - domainLow

  const xPct = (value: number) => clamp(((value - domainLow) / domainSpan) * 100, 0, 100)
  const envLowPct = xPct(risk.envelopeLow)
  const envHighPct = xPct(risk.envelopeHigh)
  const bandLowPct = xPct(risk.currentBandLow)
  const bandHighPct = xPct(risk.currentBandHigh)

  const liqPct = risk.liquidationPx !== null ? xPct(risk.liquidationPx) : null
  const markPct = markPx !== null ? xPct(markPx) : null

  const markers = buildMarkers(risk, markPx)
  const placed = width > 0 ? layoutMarkers(markers, width, domainLow, domainHigh) : []
  const laneCount = placed.length > 0 ? Math.max(...placed.map((marker) => marker.lane)) + 1 : 0
  const labelsHeight = laneCount > 0 ? laneCount * LANE_HEIGHT + TOP_LABEL_SPACE : 0

  const verdict = VERDICT_META[risk.verdict]
  const VerdictIcon = verdict.icon
  const distance = risk.distanceToEdgePct
  const distanceTone: MetricProps['tone'] =
    distance === null ? 'neutral' : distance > 0 ? 'safe' : 'risk'
  const leverageValue =
    risk.currentLeverage !== null ? `${formatLeverage(risk.currentLeverage)}×` : '—'
  const leverageSub = risk.isCross ? 'cross margin / shared' : 'isolated margin'
  const stepsLabel = risk.maxResets === 1 ? '2 band steps' : `${risk.maxResets + 1} band steps`

  if (compact) {
    return (
      <div className="w-full">
        <div
          className="relative h-5 w-full overflow-hidden rounded-sm border border-border bg-surface-2"
          role="img"
          aria-label={`Off-hours envelope from ${formatUsd(risk.envelopeLow)} to ${formatUsd(risk.envelopeHigh)} around anchor ${formatUsd(risk.anchorPx)}, ${risk.side} liquidation ${formatUsd(risk.liquidationPx)}`}
        >
          <div
            aria-hidden="true"
            className="absolute inset-y-0 bg-warn/[0.14]"
            style={{ left: `${envLowPct}%`, width: `${Math.max(envHighPct - envLowPct, 0)}%` }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-y-0 bg-warn/[0.34]"
            style={{ left: `${bandLowPct}%`, width: `${Math.max(bandHighPct - bandLowPct, 0)}%` }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-y-0 z-10 w-px -translate-x-1/2 bg-warn"
            style={{ left: `${xPct(risk.anchorPx)}%` }}
          />
          {markPct !== null ? (
            <div
              aria-hidden="true"
              className="absolute inset-y-[3px] z-10 w-[2px] -translate-x-1/2 bg-text"
              style={{ left: `${markPct}%` }}
            />
          ) : null}
          {liqPct !== null ? (
            <div
              aria-hidden="true"
              className="absolute inset-y-0 z-20 w-[3px] -translate-x-1/2 bg-risk"
              style={{ left: `${liqPct}%` }}
            />
          ) : null}
        </div>

        <div className="mt-2 flex items-center justify-between gap-2 font-mono text-[10px] text-dim tabular-nums">
          <span>{formatUsd(risk.envelopeLow)}</span>
          <span className="text-faint">A0 {formatUsd(risk.anchorPx)}</span>
          <span>{formatUsd(risk.envelopeHigh)}</span>
        </div>

        <div
          className={`mt-3 inline-flex max-w-full items-center gap-1.5 rounded-md border px-2.5 py-1.5 ${verdict.container}`}
          title={getVerdictMessage(risk)}
        >
          <VerdictIcon size={13} className={`shrink-0 ${verdict.text}`} aria-hidden="true" />
          <span className={`truncate font-display text-[12.5px] font-bold ${verdict.text}`}>
            {verdict.label}
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className="w-full">
      <div ref={containerRef} className="w-full">
        <div className="relative" style={{ height: labelsHeight }}>
          {placed.map((marker) => {
            const lineX = clamp(marker.centerPx - marker.leftPx, 1, Math.max(1, marker.widthPx - 1))
            return (
              <div
                key={marker.id}
                className="absolute bottom-0"
                style={{
                  left: marker.leftPx,
                  width: marker.widthPx,
                  height: (marker.lane + 1) * LANE_HEIGHT,
                }}
              >
                <div
                  aria-hidden="true"
                  className={`absolute bottom-0 w-px ${marker.style.leader}`}
                  style={{ left: lineX, height: marker.lane * LANE_HEIGHT + 4 }}
                />
                <div
                  className="absolute left-0 right-0 z-10 bg-surface px-1"
                  style={{ bottom: marker.lane * LANE_HEIGHT + 4 }}
                >
                  <div
                    className={`whitespace-nowrap text-[9px] font-semibold uppercase leading-[1.2] tracking-[0.08em] ${marker.style.label}`}
                  >
                    {marker.label}
                  </div>
                  <div
                    className={`mt-0.5 whitespace-nowrap text-[11px] font-semibold leading-[1.15] tabular-nums ${marker.style.value}`}
                  >
                    {marker.formatted}
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        <div
          className="relative h-[54px] w-full border-y border-border bg-bg"
          role="img"
          aria-label={`Off-hours envelope from ${formatUsd(risk.envelopeLow)} to ${formatUsd(risk.envelopeHigh)} around anchor ${formatUsd(risk.anchorPx)}, ${risk.side} liquidation ${formatUsd(risk.liquidationPx)}`}
        >
          <div aria-hidden="true" className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-border" />
          {[25, 50, 75].map((gridPct) => (
            <div
              key={gridPct}
              aria-hidden="true"
              className="absolute inset-y-0 w-px bg-border/70"
              style={{ left: `${gridPct}%` }}
            />
          ))}

          {/* Full k-reset envelope */}
          <div
            aria-hidden="true"
            className="absolute inset-y-[8px] border-x border-warn/45 bg-warn/[0.07]"
            style={{ left: `${envLowPct}%`, width: `${Math.max(envHighPct - envLowPct, 0)}%` }}
          />
          {/* Current ±b band */}
          <div
            aria-hidden="true"
            className="absolute inset-y-[8px] border-x border-warn/70 bg-warn/[0.16]"
            style={{ left: `${bandLowPct}%`, width: `${Math.max(bandHighPct - bandLowPct, 0)}%` }}
          />

          {/* Anchor A0 */}
          <div
            aria-hidden="true"
            className="absolute inset-y-0 z-10 w-px -translate-x-1/2 bg-warn/90"
            style={{ left: `${xPct(risk.anchorPx)}%` }}
          />

          {/* Current mark */}
          {markPct !== null ? (
            <div
              aria-hidden="true"
              className="absolute inset-y-[4px] z-10 w-[2px] -translate-x-1/2 bg-bright"
              style={{ left: `${markPct}%` }}
            />
          ) : null}

          {/* Thick red liquidation needle */}
          {liqPct !== null ? (
            <div
              aria-hidden="true"
              data-testid="liq-marker"
              className="absolute inset-y-0 z-20 w-[3px] -translate-x-1/2 bg-risk"
              style={{ left: `${liqPct}%` }}
            >
              <span className="absolute -top-px left-1/2 h-[5px] w-[9px] -translate-x-1/2 bg-risk" />
              <span className="absolute -bottom-px left-1/2 h-[5px] w-[9px] -translate-x-1/2 bg-risk" />
            </div>
          ) : null}
        </div>
      </div>

      <div className={`mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 border px-3 py-2 ${verdict.container}`}>
        <div className="flex items-center gap-2">
          <VerdictIcon size={15} className={verdict.text} aria-hidden="true" />
          <span className={`font-display text-[13px] font-bold ${verdict.text}`}>
            {verdict.label}
          </span>
        </div>

        {risk.verdict === 'CROSS_SHARED_RISK' && risk.insideEnvelope !== null ? (
          <span
            className={`badge ${
              risk.insideEnvelope
                ? 'border-risk/50 bg-risk/10 text-risk'
                : 'border-safe/35 bg-safe/10 text-safe'
            }`}
          >
            {risk.insideEnvelope ? 'LIQ INSIDE ENVELOPE' : 'LIQ OUTSIDE ENVELOPE'}
          </span>
        ) : null}

        <p className="w-full text-[11px] leading-relaxed text-muted lg:w-auto lg:flex-1 lg:border-l lg:border-border-strong/70 lg:pl-3">
          {getVerdictMessage(risk)}
        </p>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-border pt-3 sm:grid-cols-3 xl:grid-cols-5">
        <Metric label="Current leverage" value={leverageValue} sub={leverageSub} />
        <Metric
          label="Band cell width"
          value={`±${formatAbsPct(risk.bandWidthPct)}`}
          sub={`1 / ${formatLeverage(risk.maxLeverage)}× max leverage`}
        />
        <Metric
          label="Resets"
          value={`k = ${risk.maxResets}`}
          sub={stepsLabel}
        />
        <Metric
          label="Max adverse move"
          value={formatUsd(risk.dangerousEdgePx)}
          sub={`${formatSignedPct(risk.adverseEdgeMovePct)} from A0 / ${
            risk.dangerousEdgeSide === 'FLOOR' ? 'floor' : 'ceiling'
          }`}
          tone="warn"
        />
        <Metric
          label="Liq distance to edge"
          value={distance !== null ? formatSignedPct(distance) : '—'}
          sub={getDistanceSubLabel(distance)}
          tone={distanceTone}
          className="col-span-2 sm:col-span-1"
        />
      </div>
    </div>
  )
}
