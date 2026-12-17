import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { LoaderCircle, RefreshCw, TriangleAlert } from 'lucide-react'
import { Footer } from './components/Footer'
import { Header } from './components/Header'
import { Hero } from './components/Hero'
import { ManualWorkspace } from './components/ManualWorkspace'
import { MarketOverview } from './components/MarketOverview'
import { WalletResults, type WalletScan } from './components/WalletResults'
import { useNow } from './hooks/useNow'
import { useXyzMarkets } from './hooks/useXyzMarkets'
import { getErrorMessage } from './lib/format'
import { fetchUserPositions, isValidWalletAddress, type XyzMarket } from './lib/hlClient'
import type { RiskResult } from './lib/riskEngine'
import { formatEtClock } from './lib/sessionTime'

const DEFAULT_COIN = 'xyz:NVDA'

function isUsableMarket(market: XyzMarket): boolean {
  return (
    !market.isDelisted &&
    market.maxLeverage >= 1 &&
    market.markPx !== null &&
    market.oraclePx !== null
  )
}

function riskSignature(risk: RiskResult): string {
  return [
    risk.side,
    risk.anchorPx,
    risk.markPx,
    risk.maxLeverage,
    risk.maxResets,
    risk.bandHalfWidth,
    risk.envelopeLow,
    risk.envelopeHigh,
    risk.envelopeLowPct,
    risk.envelopeHighPct,
    risk.dangerousEdgePx,
    risk.dangerousEdgeSide,
    risk.adverseEdgeMovePct,
    risk.liquidationPx,
    risk.leverageType,
    risk.currentLeverage,
    risk.insideEnvelope,
    risk.distanceToEdgePct,
    risk.verdict,
    risk.tone,
  ].join('|')
}

