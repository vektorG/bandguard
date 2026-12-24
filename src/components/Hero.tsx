import type { FormEvent } from 'react'
import { ArrowRight, LoaderCircle, Search, WalletCards } from 'lucide-react'
import { getMarketProfile } from '../lib/config'
import {
  formatAbsPct,
  formatLeverage,
  formatSignedPct,
  formatUsd,
} from '../lib/format'
import type { XyzMarket } from '../lib/hlClient'
import type { RiskResult } from '../lib/riskEngine'
import { formatEtClock, getSessionStatus } from '../lib/sessionTime'
import { EnvelopeBar } from './EnvelopeBar'

interface HeroProps {
  market: XyzMarket | undefined
  nowMs: number
  risk: RiskResult | null
  addressInput: string
  onAddressChange: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  scanning: boolean
  addressError: string | null
  onOpenSimulator: () => void
}

interface HeroMetric {
  value: string
  tone: string
  label: string
  detail: string
}

function getHeroMetric(risk: RiskResult | null): HeroMetric {
  if (!risk) {
    return {
      value: '—',
      tone: 'text-muted',
      label: 'Resolving anchor A0',
      detail: 'The envelope appears as soon as the last external close is confirmed.',
    }
  }

  const distance = risk.distanceToEdgePct
  const inside =
    risk.verdict === 'DANGER_INSIDE_ENVELOPE' ||
    (risk.verdict === 'CROSS_SHARED_RISK' && risk.insideEnvelope === true)

  if (distance === null) {
    return {
      value: 'N/A',
      tone: 'text-muted',
      label: 'No liquidation price published',
      detail: 'Distance to the envelope edge cannot be measured for this position.',
    }
  }

  if (inside) {
    return {
      value: 'LIQ IN RANGE',
      tone: 'text-risk',
      label: `${formatAbsPct(distance)} inside the ${risk.dangerousEdgeSide === 'FLOOR' ? 'floor' : 'ceiling'}`,
      detail: 'An off-hours oracle reset can reach this liquidation price.',
    }
  }

  return {
    value: formatSignedPct(distance),
    tone: risk.isCross ? 'text-warn' : 'text-safe',
    label: 'Cushion to envelope edge',
    detail: risk.isCross
      ? 'Cushion is measured per position; cross collateral is still shared across the xyz DEX.'
      : `Liquidation sits beyond the full ${risk.maxResets}-reset ${risk.dangerousEdgeSide === 'FLOOR' ? 'floor' : 'ceiling'}.`,
  }
}

