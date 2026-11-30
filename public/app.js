import { detectColumns, extractLines, landed, shippingFor } from './cost.js';

// ---------- state ----------
const $ = (s) => document.querySelector(s);
const FIELDS = [['mpn', 'MPN'], ['qty', 'Qty / board'], ['manufacturer', 'Manufacturer'], ['description', 'Description'], ['refdes', 'Reference'], ['package', 'Package']];
const MODES = [['cheapest', 'Cheapest'], ['fastest', 'Fastest'], ['fewest', 'Fewest orders'], ['deadline', 'By deadline']];
const DAY = 864e5;
const today = new Date(new Date().toDateString());
const iso = (d) => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const st = {
  view: 'upload', name: '', rows: [], det: null, lines: [], quotes: {}, picks: {}, mode: 'cheapest', vendors: {}, usdInr: 84.5, fxSource: '',
  boards: 10, needBy: iso(new Date(+today + 14 * DAY)), filters: { stock: false, maxUnit: null, off: new Set() }, deep: {}, detail: 0,
  err: '', saved: null, fetching: false, progress: {}, menu: false, solved: [],
};

// ---------- utils ----------
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const inr = (n, dp) => (n == null || !isFinite(n) ? '—' : '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: dp ?? (Math.abs(n) < 100 ? 2 : 0), minimumFractionDigits: dp ?? 0 }));
const kinr = (n) => (Math.abs(n) >= 1000 ? `₹${(Math.abs(n) / 1000).toFixed(Math.abs(n) >= 1e4 ? 0 : 1)}k` : inr(Math.abs(n)));
const fmtDate = (d) => d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }).replace(/(\d+) (\w+)/, '$2 $1');
const arrive = (days) => (days == null ? null : new Date(+today + days * DAY));
const deadlineDays = () => Math.round((new Date(st.needBy) - today) / DAY);
const tag = (t, k = '') => `<span class="tag ${k}">${esc(t)}</span>`;
const btn = (t, k = '', attrs = '') => `<button class="btn ${k}" ${attrs}>${t}</button>`;
const alertBox = (kind, title, text, action = '') => `<div class="card alert">${tag(kind === 'ok' ? '✓' : '!', kind === 'ok' ? 'good' : 'warn')}<div><b>${esc(title)}</b> <span class="muted">${esc(text)}</span></div>${action ? `<span class="act">${action}</span>` : ''}</div>`;
const api = async (u, o) => { const r = await fetch(u, o); const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` })); if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`); return j; };
const vname = (o) => (o.distributor ? `${o.distributor}` : st.vendors[o.vendor]?.name || o.vendor);
const BADGE = { lcsc: ['LC', '#1A56DB'], digikey: ['DK', '#CC0000'], mouser: ['MO', '#0B4EA2'], element14: ['e14', '#E35205'], evelta: ['EV', '#5B2C83'], robu: ['RB', '#0E8A5F'] };
const badge = (o) => { const [t, c] = o.distributor ? [o.distributor.split(/\s/)[0].slice(0, 2).toUpperCase(), '#55554E'] : BADGE[o.vendor] || ['•', '#888']; return `<span class="vb" style="background:${c}">${esc(t)}</span>`; };
const vsub = (o) => (o.distributor ? 'via Octopart' : '');
const groupOf = (o) => (o.distributor ? `octopart|${o.distributor}` : o.vendor);
const groupName = (g) => (g.startsWith('octopart|') ? g.split('|')[1] : st.vendors[g]?.name || g);
const need = (l) => Math.ceil(l.qty * (+st.boards || 1));

// ---------- data ----------
async function init() {
  try { const v = await api('/api/vendors'); st.usdInr = v.usdInr; st.fxSource = v.fxSource; for (const x of v.vendors) st.vendors[x.id] = x; }
  catch (e) { st.err = 'Could not reach the PartScout server: ' + e.message; }
  const id = new URLSearchParams(location.search).get('bom');
  if (id) return loadSaved(id);
  render();
}

function offersFor(i) {
  const l = st.lines[i]; const res = st.quotes[l.mpn]?.results || []; const f = st.filters;
  return res.flatMap((r) => r.offers.map((o, k) => ({ key: `${r.vendor}:${o.distributor || ''}:${o.sku || k}`, o, cost: landed(o, need(l), st.vendors[o.vendor], st.usdInr) })))
    .filter((r) => r.cost && !f.off.has(r.o.vendor) && (!f.stock || r.cost.inStock !== false) && (!f.maxUnit || r.cost.unitInr <= f.maxUnit));
}
const days = (r) => r.cost.days ?? 999;
const shipOf = (r) => shippingFor(st.vendors[r.o.vendor], r.cost.base, st.usdInr);
const oosPenalty = (r) => (r.cost.inStock === false ? 1e9 : 0);

