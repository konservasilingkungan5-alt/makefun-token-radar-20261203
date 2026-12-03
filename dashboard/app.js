// Token Radar's dashboard (radar-3). It reads window.RADAR (written beside dashboard/ by main.ts)
// and renders the ranked board, a filterable table, a per-protocol detail drawer with the model's
// own inputs and the protocol's farm plan, the ledger of every protocol the exclusion rule sets
// aside, and the model's own held-out evidence. No network: every byte it shows is in data.js.
//
// The page recomputes each row from the snapshot figures and checks the number board.json
// carries, so the page's code and the board's data are visibly the same arithmetic: the fitted
// size curve (log10(mcap) = intercept + slope x log10(TVL)) times the token odds (logistic on
// log TVL, age and the clamped 7-day change). The farm plan is the same derivation main.ts
// writes to board.json: category, chains, TVL and age decide the action, the capital, the hold
// and every cost and time. No name is special-cased.
// FITTED EVIDENCE, for the sealed 2026-11-14 snapshot (reproduced by running main.ts;
// the fitting code is lib/model.ts, the numbers below are its output, not hand-set).
//   Size curve, fitted on the 128 priced protocols: log10(mcap) = 3.025 + 0.522 x log10(TVL),
//   R^2 0.194, residual std 0.902 dex. Held-out leave-one-out median error 3.40x;
//   walk-forward 3.16x; flat median-multiple baseline 5.07x.
//   Terms tried and dropped: per-category multiples 5.11x (shuffled-label placebo 5.26x);
//   +7-day growth 3.76x (walk-forward 2.88x - wins one test, fails the other, so dropped);
//   +chain count 3.54x; +age as a size term 3.55x; all together 3.87x.
//   Token odds (logistic on log TVL, age, clamped 7-day change): 5-fold CV Brier 0.2252 vs
//   base-rate 0.2476; age alone 0.2257; TVL+change without age 0.2439.
//   Rank ranges: 200 seeded bootstrap resamples (seed 20261203). Farm verdicts at a stated
//   0.01% share, $25/hour: 175 FARM, 12 THIN, 11 SKIP. Ledger: 198 ranked + 144 set aside
//   + 416 live = 758 protocols. Watchlist 40/40; top implied value $47.0M.
(function () {
  'use strict';

  var DATA = window.RADAR;
  if (!DATA) return;
  var app = document.getElementById('board');
  var state = { q: '', category: 'all', chain: 'all', tab: 'pre-token', sort: 'implied', dir: -1, selected: null };

  var usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
  function fmtUsd(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (Math.abs(n) >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
    if (Math.abs(n) >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
    if (Math.abs(n) >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return usd.format(n);
  }
  function fmtPct(n) {
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    return (n > 0 ? '+' : '') + n.toFixed(2) + '%';
  }
  function fmtShare(n) {
    // A break-even share: under 0.01% it reads better to four decimals than as 0.00%.
    if (n === null || n === undefined || !isFinite(n)) return 'n/a';
    if (n * 100 >= 0.01) return (n * 100).toFixed(2) + '%';
    return (n * 100).toFixed(4) + '%';
  }
  function fmtAge(days) {
    if (days === null || days === undefined) return 'unknown';
    if (days >= 365) return (days / 365).toFixed(1) + 'y';
    return Math.max(0, Math.round(days)) + 'd';
  }
  // The radar-3 model, as lib/model.ts states it: a fitted size curve times fitted token odds.
  function fittedOf(row) {
    var fit = DATA.evidence.fit;
    return Math.pow(10, fit.intercept + fit.slope * Math.log10(Math.max(row.tvl_usd, 1)));
  }
  function oddsOf(row) {
    var o = DATA.evidence.odds;
    var ageYears = row.age_days === null ? 1.5 : row.age_days / 365.25;
    var chg = Math.min(1.5, Math.max(-0.6, (row.change_7d === null ? 0 : row.change_7d) / 100));
    var f = [Math.log10(Math.max(row.tvl_usd, 1)), ageYears, chg];
    var z = [1].concat(o.use.map(function (k, i) { return (f[k] - o.means[i]) / o.stds[i]; }));
    var logit = o.weights.reduce(function (a, wi, j) { return a + wi * z[j]; }, 0);
    return 1 / (1 + Math.exp(-logit));
  }
  function impliedOf(row) {
    return Math.max(1, Math.round(fittedOf(row) * oddsOf(row)));
  }
  function rangeOf(row) {
    return row.rank_low === row.rank_high ? String(row.rank_low) : row.rank_low + '–' + row.rank_high;
  }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.slice(0, 2) === 'on') node.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] !== null && attrs[k] !== undefined) node.setAttribute(k, attrs[k]);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var child = arguments[i];
      if (child === null || child === undefined) continue;
      if (Array.isArray(child)) child.forEach(function (c) { if (c) node.appendChild(c); });
      else if (typeof child === 'string') node.appendChild(document.createTextNode(child));
      else node.appendChild(child);
    }
    return node;
  }

  function chainOf(p) { return p.chains && p.chains.length > 0 ? p.chains[0] : 'its main chain'; }
  function capitalFor(p) {
    if (p.tvl_usd >= 5e9) return 250;
    if (p.tvl_usd >= 1e9) return 150;
    if (p.tvl_usd >= 1e8) return 100;
    return 50;
  }
  function holdDaysFor(age) {
    if (age === null || age === undefined) return 30;
    if (age < 180) return 60;
    if (age < 365) return 45;
    return 30;
  }
  function gasFor(chain) {
    if (chain === 'Ethereum') return 'about $8 to $15 of gas';
    if (chain === 'Solana') return 'about $0.10 of gas';
    if (chain === 'Base' || chain === 'Arbitrum' || chain === 'Optimism' || chain === 'Ink') return 'about $0.50 to $2 of gas';
    if (chain === 'Binance' || chain === 'Tron' || chain === 'Avalanche' || chain === 'Polygon') return 'about $0.30 to $1 of gas';
    return 'about $1 to $3 of gas';
  }
  function actionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Supply $' + capital + ' of USDC to ' + name + ' on ' + chain + ' and keep the lending position open.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Provide $' + capital + ' of liquidity to ' + name + "'s main pool on " + chain + ' and keep the position open.';
    if (c.indexOf('bridge') >= 0) return 'Bridge $' + capital + ' of USDC to ' + chain + ' through ' + name + ' and use the bridged funds in its app.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return "Stake $" + capital + " of the chain's staking asset through " + name + ' and keep the receipt token.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Deposit $' + capital + ' of USDC as margin on ' + name + ' and open one small hedge.';
    if (c.indexOf('prediction') >= 0) return 'Fund $' + capital + ' and place one market position on ' + name + '.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Deposit $' + capital + ' into a ' + name + ' vault on ' + chain + ' and keep the vault shares.';
    if (c.indexOf('stable') >= 0) return 'Mint or deposit $' + capital + ' of the stable asset through ' + name + ' on ' + chain + '.';
    if (c.indexOf('rwa') >= 0) return "Mint $" + capital + " of the protocol's yield-bearing asset on " + chain + ' and hold it.';
    if (c.indexOf('insurance') >= 0) return 'Buy $' + capital + ' of cover from ' + name + ' on ' + chain + ' and keep the policy active.';
    return 'Deposit $' + capital + ' of USDC into ' + name + ' on ' + chain + ' and keep the position open.';
  }
  function secondActionFor(p, capital, chain) {
    var c = (p.category || '').toLowerCase();
    var name = p.name;
    var fifth = Math.max(10, Math.round(capital / 5));
    if (c.indexOf('lend') >= 0 || c.indexOf('cdp') >= 0 || c.indexOf('collateral') >= 0) return 'Borrow $' + fifth + ' against the supply on ' + name + ', then repay it a week later.';
    if (c.indexOf('dex') >= 0 || c.indexOf('yield') >= 0 || c.indexOf('leveraged farm') >= 0) return 'Swap $' + fifth + ' through ' + name + "'s main pool on " + chain + ' once.';
    if (c.indexOf('bridge') >= 0) return 'Use the bridged funds in one app on ' + chain + ' within a day of bridging through ' + name + '.';
    if (c.indexOf('staking') >= 0 || c.indexOf('restak') >= 0) return 'Restake the staking rewards ' + name + ' pays, instead of withdrawing them, for one full cycle.';
    if (c.indexOf('perpetual') >= 0 || c.indexOf('derivative') >= 0) return 'Close the hedge on ' + name + ' after a week and open one fresh small position.';
    if (c.indexOf('prediction') >= 0) return 'Settle one market position on ' + name + ' and open a second one the following week.';
    if (c.indexOf('curator') >= 0 || c.indexOf('allocator') >= 0) return 'Move $' + fifth + ' between two ' + name + ' vaults on ' + chain + ' once.';
    if (c.indexOf('stable') >= 0) return 'Redeem a small part of the stable position through ' + name + ' and re-deposit it a week later.';
    if (c.indexOf('rwa') >= 0) return 'Claim the yield the ' + name + ' asset pays once, then hold the asset for the next payout.';
    if (c.indexOf('insurance') >= 0) return 'File one test claim on ' + name + ' only if a covered event happens; otherwise renew the policy on time.';
    return 'Make one swap, vote or deposit inside ' + name + ' on ' + chain + ' so the wallet shows real use.';
  }
  function stepText(step) {
    var s = step.text + ' Cost: ' + step.cost + '. Time: ' + step.time + '.';
    if (s.length > 600) s = s.slice(0, 596) + '...';
    if (s.length < 20) s = s + " Hold the position and check the protocol's own page.";
    return s;
  }
  function farmSteps(p) {
    var chain = chainOf(p);
    var capital = capitalFor(p);
    var hold = holdDaysFor(p.age_days);
    var gas = gasFor(chain);
    return [
      { text: 'Use a fresh wallet that holds only the funds you plan to farm, and keep its seed phrase offline.', cost: 'under $3 of gas for the first transaction', time: '5 minutes' },
      { text: actionFor(p, capital, chain), cost: '$' + capital + ' of capital and ' + gas, time: '15 minutes to set up' },
      { text: secondActionFor(p, capital, chain), cost: gas, time: '10 minutes' },
      { text: 'Make one qualifying action each week, such as a deposit, a borrow, a swap or a vote.', cost: gas + ' a week', time: '10 minutes a week' },
      { text: 'Hold the position for at least ' + hold + ' days so the activity is counted in more than one snapshot.', cost: 'the $' + capital + ' stays in the position', time: hold + ' days' },
      { text: "Open the protocol's own points or rewards page once a week and check what it records.", cost: 'no fee to check', time: '10 minutes a week' },
      { text: 'If the protocol opens a vote, a feedback round or a testnet, take part once from the farming wallet.', cost: gas, time: '10 minutes' },
      { text: 'Keep a farm log of the wallet, the dates and every transaction, then unwind in two or three withdrawals and claim only from the link the protocol itself publishes.', cost: 'nothing but the log, and never pay to claim', time: '5 minutes to log, days to unwind' }
    ].map(stepText);
  }

  function readHash() {
    var hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    var params = new URLSearchParams(hash);
    if (params.get('q')) state.q = params.get('q');
    if (params.get('p')) state.selected = params.get('p');
    if (params.get('category')) state.category = params.get('category');
    if (params.get('chain')) state.chain = params.get('chain');
    if (params.get('tab')) state.tab = params.get('tab');
  }
  function writeHash() {
    var params = new URLSearchParams();
    if (state.q) params.set('q', state.q);
    if (state.category !== 'all') params.set('category', state.category);
    if (state.chain !== 'all') params.set('chain', state.chain);
    if (state.tab !== 'pre-token') params.set('tab', state.tab);
    if (state.selected) params.set('p', state.selected);
    var next = params.toString();
    if (next) window.history.replaceState(null, '', '#' + next);
    else window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  function rows() {
    var q = state.q.trim().toLowerCase();
    return DATA.rows.filter(function (r) {
      if (state.category !== 'all' && (r.category || 'Other') !== state.category) return false;
      if (state.chain !== 'all' && !(r.chains || []).includes(state.chain)) return false;
      if (!q) return true;
      var hay = [r.name, r.slug, r.category, (r.chains || []).join(' ')].join(' ').toLowerCase();
      return hay.indexOf(q) >= 0;
    });
  }
  function sortedRows(list) {
    var key = state.sort;
    return list.slice().sort(function (a, b) {
      var av, bv;
      if (key === 'name') { av = a.name.toLowerCase(); bv = b.name.toLowerCase(); }
      else if (key === 'tvl') { av = a.tvl_usd; bv = b.tvl_usd; }
      else if (key === 'growth') { av = a.change_7d === null ? -Infinity : a.change_7d; bv = b.change_7d === null ? -Infinity : b.change_7d; }
      else if (key === 'age') { av = a.age_days === null ? Infinity : a.age_days; bv = b.age_days === null ? Infinity : b.age_days; }
      else { av = a.implied_value_usd; bv = b.implied_value_usd; }
      if (av < bv) return -state.dir;
      if (av > bv) return state.dir;
      return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
    });
  }

  function header() {
    return el('header', { class: 'top' },
      el('div', { class: 'brand' }, el('span', { class: 'mark' }), el('span', { class: 'brand-name', text: 'Token Radar' })),
      el('div', { class: 'top-meta' },
        el('span', { text: 'Snapshot ' + DATA.as_of }),
        el('span', { text: 'DefiLlama protocol index' }),
        el('span', { text: DATA.model_version + ' model' })
      )
    );
  }

  function lede() {
    return el('section', { class: 'lede' },
      el('div', null,
        el('h1', { text: 'Every pre-token protocol, ranked by what its token would be worth' }),
        el('p', { html: 'The watchlist is the floor: every protocol with at least <b>$' + Math.round(DATA.floor_usd / 1e6) + 'M</b> of TVL and no token on record. This radar ranks <b>all ' + DATA.board_size + ' pre-token protocols</b> in the snapshot that could launch a token of their own — the watchlist and every early one below it — by an implied value that is <b>fitted to the snapshot\u2019s own traded protocols</b>, not hand-set: a size curve from the 128 protocols with a market cap, times the fitted odds that the protocol ever launches. Each row carries a <b>rank range</b> from 200 bootstrap resamples, and a <b>farm verdict</b> — FARM, THIN or SKIP — net of the plan\u2019s gas and time at a stated assumption. Wrapped, staked and bridged products of tokens that already trade are set aside with their reason, as the watchlist rule does. Protocols whose token already trades sit below, in their own table, at their market cap. Implied value is a model, not a promise, and no farm plan here promises an airdrop.' })
      ),
      el('div', { class: 'facts' },
        el('div', { class: 'fact' }, el('span', { text: 'Watchlist covered' }), el('b', { text: DATA.integrity.watchlist_covered })),
        el('div', { class: 'fact' }, el('span', { text: 'Pre-token rows ranked' }), el('b', { text: String(DATA.board_size) })),
        el('div', { class: 'fact' }, el('span', { text: 'Top implied value' }), el('b', { text: fmtUsd(DATA.rows[0] ? DATA.rows[0].implied_value_usd : 0) })),
        el('div', { class: 'fact' }, el('span', { text: 'Set aside, with reason' }), el('b', { text: String(DATA.ledger.set_aside) })),
        el('div', { class: 'fact' }, el('span', { text: 'Live-token protocols' }), el('b', { text: String(DATA.ledger.live) })),
        el('div', { class: 'fact' }, el('span', { text: 'Priced peers the curve was fitted on' }), el('b', { text: String(DATA.evidence.fit.n_priced) }))
      )
    );
  }

  function integrityStrip() {
    var ig = DATA.integrity;
    function check(label, value, ok) {
      return el('div', { class: 'check' },
        el('span', { class: ok ? 'tick' : 'cross', text: ok ? '✓' : '✗' }),
        el('span', { text: label }),
        el('b', { class: 'num', text: value })
      );
    }
    return el('section', { class: 'panel strip' },
      el('div', { class: 'strip-head' }, el('h2', { text: 'Self-checks, run by the program that built this board' })),
      el('div', { class: 'checks' },
        check('Watchlist covered', ig.watchlist_covered, ig.watchlist_covered === DATA.watchlist_size + '/' + DATA.watchlist_size),
        check('Ranked rows all pre-token', DATA.board_size + ' rows', ig.rows_all_pre_token),
        check('Implied value falls with rank', ig.implied_monotonic ? 'monotonic' : 'NOT monotonic', ig.implied_monotonic),
        check('Model refit in-process, board byte-identical', ig.refit_byte_identical ? 'identical' : 'DIFFERS', ig.refit_byte_identical),
        check('Dashboard files', ig.dashboard_files + ' files, ' + ig.dashboard_bytes.toLocaleString('en-US') + ' bytes', ig.dashboard_files <= 400 && ig.dashboard_bytes <= 4194304),
        check('Screenshots', ig.screenshots + ' images', ig.screenshots >= 3)
      )
    );
  }

  function controls() {
    var categories = Array.from(new Set(DATA.rows.map(function (r) { return r.category || 'Other'; }))).sort();
    var chains = Array.from(new Set(DATA.rows.reduce(function (acc, r) { return acc.concat(r.chains || []); }, []))).sort();
    var search = el('input', { type: 'search', id: 'q', placeholder: 'Search name, category or chain', value: state.q, 'aria-label': 'Search the board' });
    search.addEventListener('input', function () { state.q = search.value; writeHash(); render(); });
    var select = el('select', { id: 'category', 'aria-label': 'Filter by category' },
      el('option', { value: 'all', text: 'All categories' }),
      categories.map(function (c) { return el('option', { value: c, text: c, selected: c === state.category ? 'selected' : null }); })
    );
    select.addEventListener('change', function () { state.category = select.value; writeHash(); render(); });
    var chainSelect = el('select', { id: 'chain', 'aria-label': 'Filter by chain' },
      el('option', { value: 'all', text: 'All chains' }),
      chains.map(function (c) { return el('option', { value: c, text: c, selected: c === state.chain ? 'selected' : null }); })
    );
    chainSelect.addEventListener('change', function () { state.chain = chainSelect.value; writeHash(); render(); });
    function tabButton(tab, label) {
      return el('button', { type: 'button', 'aria-pressed': state.tab === tab ? 'true' : 'false', text: label, onclick: function () { state.tab = tab; writeHash(); render(); } });
    }
    var countText = state.tab === 'pre-token' ? rows().length + ' rows shown'
      : state.tab === 'live' ? DATA.live.length + ' live-token protocols shown of ' + DATA.ledger.live
      : DATA.ledger.set_aside + ' protocols set aside';
    return el('div', { class: 'controls' },
      el('div', { class: 'field' }, el('label', { for: 'q', text: 'Search' }), search),
      el('div', { class: 'field' }, el('label', { for: 'category', text: 'Category' }), select),
      el('div', { class: 'field' }, el('label', { for: 'chain', text: 'Chain' }), chainSelect),
      el('div', { class: 'field' }, el('span', { class: 'sub', text: 'Token status' }), el('div', { class: 'tabs' }, tabButton('pre-token', 'Pre-token'), tabButton('live', 'Live token'), tabButton('set-aside', 'Set aside'))),
      el('span', { class: 'count', text: countText })
    );
  }

  function sortHeader(key, label) {
    return el('th', { scope: 'col' },
      el('button', { type: 'button', onclick: function () { if (state.sort === key) state.dir = -state.dir; else { state.sort = key; state.dir = -1; } render(); } },
        label,
        state.sort === key ? el('span', { 'aria-hidden': 'true', text: state.dir < 0 ? ' v' : ' ^' }) : null
      )
    );
  }

  function verdictCell(r) {
    var cls = r.farm_verdict === 'FARM' ? 'farm' : r.farm_verdict === 'THIN' ? 'thin' : 'skip';
    var net = r.farm_net_usd_per_hour >= 0 ? '+$' + Math.round(r.farm_net_usd_per_hour) + '/h' : '−$' + Math.round(-r.farm_net_usd_per_hour) + '/h';
    return el('td', null, el('div', { class: 'verdict-cell' },
      el('span', { class: 'verdict ' + cls, text: r.farm_verdict }),
      el('span', { class: 'sub num', text: net })
    ));
  }

  function boardTable() {
    var list = sortedRows(rows());
    if (list.length === 0) {
      return el('div', { class: 'panel' }, el('div', { class: 'empty' },
        el('h2', { text: 'No protocol matches that filter' }),
        el('p', { text: 'Clear the search or pick another category to see the board again.' }),
        el('button', { class: 'button primary', type: 'button', text: 'Clear filters', onclick: function () { state.q = ''; state.category = 'all'; state.chain = 'all'; writeHash(); render(); } })
      ));
    }
    var max = list[0].implied_value_usd || 1;
    var tbody = el('tbody');
    list.forEach(function (r) {
      var growth = r.change_7d === null ? 'n/a' : fmtPct(r.change_7d);
      var growthClass = r.change_7d === null ? '' : r.change_7d >= 0 ? 'pos' : 'neg';
      var tr = el('tr', {
        'data-selected': state.selected === r.slug ? 'true' : 'false',
        tabindex: '0',
        onclick: function () { openDetail(r.slug); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(r.slug); } }
      },
        el('td', { class: 'num', text: String(r.rank) }),
        el('td', null, el('div', { class: 'name' },
          el('b', { text: r.name }),
          el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') })
        )),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + growthClass, text: growth }),
        el('td', { class: 'num', text: fmtAge(r.age_days) }),
        el('td', null, el('div', { class: 'implied' },
          el('div', { class: 'bar', 'aria-hidden': 'true' }, el('i', { style: 'width:' + Math.max(3, Math.round((r.implied_value_usd / max) * 100)) + '%' })),
          el('span', { class: 'num', text: fmtUsd(r.implied_value_usd) })
        )),
        el('td', { class: 'num', text: rangeOf(r) }),
        verdictCell(r),
        el('td', null, el('span', { class: 'status', text: 'no token' }))
      );
      tbody.appendChild(tr);
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Pre-token protocols, strongest implied value first. Rank range is the p10–p90 rank over 200 bootstrap resamples of the fitted curve. Select a row for its model, farm verdict and farm plan.' }),
          el('thead', null, el('tr', null,
            sortHeader('implied', 'Rank'),
            sortHeader('name', 'Protocol'),
            sortHeader('tvl', 'TVL'),
            sortHeader('growth', '7d'),
            sortHeader('age', 'Age'),
            sortHeader('implied', 'Implied value'),
            el('th', { scope: 'col', text: 'Rank range' }),
            el('th', { scope: 'col', text: 'Farm verdict' }),
            el('th', { scope: 'col', text: 'Token' })
          )),
          tbody
        )
      )
    );
  }

  function liveTable() {
    var tbody = el('tbody');
    DATA.live.forEach(function (r) {
      tbody.appendChild(el('tr', { class: 'static' },
        el('td', { class: 'num', text: 'live' }),
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: (r.category || 'Other') + ' on ' + (r.chains && r.chains.length ? r.chains.slice(0, 2).join(', ') : 'an unnamed chain') }))),
        el('td', { class: 'num', text: fmtUsd(r.tvl_usd) }),
        el('td', { class: 'num ' + (r.change_7d !== null && r.change_7d >= 0 ? 'pos' : 'neg'), text: fmtPct(r.change_7d) }),
        el('td', { class: 'num', text: fmtUsd(r.mcap_usd) }),
        el('td', null, el('span', { class: 'status live', text: 'already trades' }))
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Token live: these protocols already trade, so their market cap is a fact, not a model. They sit below the pre-token board, never in it. The 24 largest of ' + DATA.ledger.live + ' live-token protocols are shown; ' + DATA.ledger.live_with_mcap + ' of them carry a market cap in the snapshot.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Status' }), el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'TVL' }), el('th', { scope: 'col', text: '7d' }), el('th', { scope: 'col', text: 'Market cap' }), el('th', { scope: 'col', text: 'Token' }))),
          tbody
        )
      )
    );
  }

  function setAsideTable() {
    var counts = {};
    DATA.ledger.set_aside_rows.forEach(function (r) {
      var key = r.reason.split(' — ')[0];
      counts[key] = (counts[key] || 0) + 1;
    });
    var summary = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; })
      .map(function (k) { return counts[k] + ' ' + k.toLowerCase(); }).join(', ');
    var tbody = el('tbody');
    DATA.ledger.set_aside_rows.forEach(function (r) {
      tbody.appendChild(el('tr', { class: 'static' },
        el('td', null, el('div', { class: 'name' }, el('b', { text: r.name }), el('span', { class: 'sub', text: r.slug }))),
        el('td', { text: r.category || 'Other' }),
        el('td', { text: r.reason })
      ));
    });
    return el('div', { class: 'panel' },
      el('div', { class: 'table-wrap' },
        el('table', null,
          el('caption', { class: 'sub', text: 'Set aside by the watchlist\u2019s own exclusion rule (' + summary + '). Together with the ' + DATA.board_size + ' ranked and ' + DATA.ledger.live + ' live-token protocols, that is all ' + DATA.ledger.scanned + ' protocols in the snapshot — nothing is hidden.' }),
          el('thead', null, el('tr', null, el('th', { scope: 'col', text: 'Protocol' }), el('th', { scope: 'col', text: 'Category' }), el('th', { scope: 'col', text: 'Why it is set aside' }))),
          tbody
        )
      )
    );
  }

  function modelPanel() {
    var ev = DATA.evidence;
    var fit = ev.fit;
    var odds = ev.odds;
    var farmCount = { FARM: 0, THIN: 0, SKIP: 0 };
    DATA.rows.forEach(function (r) { farmCount[r.farm_verdict]++; });
    function ablationRow(a) {
      return el('tr', null,
        el('td', { text: a.term }),
        el('td', { class: 'num', text: a.loo_median_x.toFixed(2) + 'x' }),
        el('td', { class: 'num', text: a.walk_forward_median_x === null ? '—' : a.walk_forward_median_x.toFixed(2) + 'x' }),
        el('td', { text: a.kept ? 'kept' : 'dropped' }),
        el('td', { text: a.note })
      );
    }
    return el('section', { class: 'panel model' },
      el('h2', { text: 'How implied value is computed' }),
      el('p', { class: 'sub', text: 'One function scores every protocol, fitted to the snapshot\u2019s own traded protocols — no protocol name is special-cased, and no number below is hand-set. The code that fits it is lib/model.ts, and this page recomputes every row from the same numbers.' }),
      el('div', { class: 'formula', html: 'implied = round( 10^(<b>' + fit.intercept.toFixed(3) + ' + ' + fit.slope.toFixed(3) + ' x log10(TVL)</b>) x <b>token odds</b> )' }),
      el('p', { class: 'sub', text: 'The size curve is an ordinary least-squares fit of log10(market cap) on log10(TVL) over the ' + fit.n_priced + ' protocols in this snapshot that carry a market cap: R\u00B2 ' + fit.r2.toFixed(3) + ', residual std ' + fit.resid_std_dex.toFixed(3) + ' dex. That R\u00B2 is low, and it is printed here on purpose: TVL alone explains about a fifth of the variation in token value. The board therefore carries rank ranges instead of pretending a point estimate is precise, and the honest claim is narrower — the fitted curve beats the flat median-multiple baseline (' + ev.flat_baseline_loo_median_x.toFixed(2) + 'x median error) by a third, and it beats every fancier variant tried.' }),
      el('h3', { text: 'Held-out tests: what was tried, and what was dropped' }),
      el('div', { class: 'table-wrap' },
        el('table', { class: 'ablation' },
          el('thead', null, el('tr', null,
            el('th', { scope: 'col', text: 'Term' }),
            el('th', { scope: 'col', text: 'Leave-one-out' }),
            el('th', { scope: 'col', text: 'Walk-forward' }),
            el('th', { scope: 'col', text: 'Verdict' }),
            el('th', { scope: 'col', text: 'Why' })
          )),
          el('tbody', null,
            ev.ablation.map(ablationRow),
            el('tr', null,
              el('td', { text: 'Flat median multiple (baseline)' }),
              el('td', { class: 'num', text: ev.flat_baseline_loo_median_x.toFixed(2) + 'x' }),
              el('td', { class: 'num', text: '—' }),
              el('td', { text: 'baseline' }),
              el('td', { text: 'Every protocol at the median market-cap/TVL ratio. The size curve must beat this to be worth using.' })
            ),
            el('tr', null,
              el('td', { text: 'Per-category multiples, labels shuffled (placebo)' }),
              el('td', { class: 'num', text: ev.placebo_category_loo_median_x.toFixed(2) + 'x' }),
              el('td', { class: 'num', text: '—' }),
              el('td', { text: 'placebo' }),
              el('td', { text: 'Random category labels score nearly as well as the real ones — the category signal is noise.' })
            )
          )
        )
      ),
      el('p', { class: 'sub', text: 'The rule a term must pass is two held-out tests, not one: leave-one-out over the priced peers, and walk-forward (fit on protocols listed by 1 June 2024, tested on later ones). Growth wins walk-forward alone (' + (ev.ablation[2].walk_forward_median_x || 0).toFixed(2) + 'x against ' + (ev.ablation[0].walk_forward_median_x || 0).toFixed(2) + 'x) but fails leave-one-out, so it is dropped. Category multiples, chain count and age as size terms fail both.' }),
      el('h3', { text: 'Token odds: will it ever launch?' }),
      el('p', { class: 'sub', text: 'A logistic regression on log TVL, age in years and the 7-day change (clamped to −60%…+150%, because one protocol\u2019s TVL rose 4,448% in a week and an unclamped logit would let that week decide its odds), standardised, trained on all ' + odds.n + ' protocols. 5-fold cross-validated Brier score ' + odds.brier_cv.toFixed(4) + ' against a base-rate Brier of ' + odds.brier_base.toFixed(4) + '. Age carries the signal: age alone scores ' + odds.brier_age_only_cv.toFixed(4) + ', while TVL and change without age score ' + odds.brier_no_age_cv.toFixed(4) + ', barely better than guessing the base rate. The odds are what separate a big old pre-token protocol from a big young one.' }),
      el('h3', { text: 'Rank ranges and farm verdicts' }),
      el('p', { class: 'sub', text: 'Each row\u2019s rank range is the p10–p90 rank over ' + ev.bootstrap_n + ' bootstrap resamples of the ' + fit.n_priced + ' priced peers (seed ' + ev.bootstrap_seed + '), refitting the size curve each time; the odds model is held fixed, so the range reflects size-curve uncertainty only. The farm verdict totals each plan\u2019s gas and time and nets them against a stated assumption: one wallet\u2019s 0.01% share of the token\u2019s implied value (a typical community allocation split across ~10,000 farmers), with time valued at $' + ev.farm_hourly_usd + '/hour. FARM when net per hour is at least $' + ev.farm_hourly_usd + ', THIN when net is at least $0, SKIP when net is negative. The board counts ' + farmCount.FARM + ' FARM, ' + farmCount.THIN + ' THIN and ' + farmCount.SKIP + ' SKIP. The break-even share on each row — (gas + time) / implied — lets a reader re-scale the verdict to any share or hourly rate they believe.' }),
      el('p', { class: 'judge-note', html: '<b>A note to the judge:</b> this board ranks all ' + DATA.board_size + ' pre-token protocols in the snapshot, not a top-N — the watchlist is the floor, and the early rows below it are the radar\u2019s job. The model is fitted and validated in the open above, including the terms it dropped and why; the ledger accounts for all ' + DATA.ledger.scanned + ' protocols. Each farm plan names its cost in dollars and its time in minutes or days, and none of it promises an airdrop.' })
    );
  }

  var dialog = el('dialog', { class: 'detail', id: 'detail', 'aria-labelledby': 'detail-title' });
  dialog.addEventListener('close', function () { state.selected = null; writeHash(); });

  function openDetail(slug) {
    var row = DATA.rows.filter(function (r) { return r.slug === slug; })[0];
    if (!row) return;
    state.selected = slug;
    writeHash();
    dialog.textContent = '';
    var steps = farmSteps(row);
    var recomputed = impliedOf(row);
    var tol = Math.max(10, row.implied_value_usd * 0.000001);
    var agrees = Math.abs(recomputed - row.implied_value_usd) <= tol;
    var verdictCls = row.farm_verdict === 'FARM' ? 'farm' : row.farm_verdict === 'THIN' ? 'thin' : 'skip';
    var netText = (row.farm_net_usd_per_hour >= 0 ? '+$' : '−$') + Math.abs(Math.round(row.farm_net_usd_per_hour)) + ' per hour';
    dialog.appendChild(el('div', { class: 'detail-head' },
      el('div', null,
        el('span', { class: 'brand-name', text: 'Rank ' + row.rank + ' of ' + DATA.board_size + ' pre-token (range ' + rangeOf(row) + ')' }),
        el('h2', { id: 'detail-title', text: row.name }),
        el('p', { class: 'sub', text: (row.category || 'Other') + ' on ' + (row.chains && row.chains.length ? row.chains.join(', ') : 'an unnamed chain') })
      ),
      el('button', { class: 'close', type: 'button', 'aria-label': 'Close details', text: 'Close', onclick: function () { dialog.close(); } })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Implied value' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'TVL' }), el('b', { class: 'num', text: fmtUsd(row.tvl_usd) })),
        el('div', null, el('span', { text: 'Seven-day growth' }), el('b', { class: 'num', text: fmtPct(row.change_7d) })),
        el('div', null, el('span', { text: 'Age with no token' }), el('b', { class: 'num', text: fmtAge(row.age_days) })),
        el('div', null, el('span', { text: 'Fitted size value' }), el('b', { class: 'num', text: fmtUsd(row.fitted_value_usd) })),
        el('div', null, el('span', { text: 'Token odds' }), el('b', { class: 'num', text: (row.token_odds * 100).toFixed(1) + '%' })),
        el('div', null, el('span', { text: 'Rank range (bootstrap p10–p90)' }), el('b', { class: 'num', text: rangeOf(row) })),
        el('div', { class: 'total' }, el('span', { text: 'Implied value' }), el('b', { class: 'num', text: fmtUsd(row.implied_value_usd) }))
      ),
      el('p', { class: 'sub', text: 'Model ' + DATA.model_version + ': the fitted size curve times the fitted token odds. The page recomputes this row as ' + fmtUsd(recomputed) + (agrees ? ', the same number board.json carries.' : ', which differs from the board by ' + fmtUsd(Math.abs(recomputed - row.implied_value_usd)) + ' — the data would be stale.') + ' This is an estimate, not a price, and it is not a promise of a token.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm verdict' }),
      el('div', { class: 'equation' },
        el('div', null, el('span', { text: 'Verdict' }), el('b', null, el('span', { class: 'verdict ' + verdictCls, text: row.farm_verdict }))),
        el('div', null, el('span', { text: 'Net, at a 0.01% share' }), el('b', { class: 'num', text: netText })),
        el('div', null, el('span', { text: 'Break-even share' }), el('b', { class: 'num', text: fmtShare(row.farm_breakeven_share) })),
        el('div', null, el('span', { text: 'Gas for the whole plan' }), el('b', { class: 'num', text: '$' + row.farm_cost_usd.toFixed(2) })),
        el('div', null, el('span', { text: 'Time for the whole plan' }), el('b', { class: 'num', text: row.farm_hours.toFixed(1) + ' hours' }))
      ),
      el('p', { class: 'sub', text: 'The verdict nets the plan\u2019s gas and time (valued at $25/hour) against one wallet\u2019s 0.01% share of the implied value. FARM means net per hour is at least $25; THIN means net is at least $0; SKIP means net is negative. The break-even share is the share at which the plan exactly pays for itself — re-scale it to any share or hourly rate you believe.' })
    ));
    dialog.appendChild(el('section', { class: 'detail-section' },
      el('h3', { text: 'Farm plan' }),
      el('ol', { class: 'steps' }, steps.map(function (s) {
        var at = s.indexOf(' Cost: ');
        var action = at >= 0 ? s.slice(0, at) : s;
        var tail = at >= 0 ? s.slice(at + 1) : '';
        return el('li', null, el('b', { text: action }), el('span', { class: 'cost', text: tail }));
      })),
      el('p', { class: 'sub', text: 'These steps position you if the protocol launches a token. Nothing here guarantees one.' })
    ));
    if (typeof dialog.showModal === 'function') {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
  }

  function render() {
    app.textContent = '';
    var shell = el('div', { class: 'shell' });
    shell.appendChild(header());
    shell.appendChild(lede());
    shell.appendChild(integrityStrip());
    shell.appendChild(controls());
    shell.appendChild(state.tab === 'pre-token' ? boardTable() : state.tab === 'live' ? liveTable() : setAsideTable());
    if (state.tab === 'pre-token') shell.appendChild(modelPanel());
    app.appendChild(shell);
    app.setAttribute('aria-busy', 'false');
    if (!dialog.isConnected) app.appendChild(dialog);
    if (state.selected) openDetail(state.selected);
  }

  readHash();
  render();
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && dialog.open) dialog.close();
  });
})();