export function Hero({
  market,
  nowMs,
  risk,
  addressInput,
  onAddressChange,
  onSubmit,
  scanning,
  addressError,
  onOpenSimulator,
}: HeroProps) {
  const coin = market?.name ?? 'xyz:NVDA'
  const profile = getMarketProfile(coin)
  const session = getSessionStatus(profile.session, nowMs)
  const live = session.status === 'EXTERNAL_LIVE'
  const side = risk?.side ?? 'LONG'
  const metric = getHeroMetric(risk)
  const bandPct = market !== undefined ? 100 / market.maxLeverage : null

  return (
    <section
      id="hero"
      className="mx-auto w-full max-w-6xl border-b border-border px-4 pb-12 pt-10 sm:px-6 sm:pb-16 sm:pt-14"
    >
      <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="flex flex-col items-start gap-6 lg:col-span-6">
          <span
            className={`pill ${
              live
                ? 'border-safe/30 bg-safe/10 text-safe'
                : 'border-warn/35 bg-warn/10 text-warn'
            }`}
            role="status"
          >
            <span
              aria-hidden="true"
              className={`h-2 w-2 rounded-full ${live ? 'bg-safe' : 'bg-warn'}`}
            />
            <span className="font-mono text-[11.5px]">
              Hyperliquid xyz · {live ? 'Live' : 'Off-hours band'}
            </span>
          </span>

          <h1 className="max-w-[620px] text-balance font-display text-5xl font-extrabold leading-[1.02] tracking-[-0.035em] text-text md:text-6xl">
            Will your perp survive the weekend?
          </h1>

          <p className="max-w-[520px] text-pretty text-[15.5px] leading-[1.6] text-muted sm:text-[16px]">
            Check if your Hyperliquid stock perp liquidation sits inside the trade.xyz
            off-hours reset envelope before the US oracle snaps back.
          </p>

          <form onSubmit={onSubmit} className="flex w-full max-w-xl flex-col gap-3">
            <div className="flex flex-col items-stretch gap-2.5 sm:flex-row sm:items-center">
              <label className="relative flex-1">
                <span className="sr-only">Wallet address</span>
                <WalletCards
                  size={15}
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-faint"
                />
                <input
                  type="text"
                  inputMode="text"
                  autoComplete="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  placeholder="0x wallet address"
                  value={addressInput}
                  onChange={(event) => onAddressChange(event.target.value)}
                  aria-invalid={addressError ? true : undefined}
                  aria-describedby={addressError ? 'hero-address-error' : undefined}
                  className="field h-11 pl-10 text-[13px]"
                />
              </label>
              <button type="submit" className="btn h-11 shrink-0" disabled={scanning}>
                {scanning ? (
                  <LoaderCircle size={15} className="spin" aria-hidden="true" />
                ) : (
                  <Search size={15} aria-hidden="true" />
                )}
                {scanning ? 'Checking…' : 'Check wallet'}
              </button>
            </div>

            {addressError ? (
              <p id="hero-address-error" role="alert" className="text-[12px] text-risk">
                {addressError}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <button
                type="button"
                onClick={onOpenSimulator}
                className="link-quiet inline-flex items-center gap-1.5 text-[12.5px]"
              >
                No open position? Open manual simulator
                <ArrowRight size={13} aria-hidden="true" />
              </button>
              <span className="font-mono text-[10.5px] tabular-nums text-faint">
                {formatEtClock(nowMs)} · read-only
              </span>
            </div>
          </form>
        </div>

        <div className="lg:col-span-6">
          <article
            id="hero-evidence"
            aria-live="polite"
            className="card flex flex-col gap-5 p-5 sm:p-6"
          >
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    live ? 'bg-safe' : 'bg-warn'
                  }`}
                />
                <span className="truncate font-mono text-[13px] text-text">
                  {coin} <span className="text-faint">·</span> {side}
                </span>
              </div>
              <span
                className={`pill min-h-0 px-2.5 py-1 text-[11px] ${
                  live
                    ? 'border-safe/30 bg-safe/10 text-safe'
                    : 'border-warn/35 bg-warn/10 text-warn'
                }`}
              >
                <span className="hidden sm:inline">{profile.session === 'US_INDEX' ? 'US Index' : 'US Equity'} · </span>
                {live
                  ? `Closes in ${session.countdown}`
                  : session.isHoliday
                    ? 'Holiday · Off-Hours Band Active'
                    : 'Off-Hours Band Active'}
              </span>
            </header>

            <div className="flex flex-col gap-1.5">
              <span className="eyebrow">Distance to envelope edge</span>
              <p
                className={`font-mono text-[40px] font-extrabold leading-[1.05] tracking-[-0.035em] tabular-nums sm:text-[46px] ${metric.tone}`}
              >
                {metric.value}
              </p>
              <p className="text-[13px] font-medium text-text">{metric.label}</p>
              <p className="max-w-[440px] text-[12px] leading-relaxed text-dim">
                {metric.detail}
              </p>
            </div>

            {risk ? (
              <EnvelopeBar risk={risk} markPx={market?.markPx ?? null} compact />
            ) : (
              <div className="flex items-center gap-2.5 rounded-md border border-border bg-bg px-3 py-3 text-[12px] text-dim">
                <LoaderCircle size={14} className="spin shrink-0 text-warn" aria-hidden="true" />
                Loading the off-hours envelope for {coin}
              </div>
            )}

            <footer className="grid grid-cols-1 gap-4 border-t border-border pt-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1">
                <span className="eyebrow">Anchor A0</span>
                <span className="font-mono text-[13px] tabular-nums text-text">
                  {risk ? formatUsd(risk.anchorPx) : '—'}
                </span>
                <span className="text-[11px] leading-snug text-dim">
                  {risk ? '5m close or live projection' : 'Waiting for close'}
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="eyebrow">Band</span>
                <span className="font-mono text-[13px] tabular-nums text-warn">
                  {risk
                    ? `±${formatAbsPct(risk.bandWidthPct)} · ${risk.maxResets} reset${risk.maxResets === 1 ? '' : 's'}`
                    : bandPct !== null
                      ? `±${formatAbsPct(bandPct)} · ${profile.maxResets} reset${profile.maxResets === 1 ? '' : 's'}`
                      : '—'}
                </span>
                <span className="text-[11px] leading-snug text-dim">
                  b = 1 / {market ? formatLeverage(market.maxLeverage) : '—'}× max leverage
                </span>
              </div>
              <div className="flex flex-col gap-1">
                <span className="eyebrow">Max adverse move</span>
                <span className="font-mono text-[13px] tabular-nums text-text">
                  {risk ? formatUsd(risk.dangerousEdgePx) : '—'}
                </span>
                <span className="text-[11px] leading-snug text-dim">
                  {risk
                    ? `${formatSignedPct(risk.adverseEdgeMovePct)} from A0`
                    : 'Envelope edge'}
                </span>
              </div>
            </footer>
          </article>
        </div>
      </div>
    </section>
  )
}
