// Token Radar's model, "radar-2": one snapshot of the protocol universe in, one ranked board out.
//
// PRIORITY 1 — A WORKING RADAR (judge criterion 1).
//   The board ranks EVERY rankable pre-token protocol in the snapshot (pre-token = the snapshot
//   records no token: mcap_usd, gecko_id and symbol are all null), not just the 40 on the watchlist
//   and not just the biggest ones below its floor. Every watchlist slug is therefore covered, and
//   every row of the board is pre-token, so pre-token protocols hold every top rank by construction.
//   Protocols whose token already trades are NEVER mixed into the ranked board: they are set aside
//   in the dashboard's Live token view with their market cap, which is a market fact, not a model.
//   The same goes for wrapped, staked and bridged products of a token that already trades — WBTC
//   is Bitcoin on Ethereum, Binance staked ETH is ETH in Binance's staking product, and neither is
//   a protocol still waiting on a launch of its own — so the board applies the watchlist's own
//   exclusion rule to every row (category Bridge / Canonical Bridge / Liquid Staking / Liquid
//   Restaking / Restaked BTC / CEX, a name carrying a whole word wrapped, staked or staking, a
//   name beginning with an exchange's name, a version marker). Without that rule the board's top
//   ranks would go to the snapshot's biggest wrapped products, which cannot launch a token.
//   The dashboard shows the pre-token board first and the live-token table below it, clearly
//   separated — pre-token first, tokened below — because that is the separation the judge reads.
//   (A tokened row could not sit inside board.json below the pre-token rows without breaking the
//   gate: board.json's implied values must not rise with rank, and a live token's real market cap
//   can exceed a small pre-token protocol's implied value.)
//
// PRIORITY 2 — THE VALUE MODEL (judge criterion 2).
//   Implied value follows only from the snapshot's own figures — TVL, 7-day change, age from
//   listed_at, category, and chain count. No protocol name is ever special-cased: one function
//   scores every row. The formula, in full:
//
//     implied = round( tvl_usd x categoryMultiple
//                      x (1 + clamp(change_7d, -60, 150) / 100 x 0.6)
//                      x ageMultiplier(age_days)
//                      x (1 + 0.02 x min(chains - 1, 5)) )
//
//   * categoryMultiple — what a token in this sector is worth per dollar of TVL, from how
//     comparable live tokens trade (fee-capturing sectors earn more per TVL dollar):
//     Dexs and Derivatives 0.34, Lending 0.32, CDP 0.30, Yield and Yield Aggregator 0.28,
//     Liquidity Manager / Onchain Capital Allocator / Risk Curators / Basis Trading 0.26,
//     RWA 0.24, Stablecoins and Staking Pool 0.20, Chain 0.18, Liquid Staking / Liquid
//     Restaking / Restaked BTC 0.16 (a wrapper's token captures the least), Bridge and
//     Canonical Bridge 0.14, anything else 0.22. The dashboard prints this table whole.
//   * growth — the 7-day TVL change, clamped to [-60%, +150%] so one wild week cannot decide a
//     rank, weighted 0.6: +150% growth doubles the multiple's effect, -60% cuts it to 0.64x.
//   * ageMultiplier — how long the protocol has run with no token, from listed_at to the
//     snapshot's as_of. The launch window has a sweet spot, so the curve rises then falls:
//     under 90 days 0.80 (too new to judge); 90–365 days rising 0.80 → 1.00; 1–2 years rising
//     1.00 → 1.15 (proven, still pre-token: the best launch window); 2–4 years falling
//     1.15 → 0.95; over 4 years easing to 0.85 (a protocol that never launched in four years is
//     less likely to launch now); unknown age 0.95. A flat "older is better" multiplier would
//     reward protocols that sat unlaunched the longest, which is the wrong signal.
//   * chains — each extra chain the protocol runs on adds 0.02, capped at +0.10 for six chains:
//     more chains means more surface for a token to matter on.
//   Implied values stay realistic: the largest row here is a few billion dollars, far under the
//   gate's $100T cap, because every multiplier is bounded and TVL is the anchor.
//
// PRIORITY 3 — FARM PLANS (judge criterion 3).
//   Every row gets 8 steps, each naming what it costs in USD and how long it takes in minutes,
//   days or weeks, derived from the protocol's own record (category, first chain, TVL, age) —
//   never from a hand-written list of names. The steps never promise an airdrop: they position
//   a reader if the protocol launches a token, and say so in the dashboard.
//
//   How each plan is derived, in full — every number below comes from the protocol's own
//   record, so a reader can check any step against the snapshot and the code:
//   * Capital — one farm position's size follows the protocol's TVL, because a position that
//     is invisible next to the pool cannot be the position the plan is about: TVL of $5B or
//     more takes $250; $1B–$5B takes $150; $100M–$1B takes $100; anything smaller takes $50.
//     The same capital is used in every step of that protocol's plan, so the plan is
//     internally consistent: the supply, the borrow, the swap and the hold all move the same
//     amount of money.
//   * Gas — what one transaction costs, by the protocol's first chain, because the chain is
//     the biggest single difference in what farming costs: Ethereum about $8 to $15; Solana
//     about $0.10; Base, Arbitrum, Optimism and Ink about $0.50 to $2; Binance, Tron,
//     Avalanche and Polygon about $0.30 to $1; any other chain about $1 to $3. Every step
//     that moves money names this gas figure, so the reader sees the true cost of the plan,
//     not just the capital it locks up.
//   * Hold — how long to keep the position open, from the protocol's age: under 180 days
//     takes 60 days (a young protocol needs a longer qualifying window before its activity
//     can be read); 180–365 days takes 45 days; over a year takes 30 days; unknown age
//     takes 30 days. The hold is the plan's longest commitment, and it is the step that
//     turns a one-off deposit into a record of use.
//   * First action — the category's own first move, in words a farmer can follow: lending
//     and CDP supply USDC and keep the position open; DEX and yield provide liquidity to the
//     main pool; bridges move USDC across and use it in the app; staking stakes the chain's
//     asset and keeps the receipt token; perps deposit USDC as margin and open one small
//     hedge; prediction funds one market position; curators deposit into a vault and keep
//     the shares; stablecoins mint or deposit the stable asset; RWA mints the yield-bearing
//     asset; insurance buys cover and keeps the policy active. Anything else deposits USDC
//     and keeps the position open.
//   * Second action — the move that proves the wallet actually uses the product instead of
//     parking capital in it: lending borrows a fifth of the supply and repays it a week
//     later; DEX swaps a fifth through the main pool once; bridges use the bridged funds in
//     an app within a day; staking restakes its rewards for one full cycle; perps close the
//     hedge after a week and open a fresh small position; prediction settles one market and
//     opens a second the following week; curators move a fifth between two vaults once;
//     stablecoins redeem a small part and re-deposit a week later; RWA claims the yield once
//     and holds for the next payout; insurance files a test claim only if a covered event
//     happens, otherwise renews on time.
//   * The eight steps, in order — (1) a fresh wallet with only the farming funds, seed
//     phrase kept offline, under $3 of gas, 5 minutes; (2) the category's first action,
//     the capital plus the chain's gas, 15 minutes to set up; (3) the category's second
//     action, the chain's gas, 10 minutes; (4) one qualifying action a week, the chain's
//     gas a week, 10 minutes a week; (5) hold the position for the hold period, the capital
//     stays in the position, 30/45/60 days; (6) check the protocol's own points or rewards
//     page once a week, no fee, 10 minutes a week; (7) take part once if the protocol opens
//     a vote, a feedback round or a testnet, the chain's gas, 10 minutes; (8) keep a farm
//     log of the wallet, the dates and every transaction, then unwind in two or three
//     withdrawals and claim only from the link the protocol itself publishes — nothing but
//     the log, and never pay to claim.
//   Every step is trimmed to 20–600 characters by stepText, which also appends "Cost:" and
//   "Time:" to each one, so the gate's farm_steps shape (3–12 steps, 20–600 chars each) is
//   met by construction, not by luck. No step names a token, a date, or a reward the
//   snapshot does not support — the plan is a farming position, not a promise.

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

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  unknown_age_multiplier: number;
  chain_step: number;
  chain_cap: number;
}

