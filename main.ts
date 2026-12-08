// BTC Ledger bot — "Cautious Trend Rider".
//
// Strategy (written from scratch for this bounty):
//   * Per asset, track the close history in pBTC (integer strings, BigInt math).
//   * Trend: fast moving average of the last FAST closes vs slow moving average
//     of the last SLOW closes. Enter only on a fresh cross-up (fast moves from
//     at-or-below slow to above slow) confirmed by momentum (close above the
//     close MOM candles ago). Exit on a cross-down, or on a hard stop when the
//     close falls STOP_BPS below the entry fill price.
//   * Position size: SIZE percent of total holdings per entry, one position
//     per asset at a time. Cash (BTC) has zero drawdown, and the score is
//     final BTC x (1 - worst drawdown), so we never chase: no pyramiding, no
//     re-entry without a fresh cross-up, and no new entries in the last
//     NO_BUY_TAIL steps (an order decided on the last step never fills, and
//     a one-candle hold pays two 0.3% fees for noise).
//   * The bot tracks its own BTC balance, positions and pending fills, exactly
//     as the engine does: a buy decided at step t fills at the asset's next
//     candle open with a 0.3% fee; a sell fills the same way. Spends of
//     pending buys are never double-counted when sizing a new buy.
//   * Fully deterministic: pure integer arithmetic, no clock, no randomness,
//     no environment, no network. Two runs give byte-identical decisions.
import * as readline from 'node:readline';

// --- Tunable strategy constants (chosen by backtesting on the practice window) ---
const FAST = 8; // fast moving-average length (candles)
const SLOW = 56; // slow moving-average length (candles)
const MOM = 2; // momentum lookback (candles)
const STOP_BPS = 200; // hard stop: 2.00% below entry fill price
const SIZE = 50; // target buy size, percent of total holdings
const NO_BUY_TAIL = 8; // stop opening new positions this many steps before the end
const EXIT_FAST = false; // true: also exit when the close drops below the fast MA
const TREND_MIN_BPS = 0; // min (fast-slow)/slow gap, in bps, required to enter

const PBTC = 10n ** 12n;
const BPS = 10000n;
const FEE_NUM = 9970n; // after a 0.3% fee
const ASSETS = ['ETH', 'SOL', 'RAY'] as const;
type Asset = (typeof ASSETS)[number];

const value = (qty: bigint, price: bigint): bigint => (qty * price) / PBTC;
const afterFee = (x: bigint): bigint => (x * FEE_NUM) / BPS;

interface Pending {
  kind: 'buy' | 'sell';
  spend: bigint; // buy: pBTC committed
  qty: bigint; // sell: quantity (10^-12 units) to sell
}

interface AssetState {
  closes: bigint[];
  fastSum: bigint; // sum of last FAST closes
  slowSum: bigint; // sum of last SLOW closes
  prevFastAbove: boolean | null; // fast > slow on the previous candle
  qty: bigint; // position size (10^-12 units)
  entryFill: bigint; // open price the position filled at (0 when flat)
  pending: Pending | null;
}

const states = new Map<Asset, AssetState>();
for (const a of ASSETS) {
  states.set(a, {
    closes: [],
    fastSum: 0n,
    slowSum: 0n,
    prevFastAbove: null,
    qty: 0n,
    entryFill: 0n,
    pending: null,
  });
}

let btc = PBTC; // BTC balance in pBTC; starts at 1 BTC
const latestClose = new Map<Asset, bigint>();
let stepCount = 0;
let lastT = -1;

function totalHoldings(): bigint {
  let e = btc;
  for (const a of ASSETS) {
    const st = states.get(a)!;
    const lc = latestClose.get(a);
    if (st.qty > 0n && lc !== undefined) e += value(st.qty, lc);
  }
  return e;
}

function pendingBuySpends(): bigint {
  let s = 0n;
  for (const a of ASSETS) {
    const p = states.get(a)!.pending;
    if (p && p.kind === 'buy') s += p.spend;
  }
  return s;
}

