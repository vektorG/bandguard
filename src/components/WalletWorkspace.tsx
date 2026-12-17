import { useMemo, useRef, useState, type FormEvent } from 'react'
import {
  ArrowRight,
  Inbox,
  LoaderCircle,
  Radar,
  Search,
  TriangleAlert,
  WalletCards,
} from 'lucide-react'
import { getErrorMessage, truncateAddress } from '../lib/format'
import { formatEtClock } from '../lib/sessionTime'
import {
  fetchUserPositions,
  isValidWalletAddress,
  type XyzMarket,
  type XyzPosition,
} from '../lib/hlClient'
import { PositionRiskCard } from './PositionRiskCard'
import { WorkspaceTabs, type WorkspaceTab } from './WorkspaceTabs'

interface WalletWorkspaceProps {
  markets: XyzMarket[]
  activeTab: WorkspaceTab
  onTabChange: (tab: WorkspaceTab) => void
  onOpenManual: () => void
  nowMs: number
}

interface WalletScan {
  address: string
  positions: XyzPosition[]
  scannedAt: number
}

const ONBOARDING_STEPS = [
  {
    number: '01',
    title: 'Read positions',
    text: 'clearinghouseState with dex: xyz returns every open perp for the address.',
  },
  {
    number: '02',
    title: 'Resolve anchor A0',
    text: 'The last external close is fetched from its 5m candle, or live oraclePx is used as a projection.',
  },
  {
    number: '03',
    title: 'Test the envelope',
    text: 'Each liquidation price is compared with the full k-reset range, and cross margin is flagged as shared.',
  },
]

