import {
  ArrowDownRight,
  ArrowUpRight,
  FlaskConical,
  LoaderCircle,
  RefreshCw,
  TriangleAlert,
} from 'lucide-react'
import { useAnchorPrice } from '../hooks/useAnchorPrice'
import {
  FALLBACK_NOTE,
  SESSION_META,
  getMarketProfile,
  shortCoin,
} from '../lib/config'
import {
  formatLeverage,
  formatSize,
  formatUsd,
  getErrorMessage,
} from '../lib/format'
import { formatEtShort } from '../lib/sessionTime'
import type { XyzMarket, XyzPosition } from '../lib/hlClient'
import { evaluatePositionRisk, type RiskResult } from '../lib/riskEngine'
import { EnvelopeBar } from './EnvelopeBar'
import { ProfileBadge } from './ProfileBadge'

interface PositionRiskCardProps {
  position: XyzPosition
  market: XyzMarket | undefined
  nowMs: number
}

export function PositionRiskCard({ position, market, nowMs }: PositionRiskCardProps) {
  const profile = getMarketProfile(position.coin)
  const anchor = useAnchorPrice(market ?? null, nowMs)
  const isCross = position.leverageType === 'cross'
  const SideIcon = position.side === 'SHORT' ? ArrowDownRight : ArrowUpRight

  let risk: RiskResult | null = null
  let riskError: string | null = null

  if (
    market !== undefined &&
    anchor.status === 'ready' &&
    anchor.price !== null
  ) {
    try {
      risk = evaluatePositionRisk({
        anchorPx: anchor.price,
        markPx: market.markPx,
        maxLeverage: market.maxLeverage,
        maxResets: profile.maxResets,
        side: position.side,
        liquidationPx: position.liquidationPx,
        leverageType: position.leverageType,
        leverage: position.leverageValue,
      })
    } catch (error) {
      riskError = getErrorMessage(error)
    }
  }

  const leverageLabel =
    position.leverageValue !== null ? `${formatLeverage(position.leverageValue)}×` : '—'

  return (
    <article className="panel" aria-label={`${shortCoin(position.coin)} position risk`}>
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
            <h3 className="font-display text-[18px] font-semibold leading-none tracking-[-0.015em] text-text">
              {shortCoin(position.coin)}
            </h3>
            <span className="badge gap-1.5 border-border-strong bg-surface-2 text-text">
              <SideIcon size={12} aria-hidden="true" />
              {position.side}
            </span>
            <span className="font-mono text-[11px] tabular-nums text-dim">
              {formatSize(position.size)} units
            </span>
          </div>
          <p className="mt-2 font-mono text-[11px] tabular-nums text-dim">
            Entry {formatUsd(position.entryPx)} / Liq{' '}
            {position.liquidationPx !== null ? formatUsd(position.liquidationPx) : 'n/a'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`badge ${
              isCross
                ? 'border-warn/40 bg-warn/10 text-warn'
                : 'border-border-strong bg-surface-2 text-muted'
            }`}
            title={
              isCross
                ? 'Cross margin: collateral and liquidation are shared across the entire xyz DEX.'
                : 'Isolated margin: collateral is ring-fenced to this position.'
            }
          >
            {isCross ? 'CROSS' : 'ISOLATED'} {leverageLabel}
          </span>
          <ProfileBadge profile={profile} />
        </div>
      </header>

      <div className="px-5 py-5">
        {!market ? (
          <div
            role="alert"
            className="flex items-start gap-2.5 border border-risk/40 bg-risk/[0.06] px-3 py-3 text-[10.5px] leading-relaxed text-muted"
          >
            <TriangleAlert size={15} className="mt-0.5 shrink-0 text-risk" aria-hidden="true" />
            <span>
              <span className="font-semibold text-risk">Market metadata unavailable.</span>{' '}
              {position.coin} is not present in the current active xyz universe, so the live
              max leverage and band cannot be calculated for this position.
            </span>
          </div>
        ) : anchor.status === 'loading' ? (
          <div
            role="status"
            className="flex items-center justify-center gap-2.5 border border-border bg-bg px-4 py-6 text-[11px] text-dim"
          >
            <LoaderCircle size={15} className="spin text-warn" aria-hidden="true" />
            Loading anchor A0 from the 5m close at {formatEtShort(anchor.closeTimestampMs)}
          </div>
        ) : anchor.status === 'error' ? (
          <div
            role="alert"
            className="flex flex-col items-start gap-2.5 border border-risk/40 bg-risk/[0.06] px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2.5">
              <TriangleAlert size={15} className="mt-0.5 shrink-0 text-risk" aria-hidden="true" />
              <div>
                <p className="text-[11px] font-semibold text-risk">Anchor close unavailable</p>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">{anchor.error}</p>
              </div>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm shrink-0"
              onClick={anchor.retry}
            >
              <RefreshCw size={12} aria-hidden="true" />
              Retry
            </button>
          </div>
        ) : risk ? (
          <>
            {anchor.simulated ? (
              <div className="mb-3 flex items-start gap-2.5 border border-warn/40 bg-warn/10 px-3 py-1.5 text-[10.5px] leading-relaxed text-warn">
                <FlaskConical size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                <span>
                  <span className="font-semibold">Simulated off-hours envelope.</span> External
                  oracle is live, so A0 uses live oraclePx{' '}
                  <span className="tabular-nums">{formatUsd(anchor.price)}</span>.
                </span>
              </div>
            ) : (
              <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] text-dim">
                <span className="label">Anchor A0</span>
                <span className="font-semibold tabular-nums text-warn">
                  {formatUsd(anchor.price)}
                </span>
                <span>
                  from the 5m candle close at {formatEtShort(anchor.closeTimestampMs)}
                </span>
              </div>
            )}
            <EnvelopeBar risk={risk} markPx={market.markPx} />
          </>
        ) : (
          <div
            role="alert"
            className="border border-risk/40 bg-risk/[0.06] px-3 py-3 text-[10.5px] leading-relaxed text-risk"
          >
            {riskError ?? 'Could not calculate risk for this position.'}
          </div>
        )}
      </div>

      {profile.isEstimated ? (
        <footer className="border-t border-border bg-surface-2 px-5 py-3 text-[11.5px] leading-relaxed text-warn">
          {FALLBACK_NOTE}
          <span className="text-dim">
            {' '}
            Session rule: {SESSION_META[profile.session].label} /{' '}
            {SESSION_META[profile.session].rule}.
          </span>
        </footer>
      ) : null}
    </article>
  )
}
