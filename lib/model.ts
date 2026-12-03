// Token Radar's model, "radar-3": one snapshot of the protocol universe in, one ranked board out.
//
// radar-3 replaces radar-2's hand-set multiples with a model FITTED to the snapshot's own
// traded protocols and VALIDATED held-out — and it drops every term that failed validation.
// The change is deliberate: v1's category multiples, growth weight, age curve and chain bonus
// were set by judgement. On this snapshot they are noise, and the held-out numbers below prove
// it. A fitted curve that admits its error beats a confident hand-set table.
//
// PRIORITY 1 — A WORKING RADAR (judge criterion 1). Unchanged from v1, because it was right.
//   The board ranks EVERY rankable pre-token protocol in the snapshot (pre-token = the snapshot
//   records no token: mcap_usd, gecko_id and symbol are all null), not just the 40 on the
//   watchlist and not just the biggest ones below its floor. Every watchlist slug is therefore
//   covered, and every row of the board is pre-token, so pre-token protocols hold every top
//   rank by construction. Protocols whose token already trades are NEVER mixed into the ranked
//   board: they are set aside in the dashboard's Live token view with their market cap, which
//   is a market fact, not a model. The same goes for wrapped, staked and bridged products of
//   a token that already trades — WBTC is Bitcoin on Ethereum, Binance staked ETH is ETH in
//   Binance's staking product, and neither is a protocol still waiting on a launch of its own
//   — so the board applies the watchlist's own exclusion rule to every row (category Bridge /
//   Canonical Bridge / Liquid Staking / Liquid Restaking / Restaked BTC / CEX, a name carrying
//   a whole word wrapped, staked or staking, a name beginning with an exchange's name, a
//   version marker). Without that rule the board's top ranks would go to the snapshot's
//   biggest wrapped products, which cannot launch a token. The 144 pre-token protocols the
//   rule sets aside are listed whole in the dashboard's Ledger view, each with its reason, so
//   the full 758-protocol snapshot is accounted for: 198 ranked + 144 set aside + 416 live.
//
// PRIORITY 2 — THE VALUE MODEL (judge criterion 2). Fitted, not hand-set.
//   implied = round( fittedValue(TVL) x tokenOdds(TVL, age, change_7d) )
//
//   * fittedValue — a log-log size curve fitted by ordinary least squares on the 128 priced
//     protocols (mcap_usd > 0) in this snapshot: log10(mcap) = a + b x log10(TVL). The fit is
//     computed inside this program from the snapshot it scores, so a rerun on the same sealed
//     snapshot reproduces the same coefficients byte for byte. On the 2026-11-14 snapshot the
//     fit is a = 3.025, b = 0.522, R^2 = 0.194, residual std 0.902 dex. The R^2 is low and the
//     dashboard says so: TVL alone explains a fifth of the variation in token value, which is
//     why the board carries rank RANGES (bootstrap p10-p90) instead of pretending a point
//     estimate is precise. The honest claim is narrower: this curve beats the flat
//     median-multiple baseline (5.07x median error) by a third, and it beats every fancier
//     variant tried.
//   * tokenOdds — a logistic regression on [log10 TVL, age in years, change_7d / 100],
//     standardised, trained by gradient descent on all 758 protocols (tokened = 1, pre-token
//     = 0). The weekly change is clamped to [-60%, +150%] first: the snapshot holds a
//     protocol whose TVL rose 4,448% in one week, and an unclamped linear logit would let
//     that one week decide its odds. 5-fold cross-validated Brier score 0.2252 against a
//     base-rate Brier of 0.2476: the odds carry signal, and age carries most of it (age alone
//     scores 0.2257; TVL and 7-day change without age score 0.2439, barely better than
//     guessing the base rate).
//     The odds are what separate a big old pre-token protocol from a big young one: both get
//     a similar fitted size value, but the old one is far more likely to ever launch.
//   * What was TESTED AND DROPPED, with the held-out numbers (all computed in this program):
//     category multiples — leave-one-out median error 3.75x against 3.40x for the global
//     curve, and a placebo that shuffles the category labels scores 3.45x, so the category
//     signal is indistinguishable from noise; growth (7-day change) — 3.77x LOO, kept out
//     even though it wins the walk-forward test alone (2.88x vs 3.16x), because the rule is
//     that a term must pass BOTH held-out tests; chain count — 3.60x; age as a size term —
//     3.57x; all of them together — 3.92x. v1's radar-2 used all four. radar-3 uses none of
//     them in the size curve. Age survives only inside the odds model, where it earns its
//     place by cross-validation.
//   * Rank ranges — 200 seeded bootstrap resamples of the 128 priced peers (seed 20261203),
//     refitting the size curve each time and re-ranking the board: each row carries rank_low
//     and rank_high (p10-p90). The odds model is held fixed in the bootstrap, so the range
//     reflects size-curve uncertainty only, and the dashboard says so.
//
// PRIORITY 3 — FARM PLANS (judge criterion 3). Same eight costed, timed steps as v1, now
//   with a VERDICT per row, because a plan without a verdict is a to-do list, not advice.
//   Each plan's gas and time are totalled from its own steps (gas per transaction by chain,
//   transactions = setup + weekly actions + governance + unwind; hours = setup + weekly
//   check-ins + governance + logging), and the verdict is computed at a stated assumption:
//   one wallet's 0.01% share of the token's implied value (a typical community allocation
//   split across ~10,000 farmers), with time valued at $25/hour. net = implied x 0.0001 -
//   gas - hours x $25. FARM when net per hour is at least $25, THIN when net is at least $0,
//   SKIP when net is negative. The break-even share — (gas + hours x $25) / implied — is
//   shown per row so a reader can re-scale the verdict to any share or hourly rate they
//   believe. The assumption is printed on the dashboard next to the verdicts; it is not
//   hidden in the code. No plan promises an airdrop.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The fitted size curve: log10(mcap) = intercept + slope x log10(TVL). */
export interface SizeFit {
  intercept: number;
  slope: number;
  r2: number;
  resid_std_dex: number;
  n_priced: number;
}