export function WalletWorkspace({
  markets,
  activeTab,
  onTabChange,
  onOpenManual,
  nowMs,
}: WalletWorkspaceProps) {
  const [addressInput, setAddressInput] = useState('')
  const [scan, setScan] = useState<WalletScan | null>(null)
  const [scanning, setScanning] = useState(false)
  const [addressError, setAddressError] = useState<string | null>(null)
  const [scanError, setScanError] = useState<string | null>(null)
  const requestIdRef = useRef(0)

  const marketByName = useMemo(
    () => new Map(markets.map((market) => [market.name, market])),
    [markets],
  )

  const handleScan = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const address = addressInput.trim()

    if (!isValidWalletAddress(address)) {
      setAddressError('Enter a valid address: 0x followed by 40 hex characters.')
      return
    }

    setAddressError(null)
    setScanError(null)
    setScan(null)
    setScanning(true)
    const requestId = requestIdRef.current + 1
    requestIdRef.current = requestId

    try {
      const positions = await fetchUserPositions(address)
      if (requestId !== requestIdRef.current) return
      setScan({ address, positions, scannedAt: Date.now() })
    } catch (error) {
      if (requestId !== requestIdRef.current) return
      setScanError(getErrorMessage(error))
    } finally {
      if (requestId === requestIdRef.current) setScanning(false)
    }
  }

  const crossCount = scan?.positions.filter((position) => position.leverageType === 'cross').length ?? 0
  const isolatedCount = (scan?.positions.length ?? 0) - crossCount

  return (
    <div className="grid grid-cols-1 items-start gap-4 min-[1120px]:grid-cols-12">
      <section className="panel min-[1120px]:sticky min-[1120px]:top-4 min-[1120px]:col-span-4 min-[1360px]:col-span-3">
        <WorkspaceTabs activeTab={activeTab} onChange={onTabChange} idPrefix="wallet" />

        <div
          id="wallet-panel-wallet"
          role="tabpanel"
          aria-labelledby="wallet-tab-wallet"
          className="p-4"
        >
          <form onSubmit={handleScan} noValidate>
            <label htmlFor="wallet-address" className="label">
              Wallet address
            </label>
            <div className="relative mt-1.5">
              <WalletCards
                size={13}
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-faint"
              />
              <input
                id="wallet-address"
                className="field pl-8 text-[11.5px]"
                type="text"
                inputMode="text"
                autoComplete="off"
                autoCapitalize="off"
                spellCheck={false}
                placeholder="0x..."
                value={addressInput}
                onChange={(event) => {
                  setAddressInput(event.target.value)
                  if (addressError) setAddressError(null)
                }}
                aria-invalid={addressError ? true : undefined}
                aria-describedby={addressError ? 'wallet-address-error' : 'wallet-address-hint'}
              />
            </div>

            {addressError ? (
              <p
                id="wallet-address-error"
                role="alert"
                className="mt-2 text-[10.5px] leading-relaxed text-risk"
              >
                {addressError}
              </p>
            ) : null}

            <button type="submit" className="btn mt-3 w-full" disabled={scanning}>
              {scanning ? (
                <LoaderCircle size={14} className="spin" aria-hidden="true" />
              ) : (
                <Search size={14} aria-hidden="true" />
              )}
              {scanning ? 'Scanning positions...' : 'Scan Positions'}
            </button>
          </form>

          <p id="wallet-address-hint" className="mt-3 text-[10px] leading-relaxed text-dim">
            Read-only lookup of open positions on dex: xyz. No signature and no wallet
            connection. Requests go directly to api.hyperliquid.xyz/info.
          </p>

          {scanError ? (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2.5 border border-risk/45 bg-risk/10 px-2.5 py-2 text-[10.5px] leading-relaxed text-risk"
            >
              <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
              <span>
                <span className="font-semibold">Scan failed.</span> {scanError}
              </span>
            </div>
          ) : null}

          {scan ? (
            <div className="mt-4 border-t border-border pt-3.5">
              <div className="flex items-center justify-between gap-3">
                <span className="label">Scan result</span>
                <span className="badge border-border-strong text-text">
                  {scan.positions.length} open
                </span>
              </div>
              <p
                className="mt-2 truncate text-[11.5px] font-medium text-text"
                title={scan.address}
              >
                {truncateAddress(scan.address)}
              </p>

              <div className="mt-3 grid grid-cols-2 gap-px border border-border bg-border">
                <div className="bg-surface-2 px-3 py-2.5">
                  <div className="label">Cross</div>
                  <div className="mt-1 text-[16px] font-semibold leading-none tabular-nums text-warn">
                    {crossCount}
                  </div>
                  <div className="mt-1.5 text-[9.5px] text-dim">shared xyz collateral</div>
                </div>
                <div className="bg-surface-2 px-3 py-2.5">
                  <div className="label">Isolated</div>
                  <div className="mt-1 text-[16px] font-semibold leading-none tabular-nums text-bright">
                    {isolatedCount}
                  </div>
                  <div className="mt-1.5 text-[9.5px] text-dim">position-level margin</div>
                </div>
              </div>

              <p className="mt-2.5 text-[10px] leading-relaxed text-dim">
                Scanned at {formatEtClock(scan.scannedAt)}. Risk cards use live marks and
                session anchors, refreshed every 30 seconds.
              </p>
            </div>
          ) : (
            <div className="mt-4 border-t border-border pt-3.5 text-[10px] leading-relaxed text-dim">
              Paste any Ethereum address that trades on the xyz DEX. Positions are read
              directly from Hyperliquid; no wallet provider is contacted.
            </div>
          )}
        </div>
      </section>

      <div className="flex min-w-0 flex-col gap-4 min-[1120px]:col-span-8 min-[1360px]:col-span-9">
        {scanning ? (
          <section
            className="panel flex min-h-[430px] flex-col items-center justify-center gap-2.5 px-6 py-12 text-center"
            role="status"
          >
            <LoaderCircle size={22} className="spin text-muted" aria-hidden="true" />
            <h2 className="text-[14px] font-semibold text-bright">Scanning xyz positions</h2>
            <p className="max-w-[460px] text-[10.5px] leading-relaxed text-dim">
              Requesting clearinghouseState for dex: xyz. Risk cards will resolve their
              anchors and render as soon as the position list arrives.
            </p>
          </section>
        ) : scan && scan.positions.length === 0 ? (
          <section className="panel flex min-h-[430px] flex-col items-center justify-center px-6 py-12 text-center">
            <div
              className="flex h-10 w-10 items-center justify-center border border-border-strong bg-surface-2 text-muted"
              aria-hidden="true"
            >
              <Inbox size={18} />
            </div>
            <h2 className="mt-4 text-[15px] font-semibold text-bright">
              No open xyz positions
            </h2>
            <p className="mt-2 max-w-[520px] text-[11px] leading-relaxed text-dim">
              {truncateAddress(scan.address)} has no open positions on dex: xyz.
              Check that the address trades on the xyz DEX, or stress-test a hypothetical
              position in the Manual Simulator.
            </p>
            <button type="button" className="btn mt-5" onClick={onOpenManual}>
              Open Manual Simulator
              <ArrowRight size={14} aria-hidden="true" />
            </button>
          </section>
        ) : scan ? (
          scan.positions.map((position) => {
            const candidate = marketByName.get(position.coin)
            return (
              <PositionRiskCard
                key={position.coin}
                position={position}
                market={candidate && !candidate.isDelisted ? candidate : undefined}
                nowMs={nowMs}
              />
            )
          })
        ) : (
          <section className="panel flex min-h-[430px] flex-col items-center justify-center px-6 py-10 text-center">
            <div
              className="flex h-10 w-10 items-center justify-center border border-border-strong bg-surface-2 text-muted"
              aria-hidden="true"
            >
              <Radar size={18} />
            </div>
            <h2 className="mt-4 text-[15px] font-semibold text-bright">
              Scan an xyz wallet for off-hours liquidation risk
            </h2>
            <p className="mt-2 max-w-[560px] text-[11px] leading-relaxed text-dim">
              Paste any Ethereum address. The cockpit reads open positions from dex: xyz
              and places every one against the full off-hours envelope, with cross-margin
              risk flagged explicitly.
            </p>
            <ol className="mt-6 grid w-full max-w-[760px] grid-cols-1 gap-px border border-border bg-border text-left sm:grid-cols-3">
              {ONBOARDING_STEPS.map((step) => (
                <li key={step.number} className="bg-surface-2 px-4 py-3.5">
                  <div className="text-[10px] font-semibold tabular-nums text-faint">
                    {step.number}
                  </div>
                  <div className="mt-1.5 text-[11.5px] font-semibold text-text">
                    {step.title}
                  </div>
                  <p className="mt-1 text-[10px] leading-relaxed text-dim">{step.text}</p>
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </div>
  )
}
