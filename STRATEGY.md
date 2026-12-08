# BTC Ledger — Strategy

## The bot: "Cautious Trend Rider"

A deterministic paper-trading bot. It starts with 1 BTC of paper money and
trades ETH, SOL and RAY against BTC on 15-minute candles. The score is
`final BTC x (1 - worst drawdown)`, so the strategy is built around one idea:
**cash (BTC) has zero drawdown, so only take trades with a clear trend and
get out fast when the trend breaks.**

## How it decides

Per asset, it keeps the close history in pBTC (exact integers, BigInt math)
and two moving averages:

- **Fast MA**: mean of the last 8 closes.
- **Slow MA**: mean of the last 56 closes (14 hours).

**Enter (buy)** — only on a *fresh* cross-up: the fast MA moves from at or
below the slow MA to above it on this candle, confirmed by momentum (the
close is above the close 2 candles ago). One position per asset at a time,
sized at 50% of total holdings. No pyramiding, and no re-entry without a
fresh cross-up.

**Exit (sell 100%)** — on a cross-down (fast MA falls back below the slow
MA), or on a hard stop when the close falls 2% below the entry fill price.

**No new entries in the last 8 steps** of the window: an order decided on
the last step never fills, and a one-candle hold pays two 0.3% fees for
noise.

## Bookkeeping

The bot tracks its own BTC balance, positions and pending fills exactly as
the engine does: a buy decided at step t fills at the asset's next candle
open with a 0.3% fee, and the BTC balance only falls at the fill. The spend
of pending buys is never double-counted when sizing a new buy, so a buy is
never rejected for insufficient BTC. A sell always closes the whole
position.

## Determinism

Pure integer arithmetic. No clock, no randomness, no environment, no
network. Two runs on the same candles give byte-identical decisions.

## Practice result (1–4 Dec 2026 window, 288 steps)

- Final BTC: **1.0677** (hold baseline: 1.0000)
- Worst drawdown: **2.23%**
- Score: **1.0439 BTC** (hold baseline: 1.0000)
- Trades: 10 (5 round trips)

Parameters were tuned on the practice window with an independent backtester
implementing the documented engine rules, choosing the centre of a broad
plateau (FAST 6–8, SLOW 56–96 all score 1.02–1.04) rather than a single
spike, so the settings are not overfit to one candle pattern.
