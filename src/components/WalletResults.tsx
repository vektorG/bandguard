import { ArrowRight, Inbox, LoaderCircle, TriangleAlert, WalletCards } from 'lucide-react'
import { truncateAddress } from '../lib/format'
import type { XyzMarket, XyzPosition } from '../lib/hlClient'
import { formatEtClock } from '../lib/sessionTime'
import { PositionRiskCard } from './PositionRiskCard'

export interface WalletScan {
  address: string
  positions: XyzPosition[]
  scannedAt: number
}

interface WalletResultsProps {
  markets: XyzMarket[]
  scan: WalletScan | null
  scanning: boolean
  scanError: string | null
  onOpenManual: () => void
  nowMs: number
}

export function WalletResults({
  markets,
  scan,
  scanning,
  scanError,
  onOpenManual,
  nowMs,
}: WalletResultsProps) {
  if (!scanning && !scan && !scanError) return null

  const crossCount =
    scan?.positions.filter((position) => position.leverageType === 'cross').length ?? 0
  const isolatedCount = (scan?.positions.length ?? 0) - crossCount

  return (
    <section
      id="wallet-results"
      className="mx-auto w-full max-w-6xl scroll-mt-20 border-b border-border px-4 py-12 sm:px-6 sm:py-16"
      aria-labelledby="wallet-results-title"
    >
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="flex flex-col gap-1.5">
          <span className="eyebrow">Wallet check</span>
          <h2
            id="wallet-results-title"
            className="font-display text-[30px] font-semibold leading-[1.1] tracking-[-0.025em] text-text sm:text-[34px]"
          >
            {scan ? `${truncateAddress(scan.address)} on xyz` : 'Checking wallet positions'}
          </h2>
          {scan ? (
            <p className="text-[13px] text-muted">
              {scan.positions.length} open position{scan.positions.length === 1 ? '' : 's'} ·{' '}
              {isolatedCount} isolated · {crossCount} cross · scanned at{' '}
              {formatEtClock(scan.scannedAt)}
            </p>
          ) : (
            <p className="text-[13px] text-muted">
              Reading open positions from clearinghouseState with dex: xyz.
            </p>
          )}
        </div>
        {scan ? (
          <span className="inline-flex items-center gap-2 self-start rounded-full border border-border bg-surface px-3 py-1.5 font-mono text-[11px] text-muted sm:self-auto">
            <WalletCards size={13} aria-hidden="true" />
            {truncateAddress(scan.address, 8, 6)}
          </span>
        ) : null}
      </div>

      {scanning ? (
        <div
          role="status"
          className="card flex min-h-[260px] flex-col items-center justify-center gap-3 px-6 py-12 text-center"
        >
          <LoaderCircle size={22} className="spin text-warn" aria-hidden="true" />
          <h3 className="text-[14px] font-semibold text-text">Scanning xyz positions</h3>
          <p className="max-w-[460px] text-[12px] leading-relaxed text-dim">
            Requesting clearinghouseState for dex: xyz. Risk cards resolve their anchors
            and render as soon as the position list arrives.
          </p>
        </div>
      ) : scanError ? (
        <div
          role="alert"
          className="card flex items-start gap-3 border-risk/40 px-5 py-4 text-[12.5px] leading-relaxed text-muted"
        >
          <TriangleAlert size={16} className="mt-0.5 shrink-0 text-risk" aria-hidden="true" />
          <span>
            <span className="font-semibold text-risk">Wallet scan failed.</span> {scanError}
          </span>
        </div>
      ) : scan && scan.positions.length === 0 ? (
        <div className="card flex min-h-[280px] flex-col items-center justify-center px-6 py-12 text-center">
          <div
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-border-strong bg-surface-2 text-muted"
            aria-hidden="true"
          >
            <Inbox size={18} />
          </div>
          <h3 className="mt-4 font-display text-[18px] font-semibold text-text">
            No open xyz positions
          </h3>
          <p className="mt-2 max-w-[520px] text-[12.5px] leading-relaxed text-dim">
            {truncateAddress(scan.address)} has no open positions on dex: xyz. Stress-test
            a hypothetical position in the Manual Simulator instead.
          </p>
          <button type="button" className="btn mt-5" onClick={onOpenManual}>
            Open Manual Simulator
            <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
      ) : scan ? (
        <div className="flex flex-col gap-6">
          {scan.positions.map((position) => {
            const candidate = markets.find((market) => market.name === position.coin)
            return (
              <PositionRiskCard
                key={position.coin}
                position={position}
                market={candidate && !candidate.isDelisted ? candidate : undefined}
                nowMs={nowMs}
              />
            )
          })}
        </div>
      ) : null}
    </section>
  )
}