// Solve every line for the current goal. Returns [{row, reason, kind, cands}]
function solve() {
  const dl = deadlineDays();
  const cands = st.lines.map((l, i) => (st.quotes[l.mpn] ? offersFor(i) : null));
  const pick = {};
  const cheapest = (rows) => [...rows].sort((a, b) => oosPenalty(a) + a.cost.total - oosPenalty(b) - b.cost.total)[0];
  const fastest = (rows) => [...rows].sort((a, b) => days(a) - days(b) || a.cost.total - b.cost.total)[0];
  cands.forEach((rows, i) => { if (rows?.length) pick[i] = cheapest(rows); });
  // Fastest = the earliest date the whole set can arrive; within it, buy cheapest (shipping-aware below).
  const bottleneck = Math.max(0, ...cands.filter((r) => r?.length).map((rows) => days(fastest(rows))));
  if (st.mode === 'fewest') {
    const left = new Set(cands.map((r, i) => (r?.length ? i : -1)).filter((i) => i >= 0)); const chosen = new Set();
    while (left.size) {
      const score = {};
      for (const i of left) for (const r of cands[i]) if (r.cost.inStock !== false) { const g = groupOf(r.o); (score[g] ??= { n: 0, c: 0 }); score[g].n++; score[g].c += r.cost.total; }
      const best = Object.entries(score).sort((a, b) => b[1].n - a[1].n || a[1].c - b[1].c)[0];
      if (!best) break; chosen.add(best[0]);
      for (const i of [...left]) if (cands[i].some((r) => groupOf(r.o) === best[0] && r.cost.inStock !== false)) left.delete(i);
    }
    cands.forEach((rows, i) => { const inSet = rows?.filter((r) => chosen.has(groupOf(r.o))); if (inSet?.length) pick[i] = cheapest(inSet); });
  } else {
    // Shipping-aware passes: a vendor's per-order shipping only counts if no other line already uses it.
    for (let pass = 0; pass < 3; pass++) cands.forEach((rows, i) => {
      if (!rows?.length) return;
      const used = new Set(); Object.entries(pick).forEach(([k, r]) => { if (+k !== i && r) used.add(groupOf((manual(k, cands) || r).o)); });
      let pool = rows;
      const lim = st.mode === 'deadline' ? dl : st.mode === 'fastest' ? bottleneck : null;
      if (lim != null) { const fit = rows.filter((r) => days(r) <= lim && r.cost.inStock !== false); pool = fit.length ? fit : [fastest(rows)]; }
      const sc = (r) => r.cost.total + oosPenalty(r) + (used.has(groupOf(r.o)) ? 0 : shipOf(r));
      pick[i] = [...pool].sort((a, b) => sc(a) - sc(b))[0];
    });
  }
  st.solvedDays = [bottleneck];
  return st.lines.map((l, i) => {
    const rows = cands[i]; if (!rows) return { pending: true };
    if (!rows.length) return { row: null, cands: rows, kind: 'none' };
    const row = manual(i, cands) || pick[i];
    return { row, cands: rows, ...reasonFor(i, row, rows, pick, cands, dl) };
  });
}
function manual(i, cands) { const k = st.picks[i]; return k ? cands[i]?.find((r) => r.key === k) : null; }

function reasonFor(i, row, rows, pick, cands, dl) {
  const n = need(st.lines[i]); const g = groupOf(row.o); const name = vname(row.o);
  const enough = rows.filter((r) => r.cost.inStock !== false);
  const sharedWith = Object.entries(pick).some(([k, r]) => +k !== i && r && groupOf(r.o) === g);
  if (st.picks[i]) return { reason: 'Your pick', kind: '' };
  if (row.cost.inStock === false) return { reason: `Not enough stock (${(row.o.stock ?? 0).toLocaleString()})`, kind: 'warn' };
  if (st.mode === 'deadline' && days(row) > dl) return { reason: row.cost.days == null ? 'Arrival unknown' : `Late: arrives ${fmtDate(arrive(row.cost.days))}`, kind: 'warn' };
  if (enough.length === 1 && rows.length > 1) return { reason: `Only ${name} has ${n.toLocaleString()}`, kind: 'warn' };
  if (st.mode === 'fastest') { const quickest = Math.min(...enough.map(days)); if (days(row) === quickest) return { reason: row.o.origin === 'india' && row.o.vendor !== 'digikey' && row.o.vendor !== 'mouser' ? `Local, ${row.cost.days} days` : `Fastest, ${fmtDate(arrive(row.cost.days))}`, kind: '' }; return { reason: `Cheapest that still makes ${fmtDate(arrive(Math.max(...st.solvedDays || [days(row)])))}`, kind: '' }; }
  if (st.mode === 'deadline') { const fit = enough.filter((r) => days(r) <= dl); if (fit.length === 1) return { reason: `Only stock before ${fmtDate(new Date(st.needBy))}`, kind: '' }; }
  const sorted = [...enough].sort((a, b) => a.cost.total - b.cost.total);
  if (sorted[0] === row) {
    // Only claim savings against alternatives that can actually fill the line (stock, MOQ) and are within 3× of the pick.
    const next = sorted.find((r) => groupOf(r.o) !== g && r.cost.inStock !== false && (r.o.moq || 1) <= Math.max(need(st.lines[i]), row.cost.orderQty) && r.cost.total <= 3 * row.cost.total);
    if (next && next.cost.total - row.cost.total > 1000) return { reason: `Saves ${kinr(next.cost.total - row.cost.total)} vs ${vname(next.o)}`, kind: '' };
    return { reason: sharedWith ? `Cheapest, ships with ${name} order` : 'Cheapest in stock', kind: '' };
  }
  if (sharedWith) return { reason: `Ships with ${name} order`, kind: '' };
  return { reason: st.mode === 'fewest' ? 'Fewest orders' : 'Best landed cost', kind: '' };
}

function alternatives(s) {
  const seen = new Set([groupOf(s.row.o)]); const out = [];
  for (const r of [...s.cands].sort((a, b) => oosPenalty(a) + a.cost.total - oosPenalty(b) - b.cost.total)) {
    const g = groupOf(r.o); if (seen.has(g)) continue; seen.add(g); out.push(r); if (out.length === 2) break;
  }
  return out;
}

function totals() {
  const by = {}; let n = 0, lastDays = 0, unknown = false;
  st.solved.forEach((s, i) => { if (!s.row) return; n++;
    const g = groupOf(s.row.o); const v = (by[g] ??= { lines: [], goods: 0, tax: 0, vendor: s.row.o.vendor });
    v.lines.push({ i, s }); v.goods += s.row.cost.base; v.tax += s.row.cost.tax;
    if (s.row.cost.days == null) unknown = true; else lastDays = Math.max(lastDays, s.row.cost.days); });
  let total = 0, ship = 0;
  for (const v of Object.values(by)) { v.ship = shippingFor(st.vendors[v.vendor], v.goods, st.usdInr); v.total = v.goods + v.tax + v.ship; total += v.total; ship += v.ship; }
  const goods = Object.values(by).reduce((a, v) => a + v.goods, 0); const tax = Object.values(by).reduce((a, v) => a + v.tax, 0);
  return { by, total, ship, goods, tax, covered: n, lastDays, unknown, needsYou: st.solved.filter((s) => !s.pending && (!s.row || s.kind === 'warn')).length };
}