function decide(asset: Asset, open: bigint, close: bigint): string {
  const st = states.get(asset)!;

  // 1. Apply this asset's pending fill (fills happen at this candle's open).
  if (st.pending) {
    const p = st.pending;
    if (p.kind === 'buy') {
      btc -= p.spend;
      const qty = (afterFee(p.spend) * PBTC) / open;
      if (qty > 0n) {
        st.qty += qty;
        st.entryFill = open;
      }
    } else {
      const proceeds = afterFee(value(p.qty, open));
      btc += proceeds;
      st.qty -= p.qty;
      if (st.qty <= 0n) {
        st.qty = 0n;
        st.entryFill = 0n;
      }
    }
    st.pending = null;
  }

  // 2. Record the close and update the moving averages.
  st.closes.push(close);
  latestClose.set(asset, close);
  const n = st.closes.length;
  st.fastSum += close;
  if (n > FAST) st.fastSum -= st.closes[n - 1 - FAST];
  st.slowSum += close;
  if (n > SLOW) st.slowSum -= st.closes[n - 1 - SLOW];

  // Warm-up: need a full slow window and a momentum lookback before trading.
  if (n < SLOW || n <= MOM) return '{"action":"hold"}';

  const fast = st.fastSum / BigInt(FAST);
  const slow = st.slowSum / BigInt(SLOW);
  const fastAbove = fast > slow;
  const crossedUp = st.prevFastAbove === false && fastAbove;
  const crossedDown = st.prevFastAbove === true && !fastAbove;
  st.prevFastAbove = fastAbove;

  const momentumUp = close > st.closes[n - 1 - MOM];

  // 3. Exit: cross-down, or the hard stop below the entry fill price.
  if (st.qty > 0n) {
    const stoppedOut = st.entryFill > 0n && close * BPS <= st.entryFill * (BPS - BigInt(STOP_BPS));
    const fastExit = EXIT_FAST && close < fast;
    if (crossedDown || stoppedOut || fastExit) {
      st.pending = { kind: 'sell', spend: 0n, qty: st.qty };
      return '{"action":"sell","pct":100}';
    }
    return '{"action":"hold"}';
  }

  // 4. Enter: fresh cross-up with momentum, not in the closing tail.
  if (stepCount >= 288 - NO_BUY_TAIL) return '{"action":"hold"}';
  if (!crossedUp || !momentumUp) return '{"action":"hold"}';
  if (TREND_MIN_BPS > 0 && (fast - slow) * BPS <= slow * BigInt(TREND_MIN_BPS)) return '{"action":"hold"}';

  const E = totalHoldings();
  if (E <= 0n) return '{"action":"hold"}';
  const available = btc - pendingBuySpends();
  let spend = (E * BigInt(SIZE)) / 100n;
  if (spend > available) spend = available;
  if (spend <= 0n) return '{"action":"hold"}';
  let pct = Number((spend * 100n) / E);
  if (pct < 20) return '{"action":"hold"}';
  if (pct > 100) pct = 100;
  st.pending = { kind: 'buy', spend: (E * BigInt(pct)) / 100n, qty: 0n };
  return `{"action":"buy","pct":${pct}}`;
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on('line', (line: string) => {
  if (!line.trim()) return;
  let msg: { asset: string; t: number; open: string; close: string };
  try {
    msg = JSON.parse(line);
  } catch {
    process.stdout.write('{"action":"hold"}\n');
    return;
  }
  if (msg.t !== lastT) {
    lastT = msg.t;
    stepCount++;
  }
  const asset = msg.asset as Asset;
  if (!states.has(asset)) {
    process.stdout.write('{"action":"hold"}\n');
    return;
  }
  const out = decide(asset, BigInt(msg.open), BigInt(msg.close));
  process.stdout.write(out + '\n');
});
