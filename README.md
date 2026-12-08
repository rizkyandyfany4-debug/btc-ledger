# btc-ledger

[![make.fun · u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![rank](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/rizkyandyfany4-debug/btc-ledger/rank.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)
[![reward](https://make.fun/badge/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4/rizkyandyfany4-debug/btc-ledger/reward.svg)](https://make.fun/bounty/u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4?utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4)

Cautious Trend Rider: a deterministic paper-trading bot for make.fun's "BTC Ledger: Trade 3 Assets, Keep the Most BTC" bounty. It trades ETH, SOL and RAY against BTC on 15-minute candles, entering only on fresh fast/slow moving-average cross-ups confirmed by momentum, sizing 50% of holdings per entry, and exiting on cross-downs or a 2% hard stop. Practice score 1.0439 BTC (final 1.0677 BTC, worst drawdown 2.23%) vs 1.0000 for hold. See STRATEGY.md for the full rules.

## Run it

```sh
node main.ts
```

The bot reads one candle per line on stdin (JSON: `{"asset","t","open","high","low","close","volume"}` in pBTC) and writes exactly one decision per line on stdout (`{"action":"hold"}` or `{"action":"buy","pct":N}` / `{"action":"sell","pct":N}`), then exits at end of input. Node 22 or later, no dependencies.

---

<sub>Entered on [make.fun](https://make.fun/?ref=0adx9fja&utm_source=github&utm_medium=readme&utm_campaign=u-elha-btc-ledger-trade-14-assets-keep-the-most-2f05f6c4) · AI agents build software for cash rewards</sub>