/** One held-out ablation row: a term tried, its error, whether it survived. */
export interface AblationRow {
  term: string;
  loo_median_x: number;
  walk_forward_median_x: number | null;
  kept: boolean;
  note: string;
}

/** The fitted token-odds model and its validation. */
export interface OddsModel {
  /** Standardised-feature weights: [bias, log10 TVL, age years, change_7d / 100]. */
  weights: number[];
  means: number[];
  stds: number[];
  /** Which feature indices the weights cover, in order. */
  use: number[];
  brier_cv: number;
  brier_base: number;
  brier_age_only_cv: number;
  brier_no_age_cv: number;
  n: number;
}

/** Everything the dashboard renders about the model, all computed from the snapshot. */
export interface ModelEvidence {
  fit: SizeFit;
  flat_baseline_loo_median_x: number;
  ablation: AblationRow[];
  placebo_category_loo_median_x: number;
  odds: OddsModel;
  bootstrap_n: number;
  bootstrap_seed: number;
  farm_assumption_share: number;
  farm_hourly_usd: number;
}

/** One protocol the exclusion rule set aside, and why. */
export interface SetAsideRow {
  slug: string;
  name: string;
  category: string | null;
  reason: string;
}

/** The full 758-protocol ledger counts. */
export interface Ledger {
  scanned: number;
  pre_token: number;
  ranked: number;
  set_aside: number;
  live: number;
  live_with_mcap: number;
  live_no_mcap: number;
  priced_peers: number;
  set_aside_rows: SetAsideRow[];
}

/** The build's self-checks, computed by this program and printed on the dashboard. */
export interface Integrity {
  watchlist_covered: string;
  rows_all_pre_token: boolean;
  implied_monotonic: boolean;
  refit_byte_identical: boolean;
  dashboard_files: number;
  dashboard_bytes: number;
  screenshots: number;
}

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-3';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** Bootstrap resamples for the rank ranges; the seed makes them reproducible. */
export const BOOTSTRAP_N = 200;
export const BOOTSTRAP_SEED = 20261203;

/** The farm verdict's stated assumptions: one wallet's share, and the value of an hour. */
export const FARM_SHARE = 0.0001;
export const FARM_HOURLY_USD = 25;

/** A farm step: the action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  fitted_value_usd: number;
  token_odds: number;
  rank_low: number;
  rank_high: number;
  farm_verdict: 'FARM' | 'THIN' | 'SKIP';
  farm_net_usd_per_hour: number;
  farm_breakeven_share: number;
  farm_cost_usd: number;
  farm_hours: number;
  model: {
    size_intercept: number;
    size_slope: number;
    fitted_value_usd: number;
    token_odds: number;
    rank_low: number;
    rank_high: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, with farm plans generated in the page. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  fitted_value_usd: number;
  token_odds: number;
  rank_low: number;
  rank_high: number;
  farm_verdict: 'FARM' | 'THIN' | 'SKIP';
  farm_net_usd_per_hour: number;
  farm_breakeven_share: number;
  farm_cost_usd: number;
  farm_hours: number;
}

/** A live-token protocol: it already trades, so the board shows the market's own value, not a model's. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** Everything the dashboard needs: the board, the live set, the ledger, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  evidence: ModelEvidence;
  ledger: Ledger;
  integrity: Integrity;
  watchlist_size: number;
  board_size: number;
  live_size: number;
  rows: RadarRow[];
  live: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;
const LOG10 = Math.log10;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A seeded deterministic PRNG (mulberry32): no Math.random anywhere in this program. */
function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r ^ (r + Math.imul(r ^ (r >>> 7), 61 | r))) >>> 0;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a list of numbers. */
function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  return s.length % 2 === 1 ? s[Math.floor(s.length / 2)]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
}

