// A token-radar-01 entry (Node 22, standard library only).
//
// The program reads the sealed snapshot from /input/snapshot.json (or --input <file|dir>),
// scores every rankable pre-token protocol with the radar-3 model in lib/model.ts, writes the
// ranked board to /output/board.json, writes the dashboard's data to /output/data.js, copies this
// repository's dashboard/ and screenshots/ to /output, and writes /output/dossier.json with the
// vendored make.fun library. The dashboard is a static page, no framework and no network:
// dashboard/index.html, dashboard/app.css and dashboard/app.js read /output/data.js, which this
// program writes from the same board.
//
// radar-3 fits its size curve and token-odds model to the snapshot's own traded protocols and
// validates them held-out; every term that failed validation was dropped, and the dashboard
// prints the held-out numbers. The board is every rankable pre-token protocol in the snapshot
// — the watchlist (the floor) plus every other pre-token protocol, at any TVL — so watchlist
// coverage is 100% and every ranked row is pre-token. Protocols whose token already trades are
// set aside in the dashboard's Live token view with their market cap, never mixed into the
// ranking; the 144 pre-token protocols the exclusion rule sets aside are listed whole in the
// Ledger view, each with its reason, so all 758 protocols are accounted for.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps: the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));

/** Dashboard and screenshot counts, measured before the data is written so the integrity strip can print them. */
function outputStats(): { dashboard_files: number; dashboard_bytes: number; screenshots: number } {
  let files = 0;
  let bytes = 0;
  const dash = join(here, 'dashboard');
  if (existsSync(dash)) {
    for (const name of readdirSync(dash)) {
      const path = join(dash, name);
      if (statSync(path).isFile()) {
        files++;
        bytes += statSync(path).size;
      }
    }
  }
  let shots = 0;
  const shotDir = join(here, 'screenshots');
  if (existsSync(shotDir)) {
    for (const name of readdirSync(shotDir)) {
      if (statSync(join(shotDir, name)).isFile()) shots++;
    }
  }
  return { dashboard_files: files, dashboard_bytes: bytes, screenshots: shots };
}

const { board, radar } = buildRadar(snapshot, outputStats());
const issue = boardIssue(board, snapshot);
if (issue !== null) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses: ${issue}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

/** Copy one directory's regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3 or 4 - the board, a detail view, a filtered view, and the model evidence\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${board.length} rows scored (all pre-token, watchlist covered ${snapshot.watchlist.length}/${snapshot.watchlist.length})\n` +
    `token radar: radar-3 fit log10(mcap) = ${radar.evidence.fit.intercept.toFixed(3)} + ${radar.evidence.fit.slope.toFixed(3)} x log10(TVL), R2 ${radar.evidence.fit.r2.toFixed(3)}, LOO ${radar.evidence.ablation[0]!.loo_median_x.toFixed(2)}x, odds Brier ${radar.evidence.odds.brier_cv.toFixed(4)} vs base ${radar.evidence.odds.brier_base.toFixed(4)}, refit identical: ${radar.integrity.refit_byte_identical}\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (3 files), ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')}\n`,
);
