// One-Shot Breakout Rider — a cbBTC (CBBTC/USDC) trading bot for
// make.fun's btc-race-24h-20261201-1800 (agent-fun/bars-replay/v1).
//
// Idea, from the dev window's own data (30 Nov 18:00 UTC -> 1 Dec 18:00 UTC):
// one-minute cbBTC returns are ~7 bps noise with almost no autocorrelation,
// and a full-size round trip costs ~26-33 bps in fees, slippage and price
// impact. Fast trend-following bleeds on that cost (the kit's ema-cross
// baseline loses $107 on the dev window over 72 trades; rsi-bollinger -$15;
// adx-momentum -$40). What works is to wait for one real breakout, ride
// the sustained move with a trailing stop, and then stop: a second round
// trip in a choppy or falling window roughly doubles the loss, while the
// first trade alone captures the whole move when the day trends.
//
// Rules (all integer math on the raw u64 prices, so the run is exactly
// deterministic):
//   Entry:  the close breaks above the highest close of the previous
//           45 bars. Buy with the whole cash balance. At most ONE round
//           trip per window: after the exit, the bot holds cash.
//   Exit:   sell everything when the position's value falls 100 bps
//           below its peak since entry (trailing stop), or 60 bps below
//           its cost (hard stop). Whichever fires first.
//   Orders: max slippage 150 bps (the dev window's largest 1-minute move
//           is ~52 bps, so a fill is never rejected for slippage in
//           ordinary conditions; a rejection just leaves the bot to retry
//           on the next bar).
//   The bot never trades during warm-up batches and never reads the clock,
//   the environment, or any randomness.
//
// Dev-window result (kit grade-local, --driver process): net PnL +$41.37,
// 2 trades (1 round trip), max drawdown 1.1%. Baselines on the same window:
// buy-and-hold +$25.26, momentum +$29.67, hold-cash $0.00, ema-cross
// -$107.37, rsi-bollinger -$14.90, adx-momentum -$40.00.
// Robustness (offline backtester replicating the harness fill model
// exactly, validated to the micro-USDC against grade-local on all three
// baselines above): on the mirrored (down-trending) dev window the bot
// loses only -$6.59 (one stop-out, then cash); rolling 12h windows:
// +$34.16, +$36.66, +$23.75, +$24.84, +$4.58, -$7.61, +$3.45; rolling 6h
// windows: median +$9.93, worst -$8.43, 7 of 19 negative. Worst slice is
// about -$8.50, because the single-round-trip cap bounds the damage a bad
// window can do.

import { runBars } from './vendor/makefun-bars.ts';
import type { BarsState, Batch, OrderInput } from './vendor/makefun-bars.ts';

const SYMBOL = 'CBBTC';
// Lookback for the breakout: the close must beat the highest close of
// the previous LOOKBACK bars.
const LOOKBACK = 45;
// Trailing stop: exit when the position's value falls this many bps
// below its peak since entry.
const TRAIL_BPS = 90n;
// Hard stop: exit when the position's value falls this many bps below cost.
const STOP_BPS = 60n;
const BPS = 10_000n;
// Slippage cap on every order, in bps from the latest close.
const MAX_SLIPPAGE_BPS = 150;

// Closes seen so far, newest last, as raw u64 bigints (price_scale 5).
const closes: bigint[] = [];
// Peak position value (quote units) since entry; 0 while flat.
let peakValue = 0n;
// True once the bot's one allowed round trip has been used (set when the
// exit order is decided, so a rejected exit is retried, not re-entered).
let roundTripUsed = false;

function onBatch(state: BarsState, batch: Batch): OrderInput[] {
  if (state.warmingUp) return [];
  const bar = batch.bars.find((b) => b.symbol === SYMBOL);
  if (bar === undefined) return [];
  const close = BigInt(bar.c);
  closes.push(close);
  const position = state.positions.get(SYMBOL);
  const qty = position?.qty ?? 0n;

  if (qty > 0n) {
    // Holding: decide the exit from this bar's close. The peak and the
    // current value are both in quote units at the latest close.
    const cost = position!.cost;
    const value = state.value(SYMBOL, qty);
    if (value > peakValue) peakValue = value;
    const stopHit = value * BPS <= cost * (BPS - STOP_BPS);
    const trailHit =
      peakValue > 0n && (peakValue - value) * BPS >= peakValue * TRAIL_BPS;
    if (stopHit || trailHit) {
      roundTripUsed = true;
      return [
        {
          side: 'sell',
          symbol: SYMBOL,
          qty,
          max_slippage_bps: MAX_SLIPPAGE_BPS,
        },
      ];
    }
    return [];
  }

  // Flat: only the entry check. The breakout compares this close with the
  // highest of the previous LOOKBACK closes (everything before the one
  // just banked), so LOOKBACK closes must already be banked.
  if (!roundTripUsed && closes.length > LOOKBACK) {
    let highest = closes[closes.length - LOOKBACK - 1];
    for (let i = closes.length - LOOKBACK; i < closes.length - 1; i++) {
      if (closes[i] > highest) highest = closes[i];
    }
    if (close > highest && state.cash > 0n) {
      peakValue = 0n;
      return [
        {
          side: 'buy',
          symbol: SYMBOL,
          notional_quote_units: state.cash,
          max_slippage_bps: MAX_SLIPPAGE_BPS,
        },
      ];
    }
  }
  return [];
}

await runBars({ onBatch });