// ---------- views ----------
function render() {
  if (st.lines.length && Object.keys(st.quotes).length) st.solved = solve();
  const v = VIEWS[st.view]();
  $('#view').innerHTML = (st.err && st.view !== 'upload' ? alertBox('bad', 'Something went wrong.', st.err) : '') + v.body;
  $('#hright').innerHTML = v.right || '';
  $('#mcta').innerHTML = v.cta || '';
  $('#ctx').innerHTML = `${st.lines.length ? `<span class="desk-inline">${esc(st.name || 'BOM')} · </span>` : ''}${(+st.boards).toLocaleString()} boards · <span class="desk-inline">need by </span>${fmtDate(new Date(st.needBy))}`;
  v.bind?.();
  bindCommon();
}
function go(view) { st.view = view; st.menu = false; render(); window.scrollTo(0, 0); }

const VIEWS = {
  upload() {
    const err = st.err ? alertBox('bad', st.err.split('|')[0], st.err.split('|')[1] || '') : '';
    return {
      body: `<div class="hero"><h1>Drop a BOM.<br><mark>Get the order.</mark></h1>
        <p>PartScout picks the vendor for every line by landed cost and arrival date, across DigiKey, Mouser, LCSC, element14, Robu.in, Evelta and Octopart’s distributors.</p>${err}
        <div class="card drop" id="drop"><div class="t">Drop .xlsx, .xls or .csv</div><div class="muted" style="margin:6px 0 20px">Any column order. We figure it out.</div>${btn('Choose file', 'ink', 'data-a="choose"')} ${btn('Try a sample BOM', '', 'data-a="sample"')}</div>
        <div class="pills"><label class="pill">Boards <input type="number" min="1" id="boards" value="${st.boards}" style="width:${String(st.boards).length + 1.5}ch"></label><label class="pill datepill">Need by <b>${fmtDate(new Date(st.needBy))}</b><input type="date" id="needby" value="${st.needBy}"></label><span class="pill">Deliver to <b>India</b></span>
        <label class="pill">Goal <select id="goal">${MODES.map(([k, t]) => `<option value="${k}" ${st.mode === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div></div>`,
      cta: btn('Try a sample BOM', 'ink', 'data-a="sample"'),
      bind() {
        const d = $('#drop');
        d.onclick = (e) => { if (!e.target.closest('button')) $('#file').click(); };
        ['dragover', 'dragenter'].forEach((t) => d.addEventListener(t, (e) => { e.preventDefault(); d.classList.add('over'); }));
        ['dragleave', 'drop'].forEach((t) => d.addEventListener(t, () => d.classList.remove('over')));
        d.addEventListener('drop', (e) => { e.preventDefault(); e.dataTransfer.files[0] && readFile(e.dataTransfer.files[0]); });
        $('#boards').oninput = (e) => { st.boards = Math.max(1, +e.target.value || 1); $('#ctx').textContent = ''; };
        $('#needby').onchange = (e) => { st.needBy = e.target.value || st.needBy; render(); };
        $('#goal').onchange = (e) => { st.mode = e.target.value; };
      },
    };
  },
  reading() {
    const steps = st.readSteps || [];
    return { body: `<div style="max-width:640px;margin:80px auto 0"><div class="card" style="padding:24px"><div class="mono">${esc(st.name)}</div><div class="bar"><div style="width:${st.readPct || 10}%"></div></div>
      ${steps.map(([t, done]) => `<div style="padding:6px 0;${done ? '' : 'color:var(--c-muted)'}">${done ? '✓' : '…'} ${esc(t)}</div>`).join('')}</div></div>`, cta: btn('Cancel', '', 'data-a="home"') };
  },
  map() {
    const hdr = st.rows[st.det.headerRow] || []; const map = st.det.map; const missing = map.mpn === undefined;
    const roleOf = (i) => Object.entries(map).find(([, c]) => c === i)?.[0] || '';
    const understood = hdr.filter((h, i) => roleOf(i)).length;
    const low = Object.entries(st.det.conf || {}).find(([f, c]) => c < 80 && map[f] !== undefined);
    const top = missing ? alertBox('bad', 'Which column has the part numbers?', 'Pick it below. We need an MPN to ask vendors.')
      : alertBox('ok', `${understood} of ${hdr.filter((h) => String(h).trim()).length} columns understood.`, low ? `Check “${hdr[map[low[0]]]}”: we guessed it holds ${FIELDS.find((f) => f[0] === low[0])[1]}.` : 'Change any that look wrong.');
    const cards = hdr.map((h, i) => { if (!String(h).trim() && !roleOf(i)) return ''; const r = roleOf(i); const c = r ? st.det.conf?.[r] ?? 99 : 0;
      return `<div class="card"><div class="muted" style="font-size:12px">${esc(h || 'Column ' + (i + 1))}</div>
        <select data-col="${i}"><option value="">Skip</option>${FIELDS.map(([f, t]) => `<option value="${f}" ${r === f ? 'selected' : ''}>${t}</option>`).join('')}</select>
        ${r ? tag(`${c}% sure`, c < 80 ? 'warn' : 'good') : tag('skipped', 'plain')}</div>`; }).join('');
    const mcard = missing ? `<div class="card warnb"><div class="muted" style="font-size:12px">Part numbers</div><div style="font-size:17px;font-weight:600;margin:2px 0 8px">?</div>${tag('Pick a column', 'warn')}</div>` : '';
    const prev = st.lines.slice(0, 50).map((l) => `<tr><td class="mono">${esc(l.refdes)}</td><td class="mono">${esc(l.mpn)}</td><td>${esc(l.manufacturer)}</td><td class="muted">${esc(String(l.description).slice(0, 40))}</td><td class="mono" style="text-align:right">${l.qty}</td></tr>`).join('');
    const go_ = btn('Pick vendors →', 'ink', `data-a="fetch" ${missing || !st.lines.length ? 'disabled' : ''}`);
    return {
      body: `<h1><span class="desk-inline">Here’s how we read your file.</span><span class="mobile-inline">How we read it</span></h1><div class="sub">${esc(st.sheet || 'Sheet 1')} · header row <input type="number" id="hdr" min="1" value="${st.det.headerRow + 1}" style="width:3.5em;font:inherit;border:1px solid var(--c-line);border-radius:6px;padding:0 4px"> · ${st.lines.length} lines</div>${top}
        <div class="cols">${mcard}${cards}</div>
        <div class="card tablecard desk-only"><table><thead><tr><th>Reference</th><th>MPN</th><th>Manufacturer</th><th>Description</th><th style="text-align:right">Qty</th></tr></thead><tbody>${prev || '<tr><td colspan="5" class="muted">No rows with a part number yet.</td></tr>'}</tbody></table></div>`,
      right: go_, cta: go_,
      bind() {
        document.querySelectorAll('[data-col]').forEach((s) => s.onchange = () => {
          const col = +s.dataset.col; for (const [f, c] of Object.entries(st.det.map)) if (c === col) delete st.det.map[f];
          if (s.value) { st.det.map[s.value] = col; st.det.conf[s.value] = 99; }
          st.lines = extractLines(st.rows, st.det); render();
        });
        $('#hdr').onchange = (e) => { st.det.headerRow = Math.max(0, +e.target.value - 1); st.lines = extractLines(st.rows, st.det); render(); };
      },
    };
  },
  compare() {
    const t = totals(); const dl = deadlineDays();
    const vlist = Object.values(st.vendors);
    let head;
    if (st.fetching) {
      const vc = vlist.map((v) => { const p = st.progress[v.id] || { done: 0, offers: 0 }; const pct = (100 * p.done) / st.lines.length;
        const s = !v.enabled ? tag('deep search', 'plain') : p.err && p.done === st.lines.length ? tag('errors', 'warn') : p.done === st.lines.length ? tag(`${p.offers} offers`, 'good') : tag(`${p.done} / ${st.lines.length}`, 'plain');
        return `<div class="card"><div class="h"><b>${esc(v.name)}</b>${s}</div><div class="bar thin ${p.err ? 'warn' : ''}"><div style="width:${v.enabled ? pct : 0}%"></div></div></div>`; }).join('');
      head = `<h1>Asking ${vlist.filter((v) => v.enabled).length} vendors about ${st.lines.length} parts…</h1><div class="sub">~${Math.max(10, Math.round(st.lines.length * 4 / 3))} s. Picks appear line by line as offers arrive.</div><div class="vgrid">${vc}</div>`;
    } else {
      const arriveD = t.lastDays ? arrive(t.lastDays) : null; const spare = arriveD ? Math.round((new Date(st.needBy) - arriveD) / DAY) : null;
      const names = Object.keys(t.by).map(groupName);
      head = `<div class="card total mobile-only"><div class="k">You pay, landed</div><div class="v">${inr(t.total, 0)}</div><div class="s">${arriveD ? 'all by ' + fmtDate(arriveD) + ' · ' : ''}${names.length} order${names.length === 1 ? '' : 's'}${t.needsYou ? ` · ${t.needsYou} need you` : ''}</div></div>
      <div class="desk-only"><h1>${t.covered === st.lines.length ? 'We picked a vendor for every line.' : `We picked a vendor for ${t.covered} of ${st.lines.length} lines.`}</h1><div class="sub">Change the goal and every pick re-solves. Click any line to override.</div>
      <div class="strip"><div class="card total"><div class="k">You pay, landed</div><div class="v">${inr(t.total, 0)}</div><div class="s">${inr(t.total / st.boards)} per board · GST + customs + shipping in</div></div>
      <div class="card"><div class="k">Everything arrives</div><div class="v">${arriveD ? fmtDate(arriveD) : '—'}</div><div>${spare == null ? '' : spare >= 0 ? tag(`${spare} days spare`, 'good') : tag(`${-spare} days late`, 'warn')}${t.unknown ? ' ' + tag('some dates unknown', 'plain') : ''}</div></div>
      <div class="card"><div class="k">Orders to place</div><div class="v">${names.length}</div><div class="muted">${esc(names.join(' · '))}</div></div>
      <div class="card"><div class="k">Needs you</div><div class="v">${t.needsYou}</div><div class="muted">${t.needsYou ? 'lines to check' : 'all lines decided'}</div></div></div></div>`;
    }
    // vendor-down banner
    const down = vlist.filter((v) => v.enabled && st.lines.some((l) => st.quotes[l.mpn]?.results?.some((r) => r.vendor === v.id && r.status === 'error')));
    const banner = !st.fetching && down.length ? alertBox('bad', `${down.map((v) => v.name).join(', ')} ${down.length > 1 ? 'aren’t' : 'isn’t'} answering for some parts.`,
      st.lines.some((l) => st.quotes[l.mpn]?.results?.some((r) => r.stale)) ? 'Using cached prices where we have them.' : 'No cached prices yet, so no picks go to it.', btn('Retry', 'sm', 'data-a="retry"')) : '';
    const f = st.filters; const enabled = vlist.filter((v) => v.enabled || st.lines.some((l) => st.quotes[l.mpn]?.results?.some((r) => r.vendor === v.id && r.offers.length)));
    const toolbar = `<div class="toolbar"><b>Optimise for</b><div class="seg" id="modes">${MODES.map(([k, t]) => `<button data-m="${k}" class="${st.mode === k ? 'on' : ''}">${t}</button>`).join('')}</div>
      ${st.mode === 'deadline' ? `<label class="pill" style="padding:4px 12px">by <input type="date" id="needby2" value="${st.needBy}"></label>` : ''}
      <span class="filters">${`<span class="tag ${f.stock ? 'on' : 'plain'}" data-a="fstock">In stock only</span>`}<span class="tag plain" data-a="fmenu">${enabled.filter((v) => !f.off.has(v.id)).length} vendors</span>
      <span class="tag plain">Max ₹ <input type="number" id="fmax" placeholder="any" value="${f.maxUnit ?? ''}"></span>
      ${st.menu ? `<div class="card vmenu">${enabled.map((v) => `<label><input type="checkbox" data-v="${v.id}" ${f.off.has(v.id) ? '' : 'checked'}> ${esc(v.name)}</label>`).join('')}</div>` : ''}</span></div>`;
    // rows or empty state
    let rows;
    const late = st.mode === 'deadline' && st.solved.some((s) => s.row && (days(s.row) > dl));
    const filteredOut = !st.fetching && st.solved.length && st.solved.every((s) => s.pending || !s.row) && st.lines.some((l) => st.quotes[l.mpn]?.results?.some((r) => r.offers.length));
    if (!st.fetching && late) {
      const saved = st.mode; st.mode = 'fastest'; const fast = solve(); st.mode = saved;
      const fastDays = Math.max(...fast.filter((s) => s.row).map((s) => days(s.row))); const fastTotal = fast.reduce((a, s) => a + (s.row?.cost.total || 0), 0);
      const fd = fastDays < 999 ? arrive(fastDays) : null; const pct = t.total ? Math.round((100 * (fastTotal - t.total)) / t.total) : 0;
      rows = `<div class="card empty"><div class="t">No full set arrives by ${fmtDate(new Date(st.needBy))}.</div><div class="muted" style="margin:6px 0 18px">${fd ? `Fastest possible: everything by ${fmtDate(fd)} for ${inr(fastTotal, 0)} (${pct >= 0 ? '+' : ''}${pct}%).` : 'Some lines have no known arrival date.'}</div>
        ${fd ? btn(`Take ${fmtDate(fd)}`, 'pick', `data-a="takedate" data-d="${iso(fd)}"`) : ''} ${btn('Clear deadline', '', 'data-a="cleardl"')}</div>`;
    } else if (filteredOut) {
      rows = `<div class="card empty"><div class="t">Nothing matches these filters.</div><div class="muted" style="margin:6px 0 18px">Every offer is out of stock, over your max price, or from a vendor you turned off.</div>${btn('Clear filters', 'pick', 'data-a="clearf"')}</div>`;
    } else rows = st.lines.map((l, i) => pickRow(i)).join('');
    const cta = btn('Order sheet →', 'ink', `data-a="summary" ${st.fetching ? 'disabled' : ''}`);
    return { body: head + banner + (st.fetching ? '' : toolbar) + `<div class="rows">${rows}</div><div class="fine">Landed = goods + BCD 10% + SWS + IGST 18% for imports, GST 18% for Indian stores, plus per-vendor shipping. USD→INR ${st.usdInr} (${esc(st.fxSource)}). Dates assume order today. Offers cached 24h.</div>`,
      right: st.fetching ? btn('Cancel', '', 'data-a="cancel"') : cta, cta: st.fetching ? '' : cta, bind: bindCompare };
  },
  detail() {
    const i = st.detail; const l = st.lines[i]; const s = st.solved[i] || {}; const dq = st.deep[l.mpn] || {};
    const left = `<div class="card"><div class="muted">${esc(l.refdes || '—')} · line ${i + 1} of ${st.lines.length}</div><div class="mono" style="font-size:20px;font-weight:500;margin:6px 0;word-break:break-all">${esc(l.mpn)}</div>
      <div class="muted">${esc(l.manufacturer)}<br>${esc(l.description)}</div><div style="margin-top:16px;padding-top:16px;border-top:1px solid var(--c-line)">Need <b>${need(l).toLocaleString()}</b> <span class="muted">(${l.qty} × ${st.boards})</span></div>
      ${s.row ? `<div style="margin-top:16px">${tag('Picked: ' + vname(s.row.o), s.kind)}<div style="margin-top:8px" class="muted">${esc(s.reason)}.</div></div>` : ''}
      <div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">${i > 0 ? btn('← Prev', 'sm', 'data-a="prev"') : ''}${i < st.lines.length - 1 ? btn('Next →', 'sm', 'data-a="next"') : ''}</div></div>`;
    const deepVendors = Object.keys(dq);
    const canDeep = ['digikey', 'mouser', 'element14'];
    let right = '';
    if (!s.row || deepVendors.length) {
      const res = deepVendors.flatMap((v) => (dq[v].status === 'done' ? (st.quotes[l.mpn].results.find((r) => r.vendor === v)?.offers || []).map((o) => ({ v, o })) : []));
      right += alertBox('bad', s.row ? 'Deep search' : 'No vendor API lists this part.', deepVendors.length ? 'Reading the vendors’ sites. About 1–3 min each.' : 'Deep search reads DigiKey, Mouser and element14 in a real browser, about 2 min.', !deepVendors.length && canDeep.length ? btn('Deep search', 'ink sm', 'data-a="deep"') : '');
      const rowsAll = offersFor(i);
      right += res.map(({ o }) => { const r = rowsAll.find((x) => x.o === o); return `<div class="card dres"><div><b>${esc(vname(o))} · ${esc(o.sku || o.mpn)}</b><div class="muted">${o.stock != null ? o.stock.toLocaleString() + ' in stock' : 'stock not shown'}${r ? ' · ' + inr(r.cost.unitInr) + '/u landed' : ' · price not shown'} · <a href="${esc(o.url)}" target="_blank" rel="noopener">open</a></div></div>${r ? btn('Use this', 'pick sm', `data-use="${esc(r.key)}"`) : ''}</div>`; }).join('');
      right += deepVendors.filter((v) => dq[v].status !== 'done').map((v) => `<div class="card dres"><div><b>${esc(st.vendors[v].name)}</b><div class="muted">${dq[v].status === 'error' ? esc(dq[v].note || 'failed') : `searching… ${dq[v].elapsed || 0}s`}</div></div>${dq[v].status === 'error' ? tag('failed', 'warn') : tag('~2 min', 'plain')}</div>`).join('');
      right += deepVendors.filter((v) => dq[v].status === 'done' && !(st.quotes[l.mpn].results.find((r) => r.vendor === v)?.offers || []).length).map((v) => `<div class="card dres"><div><b>${esc(st.vendors[v].name)}</b><div class="muted">not listed</div></div>${tag('none', 'plain')}</div>`).join('');
      if (s.row) right += '<div style="height:12px"></div>';
    }
    if (s.row) {
      const all = [...s.cands].sort((a, b) => oosPenalty(a) + a.cost.total - oosPenalty(b) - b.cost.total); const seenG = new Set();
      const best = all.filter((r) => r.key === s.row.key || (!seenG.has(groupOf(r.o)) && seenG.add(groupOf(r.o))));
      const rows = (st.showAll ? all : best.filter((r, k, arr) => arr.findIndex((x) => groupOf(x.o) === groupOf(r.o)) === k || r.key === s.row.key)).sort((a, b) => a.cost.total - b.cost.total); const mx = Math.max(...rows.map((r) => r.cost.unitInr * (1 + r.cost.tax / r.cost.base || 0)));
      const per = (r) => r.cost.total / r.cost.orderQty;
      const mxp = Math.max(...rows.map(per));
      const bars = rows.map((r) => { const on = r.key === s.row.key; const d = arrive(r.cost.days);
        return `<div class="brow" data-use="${esc(r.key)}" style="cursor:pointer"><div style="display:flex;gap:8px;align-items:center">${badge(r.o)}<div><b>${esc(vname(r.o))}</b><div class="muted" style="font-size:12px">${esc(vsub(r.o) || r.o.sku || '')}</div></div></div><div class="b ${on ? 'pk' : ''} ${r.cost.inStock === false ? 'hatch' : ''}" style="width:${Math.max(4, (100 * per(r)) / mxp).toFixed(0)}%"></div>
          <span class="num" style="text-align:right">${inr(per(r))}</span><span style="color:${r.cost.inStock === false ? 'var(--c-warn)' : 'var(--c-good)'}">${d ? fmtDate(d) : '—'}</span><span class="muted hide-m" style="text-align:right">${r.o.stock == null ? '—' : r.o.stock.toLocaleString()}</span>
          <span class="hide-m" style="text-align:right">${on ? tag('picked') : `<a href="${esc(r.o.url)}" target="_blank" rel="noopener" class="muted" onclick="event.stopPropagation()">open ↗</a>`}</span></div>`; }).join('');
      const b = s.row.o; const sorted = [...b.priceBreaks].sort((x, y) => x.qty - y.qty); const applies = [...sorted].reverse().find((x) => s.row.cost.orderQty >= x.qty) || sorted[0];
      const fx = b.currency === 'USD' ? st.usdInr : 1;
      right += `<div class="card"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><b>Landed price per unit, all offers</b><span class="muted">hatched = not enough stock · click to pick</span></div><div style="margin-top:10px">${bars}</div>${all.length > rows.length || st.showAll ? `<div style="margin-top:10px">${btn(st.showAll ? 'Best offer per vendor' : `Show all ${all.length} offers`, 'sm', 'data-a="showall"')}</div>` : ''}</div><div style="height:12px"></div>
        <div class="card"><b>${esc(vname(b))} price breaks</b> <span class="muted">you order ${s.row.cost.orderQty.toLocaleString()}${s.row.cost.orderQty !== need(l) ? ` (MOQ/multiple)` : ''}, so the ${applies.qty.toLocaleString()}+ break applies</span>
        <div class="breaks">${sorted.map((x) => `<div class="${x === applies ? 'on' : ''}"><div class="q">${x.qty.toLocaleString()}+</div><div class="num">${inr(x.price * fx)}</div></div>`).join('')}</div>
        <div class="muted" style="margin-top:12px;font-size:13px">Goods ${inr(s.row.cost.base)} · tax/duty ${inr(s.row.cost.tax)} · line ${inr(s.row.cost.total)} · <a href="${esc(b.url)}" target="_blank" rel="noopener">open on ${esc(vname(b))} ↗</a></div></div>`;
    }
    const keep = btn('Keep pick', 'ink', 'data-a="compare"');
    return { body: `<div class="detail"><div>${left}</div><div>${right}</div></div>`, right: btn('← All lines', '', 'data-a="compare"') + keep, cta: s.row ? keep : btn('← All lines', 'ink', 'data-a="compare"'), bind: bindDetail };
  },
  summary() {
    const t = totals(); const groups = Object.entries(t.by); const arriveD = t.lastDays ? arrive(t.lastDays) : null;
    const carts = groups.map(([g, v]) => `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><b style="font-size:18px">${esc(groupName(g))}</b>${tag(cartDays(v), 'plain')}</div>
      <div class="amt">${inr(v.total, 0)}</div>${v.lines.map(({ i, s }) => `<div class="li"><span>${esc(st.lines[i].mpn.slice(0, 22))}</span><span class="muted">×${s.row.cost.orderQty.toLocaleString()}</span></div>`).join('')}
      <div class="muted" style="font-size:12px;margin-top:8px">goods ${inr(v.goods, 0)} · tax ${inr(v.tax, 0)} · ship ${v.ship ? inr(v.ship, 0) : 'free'}</div><div style="margin-top:12px">${btn('Cart CSV ↓', 'sm', `data-cart="${esc(g)}"`)}</div></div>`).join('');
    const missing = st.solved.filter((s) => !s.row).length;
    const sv = st.saved ? alertBox('ok', 'Saved, link copied.', `${st.saved} · prices as of ${new Date().toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`) : '';
    const customs = st.solved.reduce((a, s) => a + (s.row && s.row.o.origin === 'import' ? s.row.cost.tax : 0), 0);
    return {
      body: `<h1 style="margin-bottom:16px">Your order: ${groups.length} cart${groups.length === 1 ? '' : 's'}, ${inr(t.total, 0)}${arriveD ? `, all by ${fmtDate(arriveD)}` : ''}.</h1>${sv}
        ${missing ? alertBox('bad', `${missing} line${missing > 1 ? 's have' : ' has'} no vendor.`, 'They are listed in the Excel export as unsourced.', btn('Review', 'sm', 'data-a="compare"')) : ''}
        <div class="carts">${carts}</div>
        <div class="foot">${btn('Export Excel', 'ink', 'data-a="xlsx"')}${btn('PDF for approval', '', 'data-a="print"')}${btn('Save & share link', '', 'data-a="save"')}
        <span class="muted">Goods ${inr(t.goods, 0)} · GST ${inr(t.tax - customs, 0)} · customs + IGST ${inr(customs, 0)} · shipping ${inr(t.ship, 0)}</span></div>`,
      right: btn('← Back to picks', '', 'data-a="compare"'), cta: btn('Export Excel', 'ink', 'data-a="xlsx"'),
    };
  },
};

function cartDays(v) {
  const ds = v.lines.map(({ s }) => s.row.cost.days).filter((d) => d != null);
  if (!ds.length) return 'date unknown';
  const lo = Math.min(...ds), hi = Math.max(...ds); return lo === hi ? `${hi} days` : `${lo}–${hi} days`;
}
function pickRow(i) {
  const l = st.lines[i]; const s = st.solved[i] || { pending: true };
  const id = `<span class="idx">${String(i + 1).padStart(2, '0')}</span><div><div class="mpn">${esc(l.mpn)}</div><div class="desc">${esc([l.refdes, String(l.description || '').slice(0, 34)].filter(Boolean).join(' · '))} · ×${need(l).toLocaleString()}</div></div>`;
  if (s.pending) return `<div class="card prow">${id}<div class="skel"></div><div class="skel"></div><div class="skel"></div></div>`;
  if (!s.row) {
    const dq = st.deep[l.mpn] || {}; const running = Object.values(dq).some((d) => d.status === 'running');
    const canDeep = true;
    return `<div class="card prow warnb" data-i="${i}">${id}<div class="pk">${tag('No offer', 'warn')}<div style="font-size:20px;font-weight:600;margin-top:6px">${running ? 'Searching vendor sites…' : Object.keys(dq).length ? 'Not found by deep search' : 'Not listed by any vendor we reach'}</div><div class="muted">${running ? 'About 2 min per vendor' : 'Deep search reads DigiKey, Mouser, element14 sites, about 2 min'}</div></div>
      <div>${canDeep && !running ? btn('Deep search', 'ink', `data-deep="${i}"`) : running ? tag('searching', 'plain') : ''}</div><div class="lt"><div class="n">—</div></div></div>`;
  }
  const r = s.row; const d = arrive(r.cost.days);
  const alts = alternatives(s).map((a) => { const dd = a.cost.total - r.cost.total; const ad = arrive(a.cost.days);
    return `<div class="a"><span>${badge(a.o)}${esc(vname(a.o))}</span><span class="d">${dd >= 0 ? '+' : '−'}${inr(Math.abs(dd), 0)} · ${ad ? fmtDate(ad) : '—'}</span></div>`; }).join('');
  return `<div class="card prow ${s.kind === 'warn' ? 'warnb' : ''}" data-i="${i}">${id}
    <div class="pk">${tag(s.reason, s.kind)}<div style="display:flex;align-items:baseline;gap:10px;margin-top:6px;flex-wrap:wrap"><span class="vend">${badge(r.o)}${esc(vname(r.o))}</span><span class="num desk-inline" style="font-size:15px">${inr(r.cost.total / r.cost.orderQty)}/u</span><span class="muted mobile-inline">arrives ${d ? fmtDate(d) : '—'}</span>${vsub(r.o) ? `<span class="muted" style="font-size:12px">${vsub(r.o)}</span>` : ''}</div>
    <div class="meta">${r.o.stock == null ? 'stock not shown' : r.o.stock.toLocaleString() + ' in stock'} · arrives ${d ? fmtDate(d) : 'date unknown'} · MOQ ${Math.max(r.o.moq || 1, 1).toLocaleString()}</div></div>
    <div class="alts">${alts ? `<div class="or">OR</div>${alts}` : '<div class="or">only offer</div>'}</div>
    <div class="lt"><div class="n">${inr(r.cost.total, 0)}</div><div class="l">line total</div></div></div>`;
}

// ---------- binding ----------
function bindCommon() {
  document.querySelectorAll('[data-a]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); ACTIONS[b.dataset.a]?.(b); });
}
function bindCompare() {
  $('#modes')?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { st.mode = b.dataset.m; render(); } });
  $('#needby2')?.addEventListener('change', (e) => { st.needBy = e.target.value || st.needBy; render(); });
  $('#fmax')?.addEventListener('change', (e) => { st.filters.maxUnit = +e.target.value || null; render(); });
  document.querySelectorAll('.vmenu input').forEach((c) => c.onchange = () => { c.checked ? st.filters.off.delete(c.dataset.v) : st.filters.off.add(c.dataset.v); render(); });
  document.querySelectorAll('.prow[data-i]').forEach((r) => r.onclick = (e) => { if (e.target.closest('button')) return; st.detail = +r.dataset.i; go('detail'); });
  document.querySelectorAll('[data-deep]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); deepSearch(st.lines[+b.dataset.deep].mpn); });
}
function bindDetail() {
  document.querySelectorAll('[data-use]').forEach((b) => b.onclick = () => { st.picks[st.detail] = b.dataset.use; render(); });
}

const ACTIONS = {
  choose: () => $('#file').click(),
  sample: async () => { const t = await fetch('/sample-bom.csv').then((r) => r.text()); readFile(new File([t], 'sample-15-line.csv', { type: 'text/csv' })); },
  home: () => { st.err = ''; go('upload'); },
  fetch: () => fetchAll(),
  cancel: () => { st.cancel = true; },
  summary: () => go('summary'),
  compare: () => go('compare'),
  prev: () => { st.detail--; render(); }, next: () => { st.detail++; render(); },
  deep: () => deepSearch(st.lines[st.detail].mpn),
  showall: () => { st.showAll = !st.showAll; render(); },
  fstock: () => { st.filters.stock = !st.filters.stock; render(); },
  fmenu: () => { st.menu = !st.menu; render(); },
  clearf: () => { st.filters = { stock: false, maxUnit: null, off: new Set() }; render(); },
  takedate: (b) => { st.needBy = b.dataset.d; render(); },
  cleardl: () => { st.mode = 'cheapest'; render(); },
  retry: () => fetchAll(true),
  xlsx: () => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(exportRows()), 'Order'); XLSX.writeFile(wb, `partscout-${(st.name || 'bom').replace(/\.\w+$/, '')}.xlsx`); },
  print: () => window.print(),
  save: async () => {
    try {
      const { id } = await api('/api/boms', { method: 'POST', body: JSON.stringify({ id: st.bomId, name: st.name, lines: st.lines, picks: { ...st.picks, _settings: { boards: st.boards, needBy: st.needBy, mode: st.mode } } }) });
      st.bomId = id; history.replaceState(null, '', '?bom=' + id); st.saved = location.href; navigator.clipboard?.writeText(location.href).catch(() => {}); render();
    } catch (e) { st.err = 'Could not save: ' + e.message; render(); }
  },
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-cart]'); if (b) cartCsv(b.dataset.cart); });
$('#home').onclick = () => { if (st.view !== 'upload' && st.lines.length && !confirm('Start over with a new BOM?')) return; history.replaceState(null, '', '/'); Object.assign(st, { lines: [], quotes: {}, picks: {}, saved: null, err: '', deep: {} }); go('upload'); };
$('#file').onchange = (e) => { e.target.files[0] && readFile(e.target.files[0]); e.target.value = ''; };