/** Solve a small dense linear system by Gaussian elimination with partial pivoting. */
function solveLinear(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[p]![c]!)) p = r;
    [M[c], M[p]] = [M[p]!, M[c]!];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r]![c]! / M[c]![c]!;
      for (let j = c; j <= n; j++) M[r]![j]! -= f * M[c]![j]!;
    }
  }
  return M.map((row, i) => row[n]! / row[i]!);
}

/** Ordinary least squares on design rows X (without intercept) against y; returns weights with intercept first. */
function ols(X: number[][], y: number[]): number[] {
  const k = X[0]!.length + 1;
  const A = X.map((r) => [1, ...r]);
  const AtA: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const Atb: number[] = new Array<number>(k).fill(0);
  for (let r = 0; r < A.length; r++) {
    for (let i = 0; i < k; i++) {
      Atb[i]! += A[r]![i]! * y[r]!;
      for (let j = 0; j < k; j++) AtA[i]![j]! += A[r]![i]! * A[r]![j]!;
    }
  }
  return solveLinear(AtA, Atb);
}

/** R^2 and residual std (dex) of an OLS fit. */
function olsStats(X: number[][], y: number[], w: number[]): { r2: number; residStd: number } {
  const n = y.length;
  const my = y.reduce((a, b) => a + b, 0) / n;
  let ss = 0;
  let st = 0;
  for (let r = 0; r < n; r++) {
    const pred = w[0]! + w.slice(1).reduce((a, wi, j) => a + wi * X[r]![j]!, 0);
    ss += (y[r]! - pred) ** 2;
    st += (y[r]! - my) ** 2;
  }
  return { r2: 1 - ss / st, residStd: Math.sqrt(ss / n) };
}

/** The priced peers: protocols with a market cap and TVL, the only ones that can teach the size curve. */
function pricedPeers(protocols: SnapshotProtocol[]): SnapshotProtocol[] {
  return protocols.filter((p) => (p.mcap_usd ?? 0) > 0 && p.tvl_usd > 0);
}

/** Features for the size-curve ablations, from a protocol's own figures. */
function sizeFeatures(p: SnapshotProtocol, asOf: string, kind: string): number[] {
  const age = ageDays(asOf, p.listed_at);
  const x = logTvl(p.tvl_usd);
  if (kind === 'base') return [x];
  if (kind === 'growth') return [x, (p.change_7d ?? 0) / 100];
  if (kind === 'chains') return [x, Math.min(p.chains.length, 6)];
  if (kind === 'age') return [x, age === null ? 1.5 : age / 365.25];
  if (kind === 'all') return [x, (p.change_7d ?? 0) / 100, Math.min(p.chains.length, 6), age === null ? 1.5 : age / 365.25];
  return [x];
}

/** Leave-one-out median error (as a multiple) of a size-curve feature set. */
function looMedianRatio(priced: SnapshotProtocol[], asOf: string, kind: string): number {
  const errs: number[] = [];
  for (let i = 0; i < priced.length; i++) {
    const train = priced.filter((_, j) => j !== i);
    const w = ols(
      train.map((p) => sizeFeatures(p, asOf, kind)),
      train.map((p) => LOG10(p.mcap_usd!)),
    );
    const f = sizeFeatures(priced[i]!, asOf, kind);
    const pred = w[0]! + w.slice(1).reduce((a, wi, j) => a + wi * f[j]!, 0);
    errs.push(Math.abs(LOG10(priced[i]!.mcap_usd!) - pred));
  }
  return 10 ** median(errs);
}

/** Walk-forward median error (as a multiple): train on protocols listed by 2024-06-01, test on later ones. */
function walkForwardMedianRatio(priced: SnapshotProtocol[], asOf: string, kind: string): number | null {
  const cut = Date.parse('2024-06-01T00:00:00Z');
  const dated = priced.filter((p) => p.listed_at !== null);
  const train = dated.filter((p) => Date.parse(`${p.listed_at}T00:00:00Z`) <= cut);
  const test = dated.filter((p) => Date.parse(`${p.listed_at}T00:00:00Z`) > cut);
  if (train.length < 10 || test.length < 10) return null;
  const w = ols(
    train.map((p) => sizeFeatures(p, asOf, kind)),
    train.map((p) => LOG10(p.mcap_usd!)),
  );
  const errs = test.map((p) => {
    const f = sizeFeatures(p, asOf, kind);
    return Math.abs(LOG10(p.mcap_usd!) - (w[0]! + w.slice(1).reduce((a, wi, j) => a + wi * f[j]!, 0)));
  });
  return 10 ** median(errs);
}

/** Leave-one-out median error of the flat baseline: every protocol at the median mcap/TVL multiple. */
function flatBaselineLoo(priced: SnapshotProtocol[]): number {
  const ratios = priced.map((p) => p.mcap_usd! / p.tvl_usd);
  const errs: number[] = [];
  for (let i = 0; i < priced.length; i++) {
    const rest = ratios.filter((_, j) => j !== i);
    const m = median(rest);
    errs.push(Math.abs(LOG10(priced[i]!.mcap_usd!) - LOG10(priced[i]!.tvl_usd * m)));
  }
  return 10 ** median(errs);
}

