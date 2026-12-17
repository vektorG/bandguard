import type { KeyboardEvent } from 'react'
import { RefreshCw } from 'lucide-react'
import {
  FALLBACK_NOTE,
  SESSION_META,
  getMarketProfile,
  shortCoin,
} from '../lib/config'
import {
  formatAbsPct,
  formatLeverage,
  formatSignedPct,
  formatUsd,
  formatUsdCompact,
} from '../lib/format'
import type { XyzMarket } from '../lib/hlClient'
import { formatEtClock, getSessionStatus } from '../lib/sessionTime'

interface MarketOverviewProps {
  markets: XyzMarket[]
  totalMarkets: number
  selectedCoin: string
  onSelect: (coin: string) => void
  lastUpdated: number | null
  refreshing: boolean
  onRefresh: () => void
  nowMs: number
}

interface MarketRow {
  market: XyzMarket
  rank: number
  maxResets: number
  isEstimated: boolean
  sessionLabel: string
  bandPct: number
  envelopeLowPct: number
  envelopeHighPct: number
  openInterestUsd: number
}

const HEADER_CELL =
  'whitespace-nowrap px-4 py-2.5 text-[10.5px] font-medium uppercase tracking-[0.08em] text-dim'
const BODY_CELL = 'whitespace-nowrap px-4 py-3 align-middle'

function buildRows(markets: XyzMarket[]): MarketRow[] {
  return markets.map((market, index) => {
    const profile = getMarketProfile(market.name)
    const b = 1 / market.maxLeverage
    const steps = profile.maxResets + 1
    return {
      market,
      rank: index + 1,
      maxResets: profile.maxResets,
      isEstimated: profile.isEstimated === true,
      sessionLabel: SESSION_META[profile.session].label,
      bandPct: b * 100,
      envelopeLowPct: (Math.pow(1 - b, steps) - 1) * 100,
      envelopeHighPct: (Math.pow(1 + b, steps) - 1) * 100,
      openInterestUsd: market.openInterest * (market.markPx ?? 0),
    }
  })
}

interface SummaryCardProps {
  value: string
  label: string
  detail: string
  tone?: string
  mono?: boolean
}

function SummaryCard({ value, label, detail, tone = 'text-text', mono = true }: SummaryCardProps) {
  return (
    <article className="card flex h-full flex-col justify-between gap-5 p-5">
      <div className="flex flex-col gap-1">
        <p
          className={`${mono ? 'font-mono' : 'font-display'} text-[32px] font-extrabold leading-none tracking-[-0.035em] tabular-nums ${tone}`}
        >
          {value}
        </p>
        <h3 className="text-[13.5px] font-semibold text-text">{label}</h3>
      </div>
      <p className="text-[11.5px] leading-relaxed text-dim">{detail}</p>
    </article>
  )
}