// ---------- flows ----------
async function readFile(f) {
  st.err = ''; st.name = f.name;
  if (!/\.(xlsx|xls|csv)$/i.test(f.name)) { st.err = `That’s a ${(f.name.split('.').pop() || 'file').toUpperCase()}.|Export the BOM as .xlsx or .csv from KiCad, Altium or Excel.`; return go('upload'); }
  st.readSteps = [['Opening file', false]]; st.readPct = 15; go('reading');
  const step = async (t, pct) => { st.readSteps.forEach((s) => (s[1] = true)); st.readSteps.push([t, false]); st.readPct = pct; render(); await new Promise((r) => setTimeout(r, 250)); };
  try {
    const wb = /\.csv$/i.test(f.name) ? XLSX.read(await f.text(), { type: 'string' }) : XLSX.read(await f.arrayBuffer());
    const sheet = wb.SheetNames.find((n) => /bom|parts/i.test(n)) || wb.SheetNames[0];
    await step(`Opened ${wb.SheetNames.length} sheet${wb.SheetNames.length > 1 ? 's' : ''}, using “${sheet}”`, 45);
    st.sheet = `Sheet “${sheet}”`;
    st.rows = XLSX.utils.sheet_to_json(wb.Sheets[sheet], { header: 1, defval: '', raw: false }).filter((r) => r.some((c) => String(c ?? '').trim()));
    if (!st.rows.length) throw new Error('The sheet is empty.');
    await step('Finding part numbers', 80);
    st.det = detectColumns(st.rows); st.lines = extractLines(st.rows, st.det);
    st.readSteps.forEach((s) => (s[1] = true)); st.readPct = 100; st.quotes = {}; st.picks = {}; st.deep = {};
    go('map');
  } catch (e) { st.err = `Couldn’t read ${f.name}.|${e.message}`; go('upload'); }
}