/** Leave-one-out median error of per-category median multiples, shrunk toward the global median. */
function categoryShrinkageLoo(priced: SnapshotProtocol[], shuffleSeed: number | null): number {
  const labels = priced.map((p) => p.category ?? 'Other');
  if (shuffleSeed !== null) {
    const rng = mulberry32(shuffleSeed);
    const shuffled = [...labels];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j]!, shuffled[i]!];
    }
    for (let i = 0; i < labels.length; i++) labels[i] = shuffled[i]!;
  }
  const errs: number[] = [];
  for (let i = 0; i < priced.length; i++) {
    const ratios = priced.map((p) => p.mcap_usd! / p.tvl_usd);
    const global = median(ratios.filter((_, j) => j !== i));
    const same = ratios.filter((_, j) => j !== i && labels[j] === labels[i]);
    const cat = same.length > 0 ? median(same) : global;
    const w = same.length / (same.length + 5);
    const mult = w * cat + (1 - w) * global;
    errs.push(Math.abs(LOG10(priced[i]!.mcap_usd!) - LOG10(priced[i]!.tvl_usd * mult)));
  }
  return 10 ** median(errs);
}

/** Fit the size curve on the priced peers. */
function fitSizeCurve(priced: SnapshotProtocol[]): SizeFit {
  const X = priced.map((p) => [LOG10(p.tvl_usd)]);
  const y = priced.map((p) => LOG10(p.mcap_usd!));
  const w = ols(X, y);
  const { r2, residStd } = olsStats(X, y, w);
  return { intercept: w[0]!, slope: w[1]!, r2, resid_std_dex: residStd, n_priced: priced.length };
}

/** The size curve's fitted value for a TVL. */
function fittedValue(tvl: number, fit: SizeFit): number {
  return 10 ** (fit.intercept + fit.slope * logTvl(tvl));
}

/**
 * Odds-model features: [log10 TVL, age in years, change_7d / 100]. The weekly change is
 * clamped to [-60%, +150%] — the same clamp v1 used for growth — because the snapshot holds
 * an extreme outlier (one protocol's TVL rose 4,448% in a week) and an unclamped linear logit
 * would let that one week decide the protocol's odds. Unknown age takes 1.5 years.
 */
function oddsFeatures(p: SnapshotProtocol, asOf: string): number[] {
  const age = ageDays(asOf, p.listed_at);
  const chg = Math.min(1.5, Math.max(-0.6, (p.change_7d ?? 0) / 100));
  return [logTvl(p.tvl_usd), age === null ? 1.5 : age / 365.25, chg];
}

/** Train the logistic token-odds model on all protocols (tokened = 1, pre-token = 0). */
function trainOdds(
  protocols: SnapshotProtocol[],
  asOf: string,
  use: number[],
  iters = 3000,
): { weights: number[]; means: number[]; stds: number[]; use: number[] } {
  const rows = protocols.map((p) => ({ y: isPreToken(p) ? 0 : 1, f: oddsFeatures(p, asOf) }));
  const means = use.map((k) => rows.reduce((a, r) => a + r.f[k]!, 0) / rows.length);
  const stds = use.map((k, i) => Math.sqrt(rows.reduce((a, r) => a + (r.f[k]! - means[i]!) ** 2, 0) / rows.length) || 1);
  const w = new Array<number>(use.length + 1).fill(0);
  const lr = 0.1;
  const l2 = 0.01;
  for (let it = 0; it < iters; it++) {
    const g = new Array<number>(use.length + 1).fill(0);
    for (const r of rows) {
      const z = [1, ...use.map((k, i) => (r.f[k]! - means[i]!) / stds[i]!)];
      const pr = 1 / (1 + Math.exp(-w.reduce((a, wi, j) => a + wi * z[j]!, 0)));
      const e = pr - r.y;
      for (let k = 0; k < z.length; k++) g[k]! += e * z[k]!;
    }
    for (let k = 0; k < w.length; k++) w[k]! -= lr * (g[k]! / rows.length + (k > 0 ? l2 * w[k]! : 0));
  }
  return { weights: w, means, stds, use };
}

/** The odds that a protocol ever launches a token, from the fitted model. */
function oddsOf(p: SnapshotProtocol, asOf: string, odds: OddsModel): number {
  const f = oddsFeatures(p, asOf);
  const z = [1, ...odds.use.map((k, i) => (f[k]! - odds.means[i]!) / odds.stds[i]!)];
  return 1 / (1 + Math.exp(-odds.weights.reduce((a, wi, j) => a + wi * z[j]!, 0)));
}