function App() {
  const nowMs = useNow(1000)
  const { markets, loading, refreshing, error, lastUpdated, refresh } = useXyzMarkets()
  const [selectedCoin, setSelectedCoin] = useState<string>(DEFAULT_COIN)

  const [heroRisk, setHeroRisk] = useState<{ coin: string; risk: RiskResult } | null>(null)
  const [addressInput, setAddressInput] = useState('')
  const [scan, setScan] = useState<WalletScan | null>(null)
  const [scanning, setScanning] = useState(false)
  const [scanError, setScanError] = useState<string | null>(null)
  const [addressError, setAddressError] = useState<string | null>(null)
  const requestIdRef = useRef(0)

  const activeMarkets = useMemo(
    () =>
      markets
        .filter(isUsableMarket)
        .sort(
          (a, b) =>
            b.openInterest * (b.markPx ?? 0) - a.openInterest * (a.markPx ?? 0),
        ),
    [markets],
  )
  const topMarkets = useMemo(() => activeMarkets.slice(0, 7), [activeMarkets])

  useEffect(() => {
    if (activeMarkets.length === 0) return
    if (activeMarkets.some((market) => market.name === selectedCoin)) return
    const preferred =
      activeMarkets.find((market) => market.name === DEFAULT_COIN) ?? activeMarkets[0]
    setSelectedCoin(preferred.name)
  }, [activeMarkets, selectedCoin])

  const selectedMarket = useMemo(
    () =>
      activeMarkets.find((market) => market.name === selectedCoin) ??
      topMarkets[0] ??
      activeMarkets[0],
    [activeMarkets, topMarkets, selectedCoin],
  )
  const selectedMarketName = selectedMarket?.name ?? selectedCoin
  const heroRiskForSelected =
    heroRisk !== null && heroRisk.coin === selectedMarketName ? heroRisk.risk : null

  const handleRiskChange = useCallback((coin: string, next: RiskResult | null) => {
    setHeroRisk((previous) => {
      if (next === null) return previous === null ? previous : null
      if (
        previous !== null &&
        previous.coin === coin &&
        riskSignature(previous.risk) === riskSignature(next)
      ) {
        return previous
      }
      return { coin, risk: next }
    })
  }, [])

  const handleWalletSubmit = async (event: FormEvent<HTMLFormElement>) => {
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
    } catch (scanFailure) {
      if (requestId !== requestIdRef.current) return
      setScanError(getErrorMessage(scanFailure))
    } finally {
      if (requestId === requestIdRef.current) setScanning(false)
    }
  }

  useEffect(() => {
    if (!scan) return
    const frame = window.requestAnimationFrame(() => {
      document
        .getElementById('wallet-results')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
    return () => window.cancelAnimationFrame(frame)
  }, [scan])

  const scrollToSimulator = useCallback(() => {
    document.getElementById('simulator')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [])

  const handleSelectFromTable = (coin: string) => {
    setSelectedCoin(coin)
    window.requestAnimationFrame(() => {
      document.getElementById('hero')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  const hasMarkets = markets.length > 0
  const initialLoading = loading && !hasMarkets
  const busy = loading || refreshing

  return (
    <div id="top" className="flex min-h-screen flex-col bg-bg">
      <Header nowMs={nowMs} />

      <main className="flex-1">
        {initialLoading ? (
          <section
            className="card mx-auto my-12 flex min-h-[380px] w-[calc(100%-2rem)] max-w-6xl flex-col items-center justify-center gap-3 px-6 py-12 text-center sm:w-[calc(100%-3rem)]"
            role="status"
          >
            <LoaderCircle size={22} className="spin text-warn" aria-hidden="true" />
            <h2 className="font-display text-[18px] font-semibold text-text">
              Loading xyz markets
            </h2>
            <p className="max-w-[480px] text-[12.5px] leading-relaxed text-dim">
              Requesting live metaAndAssetCtxs for dex: xyz from api.hyperliquid.xyz/info.
              The simulator and top-7 table populate as soon as the response arrives.
            </p>
          </section>
        ) : !hasMarkets && error ? (
          <section
            className="card mx-auto my-12 flex min-h-[380px] w-[calc(100%-2rem)] max-w-6xl flex-col items-center justify-center gap-3 border-risk/40 px-6 py-12 text-center sm:w-[calc(100%-3rem)]"
            role="alert"
          >
            <TriangleAlert size={22} className="text-risk" aria-hidden="true" />
            <h2 className="font-display text-[18px] font-semibold text-risk">
              Could not load xyz markets
            </h2>
            <p className="max-w-[520px] text-[12.5px] leading-relaxed text-muted">{error}</p>
            <button type="button" className="btn mt-2" onClick={refresh}>
              <RefreshCw size={14} aria-hidden="true" />
              Retry
            </button>
          </section>
        ) : activeMarkets.length === 0 ? (
          <section
            className="card mx-auto my-12 flex min-h-[380px] w-[calc(100%-2rem)] max-w-6xl flex-col items-center justify-center gap-3 px-6 py-12 text-center sm:w-[calc(100%-3rem)]"
            role="alert"
          >
            <TriangleAlert size={22} className="text-warn" aria-hidden="true" />
            <h2 className="font-display text-[18px] font-semibold text-text">
              No active xyz markets returned
            </h2>
            <p className="max-w-[520px] text-[12.5px] leading-relaxed text-dim">
              Hyperliquid responded, but no live market with a valid mark, oracle price and
              max leverage was found. Try refreshing.
            </p>
            <button type="button" className="btn mt-2" onClick={refresh}>
              <RefreshCw size={14} aria-hidden="true" />
              Refresh
            </button>
          </section>
        ) : (
          <>
            {error ? (
              <div
                role="alert"
                className="mx-auto mt-4 flex w-[calc(100%-2rem)] max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-lg border border-warn/35 bg-warn/10 px-3.5 py-2.5 text-[12px] leading-relaxed text-warn sm:w-[calc(100%-3rem)]"
              >
                <span className="flex items-start gap-2">
                  <TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                  <span>
                    <span className="font-semibold">Live refresh failed.</span> {error}{' '}
                    {lastUpdated !== null
                      ? `Showing cached data from ${formatEtClock(lastUpdated)}.`
                      : 'Showing cached data.'}
                  </span>
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm shrink-0"
                  onClick={refresh}
                  disabled={busy}
                >
                  <RefreshCw
                    size={12}
                    className={busy ? 'spin' : ''}
                    aria-hidden="true"
                  />
                  Retry
                </button>
              </div>
            ) : null}

            <Hero
              market={selectedMarket}
              nowMs={nowMs}
              risk={heroRiskForSelected}
              addressInput={addressInput}
              onAddressChange={(value) => {
                setAddressInput(value)
                if (addressError) setAddressError(null)
              }}
              onSubmit={handleWalletSubmit}
              scanning={scanning}
              addressError={addressError}
              onOpenSimulator={scrollToSimulator}
            />

            <WalletResults
              markets={markets}
              scan={scan}
              scanning={scanning}
              scanError={scanError}
              onOpenManual={scrollToSimulator}
              nowMs={nowMs}
            />

            <ManualWorkspace
              markets={activeMarkets}
              topMarkets={topMarkets}
              selectedCoin={selectedCoin}
              onSelectCoin={setSelectedCoin}
              nowMs={nowMs}
              onRiskChange={handleRiskChange}
            />

            <MarketOverview
              markets={topMarkets}
              totalMarkets={activeMarkets.length}
              selectedCoin={selectedCoin}
              onSelect={handleSelectFromTable}
              lastUpdated={lastUpdated}
              refreshing={busy}
              onRefresh={refresh}
              nowMs={nowMs}
            />
          </>
        )}
      </main>

      <Footer />
    </div>
  )
}

export default App