async function fetchAll(refresh = false) {
  st.fetching = true; st.cancel = false; st.progress = {}; if (!refresh) st.quotes = {}; go('compare');
  const q = [...st.lines.keys()];
  const work = async () => { for (let i; !st.cancel && (i = q.shift()) !== undefined;) {
    const l = st.lines[i];
    try { st.quotes[l.mpn] = await api('/api/quote', { method: 'POST', body: JSON.stringify({ mpn: l.mpn, refresh }) }); }
    catch (e) { st.quotes[l.mpn] = { results: [{ vendor: 'lcsc', status: 'error', offers: [], note: e.message }] }; }
    for (const r of st.quotes[l.mpn].results) { const p = (st.progress[r.vendor] ??= { done: 0, offers: 0, err: 0 }); p.done++; p.offers += r.offers.length; if (r.status === 'error') p.err++; }
    render();
  } };
  await Promise.all([work(), work(), work()]);
  st.fetching = false; render();
}

async function deepSearch(mpn) {
  const qte = st.quotes[mpn]; if (!qte) return;
  const targets = ['digikey', 'mouser', 'element14'];
  const d = (st.deep[mpn] ??= {});
  await Promise.all(targets.map(async (vendor) => {
    if (d[vendor]?.status === 'running') return;
    d[vendor] = { status: 'running', elapsed: 0 }; render();
    try {
      let r = await api('/api/deep', { method: 'POST', body: JSON.stringify({ vendor, mpn }) });
      while (r.status === 'running') { d[vendor] = r; render(); await new Promise((s) => setTimeout(s, 8000)); r = await api(`/api/deep?vendor=${vendor}&mpn=${encodeURIComponent(mpn)}`); }
      if (r.status === 'done') { const k = qte.results.findIndex((x) => x.vendor === vendor); const prev = qte.results[k]; qte.results[k] = { ...r.result, offers: [...(prev?.offers || []), ...r.result.offers], deep: true }; d[vendor] = { status: 'done' }; }
      else d[vendor] = { status: 'error', note: r.note || 'Agent run failed' };
    } catch (e) { d[vendor] = { status: 'error', note: e.message }; }
    render();
  }));
}