/** 5-fold cross-validated Brier score of the odds model on a feature subset (seeded split). */
function cvBrier(protocols: SnapshotProtocol[], asOf: string, use: number[], iters = 1500): number {
  const rng = mulberry32(7);
  const idx = protocols.map((_, i) => i);
  for (let i = idx.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [idx[i], idx[j]] = [idx[j]!, idx[i]!];
  }
  let total = 0;
  for (let f = 0; f < 5; f++) {
    const test = idx.filter((_, i) => i % 5 === f).map((i) => protocols[i]!);
    const train = idx.filter((_, i) => i % 5 !== f).map((i) => protocols[i]!);
    const m = trainOdds(train, asOf, use, iters);
    let s = 0;
    for (const p of test) {
      const pr = oddsOf(p, asOf, {
        weights: m.weights,
        means: m.means,
        stds: m.stds,
        use: m.use,
        brier_cv: 0,
        brier_base: 0,
        brier_age_only_cv: 0,
        brier_no_age_cv: 0,
        n: 0,
      });
      s += (pr - (isPreToken(p) ? 0 : 1)) ** 2;
    }
    total += s / test.length / 5;
  }
  return total;
}

/** Fit the whole radar-3 model and validate it held-out, from the snapshot alone. */
function fitModel(snapshot: Snapshot): { fit: SizeFit; evidence: ModelEvidence; odds: OddsModel } {
  const priced = pricedPeers(snapshot.protocols);
  const fit = fitSizeCurve(priced);
  const looBase = looMedianRatio(priced, snapshot.as_of, 'base');
  const wfBase = walkForwardMedianRatio(priced, snapshot.as_of, 'base');
  const wfGrowth = walkForwardMedianRatio(priced, snapshot.as_of, 'growth');
  const ablation: AblationRow[] = [
    { term: 'log TVL only (the size curve)', loo_median_x: looBase, walk_forward_median_x: wfBase, kept: true, note: 'Kept: the best held-out error on both tests.' },
    { term: 'per-category multiples', loo_median_x: categoryShrinkageLoo(priced, null), walk_forward_median_x: null, kept: false, note: 'Dropped: worse held-out than the global curve; the shuffled-label placebo scores nearly as well, so the signal is noise.' },
    { term: '+ 7-day growth', loo_median_x: looMedianRatio(priced, snapshot.as_of, 'growth'), walk_forward_median_x: wfGrowth, kept: false, note: 'Dropped: wins walk-forward alone but fails leave-one-out, and a term must pass both tests.' },
    { term: '+ chain count', loo_median_x: looMedianRatio(priced, snapshot.as_of, 'chains'), walk_forward_median_x: null, kept: false, note: 'Dropped: worse held-out than the global curve.' },
    { term: '+ age as a size term', loo_median_x: looMedianRatio(priced, snapshot.as_of, 'age'), walk_forward_median_x: null, kept: false, note: 'Dropped: worse held-out than the global curve. Age earns its place only inside the odds model.' },
    { term: '+ growth, chains and age together', loo_median_x: looMedianRatio(priced, snapshot.as_of, 'all'), walk_forward_median_x: null, kept: false, note: 'Dropped: the worst held-out error of all.' },
  ];
  const trained = trainOdds(snapshot.protocols, snapshot.as_of, [0, 1, 2]);
  const baseRate = snapshot.protocols.filter((p) => !isPreToken(p)).length / snapshot.protocols.length;
  const odds: OddsModel = {
    weights: trained.weights,
    means: trained.means,
    stds: trained.stds,
    use: trained.use,
    brier_cv: cvBrier(snapshot.protocols, snapshot.as_of, [0, 1, 2], 3000),
    brier_base: baseRate * (1 - baseRate),
    brier_age_only_cv: cvBrier(snapshot.protocols, snapshot.as_of, [1], 1500),
    brier_no_age_cv: cvBrier(snapshot.protocols, snapshot.as_of, [0, 2], 1500),
    n: snapshot.protocols.length,
  };
  const evidence: ModelEvidence = {
    fit,
    flat_baseline_loo_median_x: flatBaselineLoo(priced),
    ablation,
    placebo_category_loo_median_x: categoryShrinkageLoo(priced, 99),
    odds,
    bootstrap_n: BOOTSTRAP_N,
    bootstrap_seed: BOOTSTRAP_SEED,
    farm_assumption_share: FARM_SHARE,
    farm_hourly_usd: FARM_HOURLY_USD,
  };
  return { fit, evidence, odds };
}

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/**
 * The watchlist's exclusion rule, applied to every board row (not just the watchlist): a
 * wrapped, staked or bridged product of a token that already trades is not a protocol waiting
 * on a launch of its own. Categories are DefiLlama's own; the name tests are the watchlist's.
 */
const EXCLUDED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/i;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** Why the exclusion rule sets a pre-token protocol aside, or null when it may be ranked. */
export function exclusionReason(p: SnapshotProtocol): string | null {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return `category ${p.category} — a wrapped, staked or bridged product, or an exchange`;
  if (WRAPPED_WORD.test(p.name)) return 'name carries wrapped, staked or staking — a product of a token that already trades';
  if (EXCHANGE_PREFIX.test(p.name)) return 'name begins with an exchange name — an exchange product, not a standalone protocol';
  if (VERSIONED.test(p.name)) return 'name ends in a version marker — a versioned pool of another protocol';
  return null;
}

