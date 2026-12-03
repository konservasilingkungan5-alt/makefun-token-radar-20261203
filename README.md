# Token Radar — radar-3 (replacement entry for Kind Plasma)

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/konservasilingkungan5-alt/makefun-token-radar-20261203/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/konservasilingkungan5-alt/makefun-token-radar-20261203/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A replacement version of the [Kind Plasma](https://make.fun/bounty/token-radar-01?post=01a21b49-833e-77e2-834c-6f89b80c19cb#feed)
entry for the make.fun bounty
[Build the best token launch radar](https://make.fun/bounty/token-radar-01)
($1,325; closes Mon 14 Dec 2026 17:00 WIB). One Node 22 program (standard library only,
no network) reads the sealed DefiLlama snapshot, ranks every rankable pre-token protocol by
an implied token value, and writes a static dashboard, three screenshots and a dossier.

## What changed vs v1 (radar-2)

v1 scored protocols with hand-set multiples: category multiples (0.34x for Dexs down to
0.14x for bridges), a hand-drawn age curve, a growth weight of 0.6 and a chain bonus.
radar-3 replaces all of that with a model **fitted to the snapshot's own traded protocols
and validated held-out** — and it drops every term that failed validation:

| Term | Leave-one-out median error | Walk-forward | Kept? |
| --- | --- | --- | --- |
| log TVL only (the size curve) | **3.40x** | **3.16x** | **yes** |
| Per-category multiples | 5.11x | — | no |
| + 7-day growth | 3.76x | 2.88x | no — wins walk-forward alone but fails leave-one-out; a term must pass both |
| + chain count | 3.54x | — | no |
| + age as a size term | 3.55x | — | no |
| + growth, chains and age together | 3.87x | — | no |
| Flat median multiple (baseline) | 5.07x | — | baseline |
| Category multiples, labels shuffled (placebo) | 5.26x | — | placebo — random labels score nearly as well as the real ones |

The fitted size curve is `log10(mcap) = 3.025 + 0.522 × log10(TVL)`, fitted by least
squares on the 128 priced protocols (mcap > 0) in the snapshot: R² 0.194, residual std
0.902 dex. TVL alone explains about a fifth of the variation in token value — the
dashboard says so on purpose, and the board carries rank ranges instead of pretending a
point estimate is precise.

The implied value is the fitted size value times **fitted token odds**: a logistic
regression on log TVL, age in years and the 7-day change (clamped to −60%…+150%, because
one protocol's TVL rose 4,448% in a week and an unclamped logit would let that week
decide its odds), trained on all 758 protocols. 5-fold cross-validated Brier score
0.2252 against a base-rate Brier of 0.2476. Age carries the signal: age alone scores
0.2257; TVL and change without age score 0.2439, barely better than guessing the base
rate.

Every row also carries:

- **Rank range** — p10–p90 rank over 200 seeded bootstrap resamples of the 128 priced
  peers (seed 20261203), refitting the size curve each time. The odds model is held
  fixed, so the range reflects size-curve uncertainty only.
- **Farm verdict** — FARM / THIN / SKIP. Each plan's gas and time are totalled from its
  own steps and netted against a stated assumption: one wallet's **0.01% share** of the
  token's implied value (a typical community allocation split across ~10,000 farmers),
  with time valued at **$25/hour**. FARM when net per hour ≥ $25, THIN when net ≥ $0,
  SKIP when net < $0. The break-even share on each row lets a reader re-scale the
  verdict to any share or hourly rate. Board counts: 175 FARM, 12 THIN, 11 SKIP.
- **The full ledger** — 198 ranked + 144 set aside with a reason each + 416 live-token
  protocols = all 758 in the snapshot. Nothing is hidden.

The dashboard also prints a self-check strip the program computes at build time:
watchlist 40/40, all rows pre-token, implied values monotonic with rank, the model refit
in-process with the board byte-identical, dashboard files and screenshots.

## The board

- 758 protocols scanned, 40 on the watchlist (all covered), 198 ranked rows, all
  pre-token, top implied value $47.0M (Steakhouse Financial).
- The board is every rankable pre-token protocol: the watchlist first, plus every other
  pre-token protocol at any TVL. The watchlist's own exclusion rule is applied to every
  row (Bridge / Canonical Bridge / Liquid Staking / Liquid Restaking / Restaked BTC /
  CEX categories, wrapped/staked/staking names, exchange-name prefixes, version
  markers) — without it the top ranks would go to wrapped products that cannot launch
  a token.
- Farm plans: 8 steps per row, each with its cost in USD and its time, derived from the
  protocol's own record (category, first chain, TVL, age). No plan promises an airdrop.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input kit/input/snapshot.json
```

Writes `out/board.json`, `out/data.js`, `out/dashboard/` (3 files), `out/screenshots/`
(3 images) and `out/dossier.json`. Two runs produce byte-identical dossiers
(determinism is checked in-process too: the program fits and scores the snapshot twice
and compares the boards). Runtime ~11 s; the grader's limit is 120 s.

## Files

- `main.ts` — entrypoint: reads the snapshot, builds the board, writes the outputs.
- `lib/model-v1.ts` — the radar-2 model, kept for reference so the v1→v2 change is
  visible in the repo (not imported by `main.ts`).
- `dashboard/` — `index.html`, `app.css`, `app.js`: the static dashboard. It recomputes
  every row from the snapshot figures (fitted curve × odds) and checks the number
  `board.json` carries.
- `screenshots/` — `board.png` (the ranked board), `detail.png` (a protocol's detail
  view with model breakdown and farm verdict), `filtered.png` (the Dexs filter, 21
  rows), `model.png` (the model panel: fitted curve, held-out ablation table, token
  odds, farm-verdict rule). All 1440×900, under 512 KiB.
- `vendor/makefun-board.ts` — the kit's vendored dossier builder (unchanged).
- `kit/` — the official competition kit (unchanged, as downloaded).
- `.makefun/owner.json` — the owner's wallet address for the submission.

## Submission

Public repository: `makefun-token-radar-20261203` under `konservasilingkungan5-alt`
(license MIT). Submit the commit SHA on the bounty page with the owner's Phantom
signature; the transcript bundle is built only with the official kit CLI
(`node kit/cli/makefun.mjs bundle …` from inside the unpacked kit directory) and the
kit local check (`node kit/cli/makefun.mjs check …`) must pass before submitting.

## Honest limits

- The size curve's R² is 0.194: TVL explains a fifth of token value. The rank ranges
  and the dropped-terms table are the point — the model shows its error instead of
  hiding it behind confident multiples.
- The token-odds model is weak in absolute terms (Brier 0.2252 vs 0.2476 base rate).
  It separates old from young protocols; it does not predict launches.
- The farm verdict rests on a stated 0.01% share assumption. If a reader believes a
  different share or hourly rate, the break-even share on each row is the number to
  re-scale with.
- Implied values are estimates from a 2026-11-14 snapshot, not prices, and no farm
  plan promises an airdrop.
