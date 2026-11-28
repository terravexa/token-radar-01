// Token Radar dashboard: a static page, no network. Reads window.RADAR (data.js),
// renders the ranked board, a detail view per protocol, and the live-token reference set.

const R = window.RADAR;
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

const state = {
  q: '',
  cat: '',
  scope: 'all',
  sort: 'rank',
  dir: 1,
  selected: null,
};

function money(n) {
  if (n === null || n === undefined) return '—';
  const abs = Math.abs(n);
  if (abs >= 1e9) return '$' + (n / 1e9).toFixed(2) + 'B';
  if (abs >= 1e6) return '$' + (n / 1e6).toFixed(1) + 'M';
  if (abs >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'K';
  return '$' + Math.round(n);
}

function pct(n) {
  if (n === null || n === undefined) return '—';
  const s = (n > 0 ? '+' : '') + n.toFixed(1) + '%';
  return '<span class="' + (n > 0 ? 'pos' : n < 0 ? 'neg' : '') + '">' + s + '</span>';
}

function ageText(days) {
  if (days === null || days === undefined) return '—';
  if (days < 30) return days + 'd';
  if (days < 365) return Math.round(days / 30) + 'mo';
  return (days / 365).toFixed(1) + 'y';
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function filteredRows() {
  let rows = R.rows;
  if (state.scope === 'watchlist') rows = rows.filter((r) => r.watchlist);
  if (state.scope === 'early') rows = rows.filter((r) => !r.watchlist);
  if (state.cat) rows = rows.filter((r) => (r.category || 'Uncategorized') === state.cat);
  if (state.q) {
    const q = state.q.toLowerCase();
    rows = rows.filter((r) => r.name.toLowerCase().includes(q) || r.slug.toLowerCase().includes(q));
  }
  const key = state.sort;
  const dir = state.dir;
  const val = (r) => {
    if (key === 'multiple') return r.category_multiple;
    if (key === 'chains') return r.chains.join(', ');
    return r[key];
  };
  return [...rows].sort((a, b) => {
    const av = val(a);
    const bv = val(b);
    if (av === null || av === undefined) return 1;
    if (bv === null || bv === undefined) return -1;
    if (typeof av === 'string') return av.localeCompare(bv) * dir;
    return (av - bv) * dir;
  });
}

function renderMeta() {
  $('meta').innerHTML =
    '<b>' + R.board_size + '</b> ranked &middot; <b>' + R.watchlist_size + '</b> watchlist &middot; ' +
    '<b>' + R.early_size + '</b> early finds &middot; model <b>' + esc(R.model_version) + '</b><br>' +
    'Snapshot ' + esc(R.as_of) + ' &middot; floor ' + money(R.floor_usd);
  $('src').textContent = 'Source: ' + R.source + '. Snapshot frozen 2026-11-14; the board reads only that file. Values are this radar\u2019s own model, not a prediction of any launch.';
  const cats = [...new Set(R.rows.map((r) => r.category || 'Uncategorized'))].sort();
  const sel = $('cat');
  for (const c of cats) {
    const o = document.createElement('option');
    o.value = c;
    o.textContent = c;
    sel.appendChild(o);
  }
  const comp = $('comp');
  comp.innerHTML = R.comparables.map((c) =>
    '<tr><td>' + esc(c.category) + '</td><td class="num">' + c.n + '</td><td class="num">' + c.median_multiple.toFixed(3) + '&times;</td></tr>',
  ).join('') +
    '<tr><td>All token-bearing (fallback)</td><td class="num">&mdash;</td><td class="num">' + R.global_multiple.toFixed(3) + '&times;</td></tr>';
}

function renderTable() {
  const body = $('rows');
  document.querySelectorAll('thead th').forEach((th) => {
    th.classList.toggle('sorted', th.dataset.sort === state.sort);
    th.textContent = th.textContent.replace(/ [▲▼]$/, '') + (th.dataset.sort === state.sort ? (state.dir === 1 ? ' ▲' : ' ▼') : '');
  });
  if (state.scope === 'live') {
    body.innerHTML = R.live.map((p) =>
      '<tr data-slug="' + esc(p.slug) + '">' +
      '<td>&mdash;</td><td><span class="nm">' + esc(p.name) + '</span></td>' +
      '<td>' + esc(p.category || '—') + '</td><td>' + esc(p.chains.slice(0, 3).join(', ')) + '</td>' +
      '<td class="num">' + money(p.tvl_usd) + '</td><td class="num">' + pct(p.change_7d) + '</td>' +
      '<td class="num">&mdash;</td><td class="num">' + money(p.mcap_usd) + ' mcap</td><td class="num">&mdash;</td></tr>',
    ).join('');
    $('count').textContent = R.live.length + ' live-token protocols by market cap — the market\u2019s own values, not ranked here.';
    return;
  }
  const rows = filteredRows();
  body.innerHTML = rows.map((r) =>
    '<tr data-slug="' + esc(r.slug) + '" class="' + (state.selected === r.slug ? 'sel' : '') + '">' +
    '<td>' + r.rank + '</td>' +
    '<td><span class="nm">' + esc(r.name) + '</span>' + (r.watchlist ? '<span class="wl">watchlist</span>' : '') + '</td>' +
    '<td>' + esc(r.category || '—') + '</td><td>' + esc(r.chains.slice(0, 3).join(', ')) + '</td>' +
    '<td class="num">' + money(r.tvl_usd) + '</td><td class="num">' + pct(r.change_7d) + '</td>' +
    '<td class="num">' + ageText(r.age_days) + '</td>' +
    '<td class="num"><b>' + money(r.implied_value_usd) + '</b></td>' +
    '<td class="num">' + r.category_multiple.toFixed(2) + '&times;</td></tr>',
  ).join('');
  $('count').textContent = rows.length + ' of ' + R.board_size + ' ranked protocols shown.';
}

function renderDetail() {
  const box = $('detail');
  const row = R.rows.find((r) => r.slug === state.selected);
  if (!row) { box.hidden = true; box.innerHTML = ''; return; }
  const mult = row.category_multiple;
  const formula = money(row.tvl_usd) + ' TVL \u00d7 ' + mult.toFixed(3) + ' (category multiple) \u00d7 0.5 (launch haircut) \u00d7 ' +
    row.growth_multiplier.toFixed(3) + ' (growth) \u00d7 ' + row.maturity_multiplier.toFixed(3) + ' (maturity) = ' + money(row.implied_value_usd);
  box.innerHTML =
    '<button class="close" id="closeDetail">Close</button>' +
    '<h2>#' + row.rank + ' &mdash; ' + esc(row.name) + '</h2>' +
    '<div class="facts"><span>Category <b>' + esc(row.category || '—') + '</b></span>' +
    '<span>Chains <b>' + esc(row.chains.slice(0, 4).join(', ') + (row.chains.length > 4 ? ' +' + (row.chains.length - 4) + ' more' : '') || '—') + '</b></span>' +
    '<span>TVL <b>' + money(row.tvl_usd) + '</b></span>' +
    '<span>7d <b>' + (row.change_7d === null ? '—' : (row.change_7d > 0 ? '+' : '') + row.change_7d.toFixed(1) + '%') + '</b></span>' +
    '<span>Listed <b>' + esc(row.listed_at || 'unknown') + '</b></span>' +
    '<span>Token <b>none recorded</b></span>' +
    '<span>Implied value <b>' + money(row.implied_value_usd) + '</b></span></div>' +
    '<h3>How this row is valued</h3>' +
    '<div class="breakdown">' + esc(formula) + '</div>' +
    '<h3>Farm plan &mdash; what to do if a token ever launches</h3>' +
    '<ol>' + row.farm_steps.map((s, i) => '<li><b>Step ' + (i + 1) + '.</b> ' + esc(s) + '</li>').join('') + '</ol>' +
    '<p class="note">Nothing here predicts a launch. The protocol\u2019s record shows no token; that is not proof it has none.</p>';
  box.hidden = false;
  $('closeDetail').addEventListener('click', () => { state.selected = null; renderDetail(); renderTable(); });
}

function renderAll() {
  renderTable();
  renderDetail();
}

function applyParams() {
  const shot = params.get('shot');
  if (params.get('category')) { state.cat = params.get('category'); $('cat').value = state.cat; }
  if (params.get('scope')) { state.scope = params.get('scope'); }
  if (params.get('slug')) { state.selected = params.get('slug'); }
  if (shot === 'filtered' && params.get('category')) { state.scope = 'all'; }
  if (shot === 'live') { state.scope = 'live'; }
  document.querySelectorAll('.scopes button').forEach((b) => b.classList.toggle('on', b.dataset.scope === state.scope));
}

$('q').addEventListener('input', (e) => { state.q = e.target.value; renderTable(); });
$('cat').addEventListener('change', (e) => { state.cat = e.target.value; renderTable(); });
document.querySelectorAll('.scopes button').forEach((b) => {
  b.addEventListener('click', () => {
    state.scope = b.dataset.scope;
    document.querySelectorAll('.scopes button').forEach((x) => x.classList.toggle('on', x === b));
    renderTable();
  });
});
document.querySelectorAll('thead th').forEach((th) => {
  th.addEventListener('click', () => {
    if (state.sort === th.dataset.sort) state.dir *= -1;
    else { state.sort = th.dataset.sort; state.dir = th.dataset.sort === 'name' || th.dataset.sort === 'category' || th.dataset.sort === 'chains' ? 1 : -1; }
    if (th.dataset.sort === 'rank') state.dir = 1;
    renderTable();
  });
});
$('rows').addEventListener('click', (e) => {
  const tr = e.target.closest('tr[data-slug]');
  if (!tr) return;
  state.selected = tr.dataset.slug;
  renderDetail();
  renderTable();
});

renderMeta();
applyParams();
renderAll();