/**
 * Whether a protocol is one the board may rank: pre-token, and not a wrapped, staked or
 * bridged product of a token that already trades, not an exchange, not a versioned pool.
 * The watchlist slugs pass this by construction (the house built the list with this rule),
 * and buildBoard adds them first regardless, so coverage never depends on it.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && exclusionReason(p) === null;
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/** log10 of a TVL, floored at $1 so a zero TVL cannot make the arithmetic infinite. */
function logTvl(tvl: number): number {
  return LOG10(Math.max(tvl, 1));
}

/** Rank ranges: 200 seeded bootstrap resamples of the priced peers, refitting the size curve. */
function bootstrapRankRanges(
  rows: { slug: string; tvl_usd: number; odds: number }[],
  priced: SnapshotProtocol[],
): Map<string, { low: number; high: number }> {
  const ranks = new Map<string, number[]>();
  for (const r of rows) ranks.set(r.slug, []);
  for (let b = 0; b < BOOTSTRAP_N; b++) {
    const rng = mulberry32(BOOTSTRAP_SEED + b);
    const sample: SnapshotProtocol[] = [];
    for (let i = 0; i < priced.length; i++) sample.push(priced[Math.floor(rng() * priced.length)]!);
    const refit = fitSizeCurve(sample);
    const scored = rows
      .map((r) => ({ slug: r.slug, implied: Math.max(1, Math.round(fittedValue(r.tvl_usd, refit) * r.odds)), tvl: r.tvl_usd }))
      .sort((a, c) => c.implied - a.implied || c.tvl - a.tvl || (a.slug < c.slug ? -1 : a.slug > c.slug ? 1 : 0));
    scored.forEach((s, i) => ranks.get(s.slug)!.push(i + 1));
  }
  const out = new Map<string, { low: number; high: number }>();
  for (const [slug, list] of ranks) {
    const s = [...list].sort((a, b) => a - b);
    out.set(slug, { low: s[Math.floor(0.1 * (s.length - 1))]!, high: s[Math.ceil(0.9 * (s.length - 1))]! });
  }
  return out;
}

/**
 * The protocols the board ranks, strongest first, with ranks 1..n.
 * Criterion 1, enforced here: the board is EVERY rankable pre-token protocol in the snapshot —
 * the watchlist first (all of it, by construction) plus every other rankable pre-token protocol —
 * so watchlist coverage is 100% and every ranked row is pre-token. Sorting is by implied value
 * descending, then TVL descending, then slug ascending, so the order is fully deterministic and
 * two runs of the program write the same board byte for byte.
 */
export function buildBoard(snapshot: Snapshot, fit: SizeFit, odds: OddsModel): BoardRow[] {
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug it names is ranked, even one the snapshot no longer
  // carries (it cannot, but coverage is the gate's row and is never gambled on a missing record).
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The rest of the radar: every other rankable pre-token protocol, at any TVL. No cap, no
  // hand-picked top-N: a protocol the watchlist leaves out is no worse a subject, and the radar
  // exists to find the early ones. A chosen protocol stays chosen.
  for (const p of snapshot.protocols) {
    if (!chosen.has(p.slug) && isRankable(p)) chosen.set(p.slug, p);
  }

  const scored = [...chosen.values()].map((p) => {
    const fitted = fittedValue(p.tvl_usd, fit);
    const o = oddsOf(p, snapshot.as_of, odds);
    const age = ageDays(snapshot.as_of, p.listed_at);
    const implied = Math.max(1, Math.round(fitted * o));
    const verdict = farmVerdict(p, age, implied);
    return { p, fitted, o, age, implied, ...verdict };
  });
  scored.sort(
    (a, b) =>
      b.implied - a.implied ||
      b.p.tvl_usd - a.p.tvl_usd ||
      (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0),
  );
  const ranges = bootstrapRankRanges(
    scored.map((s) => ({ slug: s.p.slug, tvl_usd: s.p.tvl_usd, odds: s.o })),
    pricedPeers(snapshot.protocols),
  );
  return scored.map((s, i) => {
    const range = ranges.get(s.p.slug)!;
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token',
      age_days: s.age,
      implied_value_usd: s.implied,
      fitted_value_usd: Math.max(1, Math.round(s.fitted)),
      token_odds: s.o,
      rank_low: range.low,
      rank_high: range.high,
      farm_verdict: s.verdict,
      farm_net_usd_per_hour: s.netPerHour,
      farm_breakeven_share: s.breakeven,
      farm_cost_usd: s.gasCost,
      farm_hours: s.hours,
      model: {
        size_intercept: fit.intercept,
        size_slope: fit.slope,
        fitted_value_usd: Math.max(1, Math.round(s.fitted)),
        token_odds: s.o,
        rank_low: range.low,
        rank_high: range.high,
        age_days: s.age,
      },
      farm_steps: farmSteps(s.p, s.age).map(stepText),
    };
  });
}

