# HIP-3 Off-Hours Risk Cockpit

Read-only risk terminal for stock perpetuals on Hyperliquid's `xyz` DEX. It answers one
question: can an off-hours oracle catch-up reach a position's liquidation price before the
next external session?

No backend, no wallet connection. Every request goes directly to
`https://api.hyperliquid.xyz/info`.

## Run

```bash
npm install
npm run dev      # local dev server
npm run build    # type-check + production bundle
npm run preview  # serve the production build
```

## What it does

- **Manual Simulator**: pick any live `xyz:` market, side, entry, leverage and liquidation
  price. Entry defaults to the live mark; liquidation is estimated from leverage and stays
  editable. Risk recalculates on every keystroke.
- **Check Wallet**: enter any `0x` address to read its open positions from
  `clearinghouseState` with `dex: "xyz"`. Every position gets its own risk card. Cross
  positions are always flagged `CROSS_SHARED_RISK`.
- **EnvelopeBar**: one axis with Envelope Low, Band Low, Anchor A0, Current Mark, Band High,
  Envelope High and a thick red `LIQ` needle, followed by the verdict and key figures.
- **Top 7 markets**: ranked by open interest in USD notional. Clicking a row loads the
  market into the simulator.

## Risk model

```
b  = 1 / maxLeverage                  (maxLeverage comes strictly from the live API)
Band Low / High     = A0 * (1 -/+ b)
Envelope Low / High = A0 * (1 -/+ b)^(k + 1)
```

- LONG is dangerous when `liquidationPx >= Envelope Low`.
- SHORT is dangerous when `liquidationPx <= Envelope High`.
- `k` is the number of oracle band resets.
- A0 is the 5m candle close at the last external close (`c` of the latest candle with
  `t <= closeTimestampMs`).
- While the external oracle is live, the UI shows a **Simulated off-hours envelope** built
  from the current `oraclePx` and marks it clearly.
- `CROSS_SHARED_RISK` overrides the isolated verdict because cross collateral and
  liquidation are shared across the whole `xyz` DEX.

### Session profiles (America/New_York, DST-aware via `Intl`)

| Profile     | External oracle active                                |
| ----------- | ----------------------------------------------------- |
| `US_EQUITY` | Sun 20:05 ET to Fri 20:00 ET                          |
| `US_INDEX`  | Sun 18:00 ET to Fri 17:00 ET, daily window 17:00-18:00 ET |

Explicit overrides live in `src/lib/config.ts` (`XYZ_OVERRIDES`). Every other `xyz:` ticker
uses the conservative fallback `{ maxResets: 1, session: 'US_EQUITY', isEstimated: true }`
and is labelled `ESTIMATED FALLBACK` / `EST.` in the UI.

## Project layout

```
src/
  lib/
    config.ts       session profiles, XYZ_OVERRIDES, fallback
    hlClient.ts     metaAndAssetCtxs, clearinghouseState, candleSnapshot
    sessionTime.ts  ET clock, session status, countdowns
    riskEngine.ts   band/envelope math, verdicts, leverage estimates
    format.ts       price, percent, USD and input formatting
  hooks/
    useNow.ts
    useXyzMarkets.ts
    useAnchorPrice.ts
  components/
    Header.tsx
    WorkspaceTabs.tsx
    ManualWorkspace.tsx
    WalletWorkspace.tsx
    PositionRiskCard.tsx
    EnvelopeBar.tsx
    MarketOverview.tsx
    ProfileBadge.tsx
    Footer.tsx
  App.tsx
```

## Notes

- Oracle catch-up mechanics: at reopen the oracle closes the gap to the external price in
  steps of up to ±50 bps every ~3 seconds; each reset re-anchors the perp band.
- Liquidation estimates ignore fees, funding and maintenance margin.
- Informational only. Not financial advice.