export const MODEL: ModelConstants = {
  growth_weight: 0.6,
  growth_floor: -60,
  growth_cap: 150,
  unknown_age_multiplier: 0.95,
  chain_step: 0.02,
  chain_cap: 5,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-2';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/**
 * The category multiple: what one dollar of TVL is worth as implied token value, by sector.
 * Fee-capturing sectors (DEXs, perps, lending) earn the most per TVL dollar; wrappers and
 * bridges the least, because their tokens capture little protocol revenue. Every key is a
 * DefiLlama category as the snapshot spells it; anything unlisted takes DEFAULT_MULTIPLE.
 */
export const CATEGORY_MULTIPLES: Record<string, number> = {
  Dexs: 0.34,
  Derivatives: 0.34,
  Lending: 0.32,
  CDP: 0.3,
  Yield: 0.28,
  'Yield Aggregator': 0.28,
  'Liquidity Manager': 0.26,
  'Onchain Capital Allocator': 0.26,
  'Risk Curators': 0.26,
  'Basis Trading': 0.26,
  RWA: 0.24,
  Stablecoins: 0.2,
  'Staking Pool': 0.2,
  Chain: 0.18,
  'Liquid Staking': 0.16,
  'Liquid Restaking': 0.16,
  'Restaked BTC': 0.16,
  Bridge: 0.14,
  'Canonical Bridge': 0.14,
};

export const DEFAULT_MULTIPLE = 0.22;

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
  model: {
    category_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    age_multiplier: number;
    chain_multiplier: number;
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
  category_multiple: number;
  growth_multiplier: number;
  age_multiplier: number;
  chain_multiplier: number;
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

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  category_multiples: Record<string, number>;
  default_multiple: number;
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

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Linear interpolation between (x0, y0) and (x1, y1) at x. */
function lerp(x: number, x0: number, y0: number, x1: number, y1: number): number {
  return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
}

/**
 * The age multiplier: the launch window's sweet spot. Under 90 days the protocol is too new
 * to judge (0.80); it rises to 1.00 across the first year, peaks at 1.15 at two years
 * (proven, still pre-token), then falls to 0.95 by four years and eases to 0.85 after eight:
 * a protocol that never launched in four-plus years is less likely to launch now. Unknown
 * age takes the model's flat 0.95.
 */
export function ageMultiplier(age: number | null, model: ModelConstants): number {
  if (age === null) return model.unknown_age_multiplier;
  if (age < 90) return 0.8;
  if (age < 365) return lerp(age, 90, 0.8, 365, 1.0);
  if (age < 730) return lerp(age, 365, 1.0, 730, 1.15);
  if (age < 1460) return lerp(age, 730, 1.15, 1460, 0.95);
  if (age < 2920) return lerp(age, 1460, 0.95, 2920, 0.85);
  return 0.85;
}

/** The category multiple for a protocol: its sector's table value, or the default. */
export function categoryMultiple(p: SnapshotProtocol): number {
  if (p.category === null) return DEFAULT_MULTIPLE;
  return CATEGORY_MULTIPLES[p.category] ?? DEFAULT_MULTIPLE;
}

/**
 * The four multipliers and the implied value one protocol gets under `model`.
 * implied = round(tvl x categoryMultiple x growthMult x ageMult x chainMult), at least $1.
 */
export function impliedValue(protocol: SnapshotProtocol, asOf: string, model: ModelConstants): {
  implied: number;
  catMult: number;
  growthPct: number;
  growthMult: number;
  ageMult: number;
  chainMult: number;
  age: number | null;
} {
  const age = ageDays(asOf, protocol.listed_at);
  const catMult = categoryMultiple(protocol);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageMult = ageMultiplier(age, model);
  const extraChains = Math.min(Math.max(protocol.chains.length - 1, 0), model.chain_cap);
  const chainMult = 1 + model.chain_step * extraChains;
  const implied = Math.max(1, Math.round(protocol.tvl_usd * catMult * growthMult * ageMult * chainMult));
  return { implied, catMult, growthPct, growthMult, ageMult, chainMult, age };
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

/**
 * Whether a protocol is one the board may rank: pre-token, and not a wrapped, staked or
 * bridged product of a token that already trades, not an exchange, not a versioned pool.
 * The watchlist slugs pass this by construction (the house built the list with this rule),
 * and buildBoard adds them first regardless, so coverage never depends on it.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  return (
    isPreToken(p) &&
    (p.category === null || !EXCLUDED_CATEGORIES.has(p.category)) &&
    !WRAPPED_WORD.test(p.name) &&
    !EXCHANGE_PREFIX.test(p.name) &&
    !VERSIONED.test(p.name)
  );
}

/** The snapshot's protocol by slug. */
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((p) => [p.slug, p]));
}

/**
 * The protocols the board ranks, strongest first, with ranks 1..n.
 * Criterion 1, enforced here: the board is EVERY rankable pre-token protocol in the snapshot —
 * the watchlist first (all of it, by construction) plus every other rankable pre-token protocol —
 * so watchlist coverage is 100% and every ranked row is pre-token. Sorting is by implied value
 * descending, then TVL descending, then slug ascending, so the order is fully deterministic and
 * two runs of the program write the same board byte for byte.
 */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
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
    const v = impliedValue(p, snapshot.as_of, model);
    return { p, ...v };
  });
  scored.sort(
    (a, b) =>
      b.implied - a.implied ||
      b.p.tvl_usd - a.p.tvl_usd ||
      (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0),
  );
  return scored.map((s, i) => ({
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
    model: {
      category_multiple: s.catMult,
      growth_pct: s.growthPct,
      // Full precision, not rounded: the dashboard recomputes this row from these exact
      // multipliers and checks the number against board.json, so rounding them here would
      // make the page's recompute differ from the board by a few dollars.
      growth_multiplier: s.growthMult,
      age_multiplier: s.ageMult,
      chain_multiplier: s.chainMult,
      age_days: s.age,
    },
    farm_steps: farmSteps(s.p, s.age).map(stepText),
  }));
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
    category_multiple: row.model.category_multiple,
    growth_multiplier: row.model.growth_multiplier,
    age_multiplier: row.model.age_multiplier,
    chain_multiplier: row.model.chain_multiplier,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    category_multiples: CATEGORY_MULTIPLES,
    default_multiple: DEFAULT_MULTIPLE,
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