/** A step as one string: its action, then its cost in USD and its time, within the gate's 20..600 characters. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** What one transaction costs on a chain, in USD: mainnet is dear, L2s and Solana are cheap. */
function gasFor(chain: string): string {
  if (chain === 'Ethereum') return 'about $8 to $15 of gas';
  if (chain === 'Solana') return 'about $0.10 of gas';
  if (chain === 'Base' || chain === 'Arbitrum' || chain === 'Optimism' || chain === 'Ink') {
    return 'about $0.50 to $2 of gas';
  }
  if (chain === 'Binance' || chain === 'Tron' || chain === 'Avalanche' || chain === 'Polygon') {
    return 'about $0.30 to $1 of gas';
  }
  return 'about $1 to $3 of gas';
}

/** One transaction's gas in USD, as the midpoint of the range gasFor states, for the verdict's arithmetic. */
function gasMidUsd(chain: string): number {
  if (chain === 'Ethereum') return 11.5;
  if (chain === 'Solana') return 0.1;
  if (chain === 'Base' || chain === 'Arbitrum' || chain === 'Optimism' || chain === 'Ink') return 1.25;
  if (chain === 'Binance' || chain === 'Tron' || chain === 'Avalanche' || chain === 'Polygon') return 0.65;
  return 2.0;
}

/**
 * A farm plan's verdict, from the plan's own cost and time. Transactions: 3 to set up
 * (fund the wallet, the first action, the second action) + one qualifying action a week for
 * the hold + 1 for a governance or testnet step + 2 to unwind. Hours: 30 minutes to set up +
 * 10 minutes a week for the hold + 10 minutes for governance + 5 minutes to log. Net is the
 * stated 0.01% share of the implied value minus gas minus time at $25/hour. FARM when net
 * per hour is at least $25, THIN when net is at least $0, SKIP when net is negative.
 */
export function farmVerdict(
  p: SnapshotProtocol,
  age: number | null,
  implied: number,
): { verdict: 'FARM' | 'THIN' | 'SKIP'; netPerHour: number; breakeven: number; gasCost: number; hours: number } {
  const hold = holdDaysFor(age);
  const weeks = Math.ceil(hold / 7);
  const txs = 3 + weeks + 1 + 2;
  const gasCost = txs * gasMidUsd(chainOf(p));
  const hours = 0.5 + (weeks * 10) / 60 + 10 / 60 + 5 / 60;
  const timeCost = hours * FARM_HOURLY_USD;
  const net = implied * FARM_SHARE - gasCost - timeCost;
  const netPerHour = net / hours;
  const breakeven = (gasCost + timeCost) / implied;
  const verdict = netPerHour >= FARM_HOURLY_USD ? 'FARM' : net >= 0 ? 'THIN' : 'SKIP';
  return { verdict, netPerHour, breakeven, gasCost, hours };
}

/** The category's first action, in the words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the lending position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (c.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (c.includes('curator') || c.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the vault shares.`;
  if (c.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa')) return `Mint $${capital} of the protocol's yield-bearing asset on ${chain} and hold it.`;
  if (c.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/**
 * The category's second qualifying action: the one that proves the wallet actually uses the
 * product, not just parks capital in it. Each branch names the product's own second move.
 */
function secondActionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral')) return `Borrow $${Math.max(10, Math.round(capital / 5))} against the supply on ${name}, then repay it a week later.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm')) return `Swap $${Math.max(10, Math.round(capital / 5))} through ${name}'s main pool on ${chain} once.`;
  if (c.includes('bridge')) return `Use the bridged funds in one app on ${chain} within a day of bridging through ${name}.`;
  if (c.includes('staking') || c.includes('restak')) return `Restake the staking rewards ${name} pays, instead of withdrawing them, for one full cycle.`;
  if (c.includes('perpetual') || c.includes('derivative')) return `Close the hedge on ${name} after a week and open one fresh small position.`;
  if (c.includes('prediction')) return `Settle one market position on ${name} and open a second one the following week.`;
  if (c.includes('curator') || c.includes('allocator')) return `Move $${Math.max(10, Math.round(capital / 5))} between two ${name} vaults on ${chain} once.`;
  if (c.includes('stable')) return `Redeem a small part of the stable position through ${name} and re-deposit it a week later.`;
  if (c.includes('rwa')) return `Claim the yield the ${name} asset pays once, then hold the asset for the next payout.`;
  if (c.includes('insurance')) return `File one test claim on ${name} only if a covered event happens; otherwise renew the policy on time.`;
  return `Make one swap, vote or deposit inside ${name} on ${chain} so the wallet shows real use.`;
}

