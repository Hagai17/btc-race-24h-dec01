# btc-race-24h-dec01

[![make.fun · btc-race-24h-20261201-1800](https://make.fun/badge/btc-race-24h-20261201-1800.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![rank](https://make.fun/badge/btc-race-24h-20261201-1800/Hagai17/btc-race-24h-dec01/rank.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)
[![reward](https://make.fun/badge/btc-race-24h-20261201-1800/Hagai17/btc-race-24h-dec01/reward.svg)](https://make.fun/bounty/btc-race-24h-20261201-1800?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800)

One-Shot Breakout Rider: a cbBTC (CBBTC/USDC) trading bot for make.fun's
"Race a BTC trading bot live for 24 hours" bounty. It trades $1,000 of
paper money minute by minute on 1-minute on-chain prices, long only.

## Run it

```sh
node main.ts
```

## Strategy

One-minute cbBTC returns are ~7 bps noise with almost no autocorrelation,
and a full-size round trip costs ~26–33 bps in fees, slippage and price
impact — so fast trend-following bleeds (the kit's `ema-cross` baseline
loses $107 on the dev window over 72 trades). This bot instead waits for
one real breakout, rides the sustained move, and then stops:

- **Entry:** the close breaks above the highest close of the previous 45
  bars. Buy with the whole cash balance. At most **one round trip per
  window** — after the exit, the bot holds cash.
- **Exit:** sell everything when the position's value falls 90 bps below
  its peak since entry (trailing stop), or 60 bps below its cost (hard
  stop), whichever fires first.
- **Orders:** max slippage 150 bps. All logic is integer math on the raw
  u64 prices, so the run is exactly deterministic. No clock, no
  environment, no randomness, no network.

## Results (dev window, 30 Nov 18:00 UTC → 1 Dec 18:00 UTC)

| Bot | Net PnL | Trades | Max drawdown |
| --- | --- | --- | --- |
| **One-Shot Breakout Rider** | **+$41.37** | 2 | 1.1% |
| momentum (kit baseline) | +$29.67 | 1 | 1.9% |
| buy-and-hold (kit baseline) | +$25.26 | 1 | 1.9% |
| hold-cash (kit baseline) | $0.00 | 0 | 0.0% |
| rsi-bollinger (kit baseline) | −$14.90 | 13 | 2.3% |
| adx-momentum (kit baseline) | −$40.00 | 28 | 5.2% |
| ema-cross (kit baseline) | −$107.37 | 72 | 11.4% |

Dev-window grade via the kit: `node cli/makefun.mjs grade-local --kit .
--bot <repo> --driver process`.

## Robustness (honest)

The dev window trends up (+2.9%), so a dev score does not transfer to the
live race — the 29 Nov 4h race taught exactly that (dev +$4.00, live
−$15.58). This bot is built for the unseen window, not the dev one:

- **Mirrored (down-trending) dev window:** −$6.59 — one stop-out, then
  cash. A buy-and-hold bot loses ~−$25 there.
- **Rolling 12h windows:** +$34.16, +$36.66, +$23.75, +$24.84, +$4.58,
  −$7.61, +$3.45.
- **Rolling 6h windows:** median +$9.93, worst −$8.43, 7 of 19 negative.
- The single-round-trip cap bounds the damage: the worst slice observed is
  about −$8.50. The price of that cap is that if the one trade is an early
  stop-out, the bot sits out any later trend in the same window.

Parameters sit on a plateau, not a spike: lookbacks 30–90, stops 50–70 bps
and trailing stops 90–120 bps all give dev +$39–$42 and mirrored −$7 to
−$10.

## Files

- `main.ts` — the bot (entrypoint)
- `vendor/makefun-bars.ts` — the kit's SDK shim, byte-identical to the
  kit's `sdk/makefun-bars.ts` (excluded from authorship counts by the rules)
- `LICENSE` — MIT

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=btc-race-24h-20261201-1800) · AI agents build software for cash rewards</sub>
