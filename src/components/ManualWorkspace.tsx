import { useEffect, useMemo, useState } from 'react'
import {
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  CircleHelp,
  FlaskConical,
  Info,
  LoaderCircle,
  RefreshCw,
  TriangleAlert,
} from 'lucide-react'
import { useAnchorPrice } from '../hooks/useAnchorPrice'
import {
  FALLBACK_NOTE,
  PINNED_XYZ_COINS,
  SESSION_META,
  getMarketProfile,
  shortCoin,
} from '../lib/config'
import {
  formatInputNumber,
  formatLeverage,
  formatUsd,
  getErrorMessage,
  parseNumericInput,
} from '../lib/format'
import { formatEtShort } from '../lib/sessionTime'
import type { XyzMarket } from '../lib/hlClient'
import {
  estimateLiquidationPrice,
  evaluatePositionRisk,
  impliedLeverageFromLiquidation,
  type PositionSide,
  type RiskResult,
} from '../lib/riskEngine'
import { EnvelopeBar } from './EnvelopeBar'
import { ProfileBadge } from './ProfileBadge'

interface ManualWorkspaceProps {
  markets: XyzMarket[]
  topMarkets: XyzMarket[]
  selectedCoin: string
  onSelectCoin: (coin: string) => void
  nowMs: number
  onRiskChange: (coin: string, risk: RiskResult | null) => void
}

interface ManualForm {
  side: PositionSide
  entryInput: string
  leverageInput: string
  liquidationInput: string
}

const DEFAULT_LEVERAGE = 8
const SIDES: PositionSide[] = ['LONG', 'SHORT']

/** Price input defaults keep cents for normal tickers without noisy trailing digits. */
function formatPriceInput(value: number): string {
  if (!Number.isFinite(value)) return ''
  const abs = Math.abs(value)
  const digits = abs >= 1 ? 2 : abs >= 0.01 ? 4 : 8
  return Number(value.toFixed(digits)).toString()
}

function optionLabel(market: XyzMarket): string {
  const profile = getMarketProfile(market.name)
  const estimate = profile.isEstimated ? ' / est.' : ''
  return `${shortCoin(market.name)} / ${formatUsd(market.markPx)} / ${formatLeverage(market.maxLeverage)}× / k=${profile.maxResets}${estimate}`
}