function exportRows() {
  return st.lines.map((l, i) => { const s = st.solved[i] || {}; const r = s.row;
    return { '#': i + 1, MPN: l.mpn, Manufacturer: l.manufacturer, Description: l.description, Reference: l.refdes, 'Qty needed': need(l), Vendor: r ? vname(r.o) + (vsub(r.o) ? ` (${vsub(r.o)})` : '') : 'UNSOURCED', Reason: s.reason || '',
      SKU: r?.o.sku || '', 'Order qty': r?.cost.orderQty ?? '', 'Unit landed (INR)': r ? +(r.cost.total / r.cost.orderQty).toFixed(4) : '', 'Goods (INR)': r ? +r.cost.base.toFixed(2) : '', 'Tax/duty (INR)': r ? +r.cost.tax.toFixed(2) : '',
      'Line landed (INR)': r ? +r.cost.total.toFixed(2) : '', Stock: r?.o.stock ?? '', Arrives: r && r.cost.days != null ? iso(arrive(r.cost.days)) : '', Link: r?.o.url || '' }; });
}
function cartCsv(g) {
  const v = totals().by[g]; if (!v) return;
  const rows = v.lines.map(({ i, s }) => ({ 'Vendor part #': s.row.o.sku, 'Manufacturer part #': st.lines[i].mpn, Quantity: s.row.cost.orderQty, 'Customer reference': st.lines[i].refdes || `L${i + 1}`, 'Unit price': unitPrice(s.row), Currency: s.row.o.currency, Link: s.row.o.url }));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([XLSX.utils.sheet_to_csv(XLSX.utils.json_to_sheet(rows))], { type: 'text/csv' }));
  a.download = `cart-${groupName(g).replace(/\W+/g, '-').toLowerCase()}.csv`; a.click();
}
const unitPrice = (r) => r.cost.unit;

async function loadSaved(id) {
  try {
    const b = await api('/api/boms/' + id);
    st.bomId = id; st.name = b.name; st.lines = b.lines; const { _settings, ...picks } = b.picks || {}; st.picks = picks;
    if (_settings) Object.assign(st, { boards: _settings.boards, needBy: _settings.needBy, mode: _settings.mode });
    await fetchAll();
  } catch { st.err = 'That saved BOM wasn’t found.|Start a new one below.'; history.replaceState(null, '', '/'); go('upload'); }
}

init();