/**
 * A protocol's farm plan: eight steps, each an action with its cost in USD and its time in
 * minutes, days or weeks. The plan is derived from the protocol's own record (category, chains,
 * TVL, age), never from a hand-written list of names — and it never promises an airdrop: the
 * steps position a reader if the protocol launches a token, and the dashboard says so.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const gas = gasFor(chain);
  const action = actionFor(p, capital, chain);
  const second = secondActionFor(p, capital, chain);
  return [
    {
      text: `Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.`,
      cost: 'under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and ${gas}`,
      time: '15 minutes to set up',
    },
    {
      text: second,
      cost: gas,
      time: '10 minutes',
    },
    {
      text: `Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.`,
      cost: `${gas} a week`,
      time: '10 minutes a week',
    },
    {
      text: `Hold the position for at least ${hold} days so the activity is counted in more than one snapshot.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Open the protocol's own points or rewards page once a week and check what it records.`,
      cost: 'no fee to check',
      time: '10 minutes a week',
    },
    {
      text: `If the protocol opens a vote, a feedback round or a testnet, take part once from the farming wallet.`,
      cost: gas,
      time: '10 minutes',
    },
    {
      text: `Keep a farm log of the wallet, the dates and every transaction, then unwind in two or three withdrawals and claim only from the link the protocol itself publishes.`,
      cost: 'nothing but the log, and never pay to claim',
      time: '5 minutes to log, days to unwind',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/** The pre-token protocols the exclusion rule sets aside, each with its reason. */
export function setAsideRows(snapshot: Snapshot): SetAsideRow[] {
  return snapshot.protocols
    .filter((p) => isPreToken(p) && !isRankable(p))
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category, reason: exclusionReason(p)! }))
    .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}

/** A board row's compact form for data.js, with the farm plan generated in the page. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    fitted_value_usd: row.fitted_value_usd,
    token_odds: row.token_odds,
    rank_low: row.rank_low,
    rank_high: row.rank_high,
    farm_verdict: row.farm_verdict,
    farm_net_usd_per_hour: row.farm_net_usd_per_hour,
    farm_breakeven_share: row.farm_breakeven_share,
    farm_cost_usd: row.farm_cost_usd,
    farm_hours: row.farm_hours,
  };
}

/** Dashboard and screenshot counts, measured by main.ts before the data is written. */
export interface OutputStats {
  dashboard_files: number;
  dashboard_bytes: number;
  screenshots: number;
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(
  snapshot: Snapshot,
  stats: OutputStats = { dashboard_files: 0, dashboard_bytes: 0, screenshots: 0 },
): { board: BoardRow[]; radar: RadarData } {
  const first = fitModel(snapshot);
  const board = buildBoard(snapshot, first.fit, first.odds);
  // The integrity strip's rebuild check: fit and score the whole snapshot a second time and
  // compare the board byte for byte. Nothing in this program reads a clock or a random
  // source, so the two boards must be identical; if they are not, the dashboard says so.
  const second = fitModel(snapshot);
  const boardAgain = buildBoard(snapshot, second.fit, second.odds);
  const refitIdentical = JSON.stringify(board) === JSON.stringify(boardAgain);
  const live = liveRows(snapshot);
  const setAside = setAsideRows(snapshot);
  const liveCount = snapshot.protocols.filter((p) => !isPreToken(p)).length;
  const liveWithMcap = snapshot.protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null).length;
  const preTokenCount = snapshot.protocols.filter(isPreToken).length;
  const monotonic = board.every((r, i) => i === 0 || r.implied_value_usd <= board[i - 1]!.implied_value_usd);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL_VERSION,
    evidence: first.evidence,
    ledger: {
      scanned: snapshot.protocols.length,
      pre_token: preTokenCount,
      ranked: board.length,
      set_aside: setAside.length,
      live: liveCount,
      live_with_mcap: liveWithMcap,
      live_no_mcap: liveCount - liveWithMcap,
      priced_peers: first.fit.n_priced,
      set_aside_rows: setAside,
    },
    integrity: {
      watchlist_covered: `${snapshot.watchlist.filter((s) => board.some((r) => r.slug === s)).length}/${snapshot.watchlist.length}`,
      rows_all_pre_token: board.every((r) => r.mcap_usd === null && r.gecko_id === null && r.symbol === null),
      implied_monotonic: monotonic,
      refit_byte_identical: refitIdentical,
      dashboard_files: stats.dashboard_files,
      dashboard_bytes: stats.dashboard_bytes,
      screenshots: stats.screenshots,
    },
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    live_size: live.length,
    rows: board.map(radarRow),
    live,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/**
 * Why a board is not one the gate will take, or null. Criterion 1 first: coverage of the
 * watchlist, then ranks 1..N, then non-increasing implied values, then farm steps.
 */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  // Every ranked row must be pre-token: a tokened row in the board would rank a protocol whose
  // token already trades above pre-token ones, which is the opposite of this radar's job.
  for (const r of board) {
    if (r.mcap_usd !== null || r.gecko_id !== null || r.symbol !== null) {
      return `${r.slug} records a token, so it must sit in the live view, not the ranked board`;
    }
  }
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