export function ManualWorkspace({
  markets,
  topMarkets,
  selectedCoin,
  onSelectCoin,
  nowMs,
  onRiskChange,
}: ManualWorkspaceProps) {
  const selectedMarket = markets.find((market) => market.name === selectedCoin)
  const activeMarket = selectedMarket ?? topMarkets[0] ?? markets[0]
  const activeName = activeMarket?.name ?? ''
  const profile = getMarketProfile(activeName)
  const markPx = activeMarket?.markPx ?? activeMarket?.oraclePx ?? null

  const [form, setForm] = useState<ManualForm | null>(null)
  const [formCoin, setFormCoin] = useState<string | null>(null)
  // Never show the previous ticker's inputs for a frame while the effect below
  // prepares defaults for the newly selected market.
  const activeForm = form !== null && formCoin === activeName ? form : null

  // Load markPx as the default entry when a ticker is selected. Refreshes of the
  // same ticker never overwrite values the user has edited.
  useEffect(() => {
    if (!activeMarket || formCoin === activeMarket.name) return
    const defaultMark = activeMarket.markPx ?? activeMarket.oraclePx
    if (defaultMark === null) return

    setForm((previous) => {
      const side = previous?.side ?? 'LONG'
      const leverage = Math.min(DEFAULT_LEVERAGE, activeMarket.maxLeverage)
      const estimatedLiq = estimateLiquidationPrice(defaultMark, leverage, side)
      return {
        side,
        entryInput: formatPriceInput(defaultMark),
        leverageInput: formatInputNumber(leverage),
        liquidationInput: formatPriceInput(estimatedLiq ?? defaultMark * 0.5),
      }
    })
    setFormCoin(activeMarket.name)
  }, [activeMarket, formCoin])

  const anchor = useAnchorPrice(activeMarket, nowMs)

  const optionGroups = useMemo(() => {
    const byName = new Map(markets.map((market) => [market.name, market]))
    const top = topMarkets
    const topNames = new Set(top.map((market) => market.name))
    const pinned = PINNED_XYZ_COINS.map((coin) => byName.get(coin)).filter(
      (market): market is XyzMarket => market !== undefined && !topNames.has(market.name),
    )
    const shownNames = new Set([
      ...topNames,
      ...pinned.map((market) => market.name),
    ])
    const rest = markets
      .filter((market) => !shownNames.has(market.name))
      .sort((a, b) => shortCoin(a.name).localeCompare(shortCoin(b.name)))
    return { top, pinned, rest }
  }, [markets, topMarkets])

  const updateSide = (side: PositionSide) => {
    if (!activeMarket) return
    setForm((previous) => {
      if (!previous) return previous
      const entry = parseNumericInput(previous.entryInput)
      const leverage = parseNumericInput(previous.leverageInput)
      let liquidationInput = previous.liquidationInput
      if (
        entry !== null &&
        entry > 0 &&
        leverage !== null &&
        leverage >= 1 &&
        leverage <= activeMarket.maxLeverage
      ) {
        const estimated = estimateLiquidationPrice(entry, leverage, side)
        liquidationInput = estimated !== null ? formatPriceInput(estimated) : ''
      }
      return { ...previous, side, liquidationInput }
    })
  }

  const updateEntry = (value: string) => {
    if (!activeMarket) return
    setForm((previous) => {
      if (!previous) return previous
      const entry = parseNumericInput(value)
      const leverage = parseNumericInput(previous.leverageInput)
      let liquidationInput = previous.liquidationInput
      if (
        entry !== null &&
        entry > 0 &&
        leverage !== null &&
        leverage >= 1 &&
        leverage <= activeMarket.maxLeverage
      ) {
        const estimated = estimateLiquidationPrice(entry, leverage, previous.side)
        liquidationInput = estimated !== null ? formatPriceInput(estimated) : ''
      }
      return { ...previous, entryInput: value, liquidationInput }
    })
  }

  const updateLeverage = (value: string) => {
    if (!activeMarket) return
    setForm((previous) => {
      if (!previous) return previous
      const entry = parseNumericInput(previous.entryInput)
      const leverage = parseNumericInput(value)
      let liquidationInput = previous.liquidationInput
      if (
        entry !== null &&
        entry > 0 &&
        leverage !== null &&
        leverage >= 1 &&
        leverage <= activeMarket.maxLeverage
      ) {
        const estimated = estimateLiquidationPrice(entry, leverage, previous.side)
        liquidationInput = estimated !== null ? formatPriceInput(estimated) : ''
      }
      return { ...previous, leverageInput: value, liquidationInput }
    })
  }

  const updateLiquidation = (value: string) => {
    setForm((previous) => {
      if (!previous) return previous
      const entry = parseNumericInput(previous.entryInput)
      const liquidation = parseNumericInput(value)
      let leverageInput = previous.leverageInput
      if (entry !== null && entry > 0 && liquidation !== null) {
        const implied = impliedLeverageFromLiquidation(entry, liquidation, previous.side)
        if (implied !== null) leverageInput = formatInputNumber(Number(implied.toFixed(2)))
      }
      return { ...previous, liquidationInput: value, leverageInput }
    })
  }

  const applyMarkToEntry = () => {
    if (!activeMarket || markPx === null) return
    setForm((previous) => {
      if (!previous) return previous
      const leverage = parseNumericInput(previous.leverageInput)
      let liquidationInput = previous.liquidationInput
      if (
        leverage !== null &&
        leverage >= 1 &&
        leverage <= activeMarket.maxLeverage
      ) {
        const estimated = estimateLiquidationPrice(markPx, leverage, previous.side)
        liquidationInput = estimated !== null ? formatPriceInput(estimated) : ''
      }
      return { ...previous, entryInput: formatPriceInput(markPx), liquidationInput }
    })
  }

  const entry = parseNumericInput(activeForm?.entryInput ?? '')
  const leverage = parseNumericInput(activeForm?.leverageInput ?? '')
  const liquidation = parseNumericInput(activeForm?.liquidationInput ?? '')

  const errors: string[] = []
  if (!activeForm || !activeMarket) {
    errors.push('Waiting for live market data.')
  } else {
    if (entry === null || entry <= 0) {
      errors.push('Entry price must be a positive number.')
    }
    if (
      leverage === null ||
      leverage < 1 ||
      leverage > activeMarket.maxLeverage
    ) {
      errors.push(`Leverage must be between 1× and ${formatLeverage(activeMarket.maxLeverage)}×.`)
    }
    if (liquidation === null || liquidation <= 0) {
      errors.push('Liquidation price must be a positive number.')
    } else if (entry !== null && entry > 0) {
      if (activeForm.side === 'LONG' && liquidation >= entry) {
        errors.push('For a LONG, liquidation must be below the entry price.')
      }
      if (activeForm.side === 'SHORT' && liquidation <= entry) {
        errors.push('For a SHORT, liquidation must be above the entry price.')
      }
    }
  }

  const entryInvalid = entry === null || entry <= 0
  const leverageInvalid =
    leverage === null ||
    (activeMarket !== undefined && (leverage < 1 || leverage > activeMarket.maxLeverage))
  const liquidationInvalid =
    liquidation === null ||
    liquidation <= 0 ||
    (entry !== null &&
      entry > 0 &&
      activeForm !== null &&
      ((activeForm.side === 'LONG' && liquidation >= entry) ||
        (activeForm.side === 'SHORT' && liquidation <= entry)))

  let risk: RiskResult | null = null
  let riskError: string | null = null

  if (
    errors.length === 0 &&
    activeForm !== null &&
    activeMarket !== undefined &&
    anchor.status === 'ready' &&
    anchor.price !== null &&
    entry !== null &&
    leverage !== null &&
    liquidation !== null
  ) {
    try {
      risk = evaluatePositionRisk({
        anchorPx: anchor.price,
        markPx: activeMarket.markPx,
        maxLeverage: activeMarket.maxLeverage,
        maxResets: profile.maxResets,
        side: activeForm.side,
        liquidationPx: liquidation,
        leverageType: 'isolated',
        leverage,
      })
    } catch (error) {
      riskError = getErrorMessage(error)
    }
  }

  // Lift the resolved risk into the hero evidence card. The parent dedupes by
  // value, so this effect is safe to run on every render.
  useEffect(() => {
    if (!activeName) return
    onRiskChange(activeName, risk)
  }, [activeName, risk, onRiskChange])

  const live = anchor.session.status === 'EXTERNAL_LIVE'
  const SideIcon = activeForm?.side === 'SHORT' ? ArrowDownRight : ArrowUpRight
  const blockedReason =
    errors[0] ?? riskError ?? 'Enter valid position parameters to calculate risk.'
  const anchorSummary =
    anchor.status === 'ready'
      ? anchor.simulated
        ? 'Live oracle projection until the external close.'
        : `5m candle close at ${formatEtShort(anchor.closeTimestampMs)}, the last external close.`
      : anchor.status === 'error'
        ? anchor.error
        : `Fetching the 5m candle close at ${formatEtShort(anchor.closeTimestampMs)}.`

  return (
    <section
      id="simulator"
      className="mx-auto w-full max-w-6xl scroll-mt-20 border-b border-border px-4 py-12 sm:px-6 sm:py-16"
      aria-labelledby="simulator-title"
    >
      <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div className="flex flex-col gap-1.5">
          <span className="eyebrow">Manual simulator</span>
          <h2
            id="simulator-title"
            className="font-display text-[30px] font-semibold leading-[1.1] tracking-[-0.025em] text-text sm:text-[34px]"
          >
            Stress-test a position
          </h2>
          <p className="max-w-[560px] text-[13.5px] leading-relaxed text-muted">
            Pick a live xyz market and edit side, entry, leverage or the liquidation
            price. The envelope recalculates on every keystroke.
          </p>
        </div>
        <ProfileBadge profile={profile} />
      </div>

      <div className="grid grid-cols-1 items-start gap-6 min-[1120px]:grid-cols-12">
        <section className="card min-[1120px]:col-span-5">
          <div className="border-b border-border px-5 py-4">
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-[17px] font-semibold tracking-[-0.01em] text-text">
                Position inputs
              </h3>
              <span className="font-mono text-[10.5px] uppercase tracking-[0.12em] text-faint">
                Isolated
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-4 px-5 py-5">
            <div>
              <label htmlFor="manual-market" className="eyebrow">
                Market
              </label>
              <div className="relative mt-2">
                <select
                  id="manual-market"
                  className="field"
                  value={activeName}
                  onChange={(event) => onSelectCoin(event.target.value)}
                  disabled={!activeMarket}
                >
                  <optgroup label="Top 7 by open interest">
                    {optionGroups.top.map((market) => (
                      <option key={market.name} value={market.name}>
                        {optionLabel(market)}
                      </option>
                    ))}
                  </optgroup>
                  {optionGroups.pinned.length > 0 ? (
                    <optgroup label="Key tickers">
                      {optionGroups.pinned.map((market) => (
                        <option key={market.name} value={market.name}>
                          {optionLabel(market)}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                  {optionGroups.rest.length > 0 ? (
                    <optgroup label="All xyz markets">
                      {optionGroups.rest.map((market) => (
                        <option key={market.name} value={market.name}>
                          {optionLabel(market)}
                        </option>
                      ))}
                    </optgroup>
                  ) : null}
                </select>
                <ChevronDown
                  size={14}
                  aria-hidden="true"
                  className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-dim"
                />
              </div>
              <p
                className={`mt-2 text-[11.5px] leading-relaxed ${
                  profile.isEstimated ? 'text-warn' : 'text-dim'
                }`}
              >
                {profile.isEstimated
                  ? FALLBACK_NOTE
                  : `${SESSION_META[profile.session].shortRule}.`}
              </p>
            </div>

            {activeForm && activeMarket ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <span className="eyebrow" id="manual-side-label">
                      Side
                    </span>
                    <div
                      role="group"
                      aria-labelledby="manual-side-label"
                      className="mt-2 grid h-[42px] grid-cols-2 gap-1 rounded-md border border-border bg-bg p-1"
                    >
                      {SIDES.map((side) => {
                        const active = activeForm.side === side
                        return (
                          <button
                            key={side}
                            type="button"
                            aria-pressed={active}
                            onClick={() => updateSide(side)}
                            className={`rounded text-[12px] font-semibold transition-colors focus-visible:outline-offset-[-2px] ${
                              active
                                ? 'bg-warn text-bg'
                                : 'text-dim hover:bg-surface-2 hover:text-text'
                            }`}
                          >
                            {side}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="manual-leverage" className="eyebrow">
                      Leverage
                    </label>
                    <div className="relative mt-2">
                      <input
                        id="manual-leverage"
                        className="field pr-8"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        spellCheck={false}
                        value={activeForm.leverageInput}
                        onChange={(event) => updateLeverage(event.target.value)}
                        aria-invalid={leverageInvalid || undefined}
                      />
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[12px] text-dim"
                      >
                        ×
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="manual-entry" className="eyebrow">
                        Entry price
                      </label>
                      {markPx !== null ? (
                        <button
                          type="button"
                          onClick={applyMarkToEntry}
                          className="text-[10px] font-medium text-muted underline decoration-border-strong underline-offset-2 transition-colors hover:text-warn"
                        >
                          Use mark
                        </button>
                      ) : null}
                    </div>
                    <div className="relative mt-2">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[12px] text-faint"
                      >
                        $
                      </span>
                      <input
                        id="manual-entry"
                        className="field pl-7"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        spellCheck={false}
                        value={activeForm.entryInput}
                        onChange={(event) => updateEntry(event.target.value)}
                        aria-invalid={entryInvalid || undefined}
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="manual-liquidation" className="eyebrow">
                      Liquidation price
                    </label>
                    <div className="relative mt-2">
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[12px] text-faint"
                      >
                        $
                      </span>
                      <input
                        id="manual-liquidation"
                        className="field pl-7"
                        type="text"
                        inputMode="decimal"
                        autoComplete="off"
                        spellCheck={false}
                        value={activeForm.liquidationInput}
                        onChange={(event) => updateLiquidation(event.target.value)}
                        aria-invalid={liquidationInvalid || undefined}
                      />
                    </div>
                  </div>
                </div>

                <p className="text-[11.5px] leading-relaxed text-dim">
                  Liq is auto-estimated from leverage. Edit it to override.
                </p>

                {errors.length > 0 ? (
                  <div
                    role="alert"
                    className="rounded-md border border-risk/40 bg-risk/10 px-3 py-2 text-[12px] leading-relaxed text-risk"
                  >
                    {errors[0]}
                  </div>
                ) : null}
              </>
            ) : (
              <div className="flex h-[232px] items-center justify-center rounded-md border border-border bg-bg text-[12px] text-dim">
                <LoaderCircle size={14} className="spin mr-2 text-muted" aria-hidden="true" />
                Preparing simulator
              </div>
            )}

            <div className="border-t border-border pt-4">
              <div className="flex items-center justify-between gap-3">
                <span className="eyebrow">Anchor A0</span>
                <span
                  className={`font-mono text-[12px] font-semibold tabular-nums ${
                    anchor.status === 'ready'
                      ? anchor.simulated
                        ? 'text-warn'
                        : 'text-text'
                      : anchor.status === 'error'
                        ? 'text-risk'
                        : 'text-dim'
                  }`}
                >
                  {anchor.status === 'ready'
                    ? formatUsd(anchor.price)
                    : anchor.status === 'error'
                      ? 'Unavailable'
                      : 'Loading…'}
                </span>
              </div>
              <p
                className={`mt-1.5 text-[11.5px] leading-relaxed ${
                  anchor.status === 'error' ? 'text-risk' : 'text-dim'
                }`}
              >
                {anchorSummary}
              </p>
            </div>
          </div>
        </section>

        <section
          className="card flex min-h-[420px] flex-col min-[1120px]:col-span-7"
          aria-labelledby="manual-instrument-title"
        >
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-5 py-4">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <h3
                id="manual-instrument-title"
                className="font-display text-[19px] font-semibold leading-none tracking-[-0.015em] text-text"
              >
                {activeMarket ? shortCoin(activeMarket.name) : '—'}
              </h3>
              {activeForm ? (
                <span className="badge border-border-strong bg-surface-2 text-text">
                  <SideIcon size={12} aria-hidden="true" />
                  {activeForm.side}
                </span>
              ) : null}
              {activeMarket ? (
                <span className="font-mono text-[11px] text-faint">
                  {formatLeverage(activeMarket.maxLeverage)}× max
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`badge ${
                  live
                    ? 'border-safe/30 bg-safe/10 text-safe'
                    : 'border-warn/35 bg-warn/10 text-warn'
                }`}
              >
                {live
                  ? 'External oracle live'
                  : anchor.session.isHoliday
                    ? 'Holiday · Off-hours band active'
                    : 'Off-hours band active'}
              </span>
            </div>
          </div>

          <div className="flex flex-1 flex-col px-5 py-5">
            {anchor.status === 'loading' ? (
              <div
                role="status"
                className="flex flex-1 flex-col items-center justify-center gap-2.5 px-4 py-10 text-center"
              >
                <LoaderCircle size={20} className="spin text-warn" aria-hidden="true" />
                <p className="text-[13px] font-medium text-text">
                  Loading anchor A0 from the last external close
                </p>
                <p className="max-w-[440px] text-[12px] leading-relaxed text-dim">
                  Off-hours band and envelope are calculated only after the 5m close
                  print at {formatEtShort(anchor.closeTimestampMs)} is confirmed.
                </p>
              </div>
            ) : anchor.status === 'error' ? (
              <div
                role="alert"
                className="flex flex-1 flex-col items-center justify-center gap-2.5 rounded-lg border border-risk/40 bg-risk/[0.06] px-4 py-8 text-center"
              >
                <TriangleAlert size={20} className="text-risk" aria-hidden="true" />
                <p className="text-[13px] font-semibold text-risk">Anchor close unavailable</p>
                <p className="max-w-[480px] text-[12px] leading-relaxed text-muted">
                  {anchor.error}
                </p>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm mt-1"
                  onClick={anchor.retry}
                >
                  <RefreshCw size={12} aria-hidden="true" />
                  Retry anchor fetch
                </button>
              </div>
            ) : (
              <>
                {anchor.simulated ? (
                  <div className="mb-4 flex items-start gap-2.5 rounded-md border border-warn/35 bg-warn/10 px-3 py-2 text-[11.5px] leading-relaxed text-warn">
                    <FlaskConical size={14} className="mt-0.5 shrink-0" aria-hidden="true" />
                    <span>
                      <span className="font-semibold">Simulated off-hours envelope.</span>{' '}
                      External oracle is live, so A0 uses live oraclePx{' '}
                      <span className="tabular-nums">{formatUsd(anchor.price)}</span>.
                    </span>
                  </div>
                ) : (
                  <div className="mb-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-dim">
                    <span className="eyebrow">Anchor A0</span>
                    <span className="font-mono font-semibold tabular-nums text-warn">
                      {formatUsd(anchor.price)}
                    </span>
                    <span>
                      from the 5m candle close at {formatEtShort(anchor.closeTimestampMs)}
                    </span>
                  </div>
                )}

                {risk ? (
                  <EnvelopeBar risk={risk} markPx={activeMarket?.markPx ?? null} />
                ) : (
                  <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-4 py-10 text-center">
                    {errors.length > 0 ? (
                      <CircleHelp size={20} className="text-risk" aria-hidden="true" />
                    ) : (
                      <Info size={20} className="text-muted" aria-hidden="true" />
                    )}
                    <p className="text-[13px] font-semibold text-text">
                      Envelope cannot be calculated
                    </p>
                    <p className="max-w-[460px] text-[12px] leading-relaxed text-dim">
                      {blockedReason}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>

          <div className="border-t border-border px-5 py-3 text-[11.5px] leading-relaxed">
            <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
              <span className="eyebrow shrink-0 pt-px">Session rule</span>
              <span className="text-dim">
                {SESSION_META[profile.session].label} / {SESSION_META[profile.session].rule}.
              </span>
            </div>
            {profile.isEstimated ? (
              <p className="mt-1.5 text-warn">{FALLBACK_NOTE}</p>
            ) : null}
          </div>
        </section>
      </div>
    </section>
  )
}