export function MarketOverview({
  markets,
  totalMarkets,
  selectedCoin,
  onSelect,
  lastUpdated,
  refreshing,
  onRefresh,
  nowMs,
}: MarketOverviewProps) {
  const rows = buildRows(markets)
  const totalOi = rows.reduce((sum, row) => sum + row.openInterestUsd, 0)
  const maxEnvelopeWidth = Math.max(
    ...rows.map((row) => row.envelopeHighPct - row.envelopeLowPct),
    1,
  )

  const equitySession = getSessionStatus('US_EQUITY', nowMs)
  const indexSession = getSessionStatus('US_INDEX', nowMs)
  const nextSession =
    indexSession.targetMs < equitySession.targetMs ? indexSession : equitySession
  const nextSessionLabel = nextSession.profile === 'US_INDEX' ? 'US Index' : 'US Equity'

  const handleRowKeyDown = (event: KeyboardEvent<HTMLTableRowElement>, coin: string) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    onSelect(coin)
  }

  return (
    <section
      id="markets"
      className="mx-auto w-full max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pb-20 sm:pt-16"
      aria-labelledby="market-overview-title"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="flex flex-col gap-1.5">
          <span className="eyebrow">Market overview</span>
          <h2
            id="market-overview-title"
            className="font-display text-[30px] font-semibold leading-[1.1] tracking-[-0.025em] text-text sm:text-[36px]"
          >
            Top xyz stock perps
          </h2>
          <p className="max-w-[560px] text-[13.5px] leading-relaxed text-muted">
            Ranked by open interest in USD notional. Click any row to load the ticker
            into the evidence card and the manual simulator.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <span className="whitespace-nowrap font-mono text-[10.5px] tabular-nums text-dim">
            {lastUpdated !== null ? `Synced ${formatEtClock(lastUpdated)}` : 'Awaiting sync'}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onRefresh}
            disabled={refreshing}
            aria-label="Refresh xyz markets"
          >
            <RefreshCw size={12} className={refreshing ? 'spin' : ''} aria-hidden="true" />
            Refresh
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
        <SummaryCard
          value={String(totalMarkets)}
          label="Active xyz markets"
          detail="Live markets with a valid mark, oracle price and max leverage."
        />
        <SummaryCard
          value={formatUsdCompact(totalOi)}
          label="Top 7 open interest"
          detail="Combined USD notional across the seven busiest stock perps."
        />
        <SummaryCard
          value={nextSession.countdown}
          label={nextSession.status === 'EXTERNAL_LIVE' ? 'Next session close' : 'Next oracle snap'}
          detail={`${nextSessionLabel} · ${
            nextSession.status === 'EXTERNAL_LIVE' ? 'external close' : 'session reopen'
          } at ${formatEtClock(nextSession.targetMs)}.`}
          tone="text-warn"
        />
      </div>

      <div className="card mt-6 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[920px] border-collapse text-left">
            <thead>
              <tr className="border-b border-border bg-surface-2">
                <th scope="col" className={`${HEADER_CELL} w-14 pl-5`}>
                  #
                </th>
                <th scope="col" className={HEADER_CELL}>
                  Ticker
                </th>
                <th scope="col" className={`${HEADER_CELL} text-right`}>
                  Mark
                </th>
                <th scope="col" className={HEADER_CELL}>
                  Band
                </th>
                <th scope="col" className={`${HEADER_CELL} w-[28%]`}>
                  Full envelope
                </th>
                <th scope="col" className={`${HEADER_CELL} text-right`}>
                  OI
                </th>
                <th scope="col" className={`${HEADER_CELL} pr-5`}>
                  Margin
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const { market } = row
                const selected = market.name === selectedCoin
                const envelopeWidthPct = row.envelopeHighPct - row.envelopeLowPct
                const barWidth = Math.max(8, (envelopeWidthPct / maxEnvelopeWidth) * 100)

                return (
                  <tr
                    key={market.name}
                    tabIndex={0}
                    role="button"
                    aria-label={`Load ${shortCoin(market.name)} into the Manual Simulator`}
                    data-selected={selected ? 'true' : 'false'}
                    onClick={() => onSelect(market.name)}
                    onKeyDown={(event) => handleRowKeyDown(event, market.name)}
                    className={`cursor-pointer border-b border-border transition-colors last:border-b-0 focus-visible:outline-offset-[-2px] ${
                      selected ? 'bg-warn/[0.06]' : 'hover:bg-text/[0.03]'
                    }`}
                  >
                    <td className={`${BODY_CELL} pl-5 font-mono text-[11px] tabular-nums text-faint`}>
                      {String(row.rank).padStart(2, '0')}
                    </td>
                    <td className={BODY_CELL}>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[13px] font-semibold leading-none text-text">
                          {shortCoin(market.name)}
                        </span>
                        {selected ? (
                          <span className="rounded-full border border-warn/35 bg-warn/10 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.06em] text-warn">
                            Loaded
                          </span>
                        ) : null}
                        {row.isEstimated ? (
                          <span
                            className="rounded-full border border-warn/30 bg-warn/10 px-1.5 py-0.5 text-[9.5px] font-medium text-warn/90"
                            title={FALLBACK_NOTE}
                          >
                            Est. {row.maxResets} reset{row.maxResets === 1 ? '' : 's'}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-1 text-[10.5px] leading-none text-dim">
                        {market.name} / {row.sessionLabel}
                      </div>
                    </td>
                    <td className={`${BODY_CELL} text-right font-mono text-[12px] font-semibold tabular-nums text-text`}>
                      {formatUsd(market.markPx)}
                    </td>
                    <td className={BODY_CELL}>
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-[12px] font-semibold tabular-nums text-warn">
                          ±{formatAbsPct(row.bandPct)}
                        </span>
                        <span className="font-mono text-[10.5px] tabular-nums text-dim">
                          {formatLeverage(market.maxLeverage)}× · k={row.maxResets}
                        </span>
                      </div>
                    </td>
                    <td className={BODY_CELL}>
                      <div className="border-border/70 flex flex-col gap-1.5">
                        <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2">
                          <div
                            className="h-full rounded-full bg-warn/75"
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                        <span className="font-mono text-[10px] tabular-nums text-dim">
                          {formatSignedPct(row.envelopeLowPct)}{' '}
                          <span className="text-faint">/</span>{' '}
                          {formatSignedPct(row.envelopeHighPct)}
                        </span>
                      </div>
                    </td>
                    <td className={`${BODY_CELL} text-right font-mono text-[12px] font-medium tabular-nums text-text`}>
                      {formatUsdCompact(row.openInterestUsd)}
                    </td>
                    <td className={`${BODY_CELL} pr-5`}>
                      {market.onlyIsolated ? (
                        <span className="badge border-border-strong text-muted">Isolated only</span>
                      ) : (
                        <span className="text-[11px] text-dim">Cross allowed</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-x-5 gap-y-1.5 border-t border-border px-5 py-3 text-[11.5px] leading-relaxed text-dim">
          <span>
            <span className="font-medium text-warn">Est. 1 reset</span> marks tickers with
            no explicit override; the conservative fallback is used.
          </span>
          <span className="font-mono text-[10.5px] text-faint">
            Envelope = (1 ± 1/maxLeverage)^(k+1) − 1
          </span>
        </div>
      </div>
    </section>
  )
}
