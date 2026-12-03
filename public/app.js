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
  try { const v = await api('/api/vendors'); st.usdInr = v.usdInr; st.fxSource = v.fxSource; st.deepOn = !!v.deep; st.deepMode = v.deepMode; for (const x of v.vendors) st.vendors[x.id] = x; }
  catch (e) { st.err = 'Could not reach the PartScout server: ' + e.message; }
  await loadRecent();
  const id = new URLSearchParams(location.search).get('bom');
  if (id) return loadSaved(id);
  st.view = 'boms'; render();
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

// ---------- vendor logos ----------
const DOMAINS = { lcsc: 'lcsc.com', digikey: 'digikey.com', mouser: 'mouser.com', element14: 'element14.com', evelta: 'evelta.com', robu: 'robu.in', octopart: 'octopart.com',
  Arrow: 'arrow.com', Avnet: 'avnet.com', Newark: 'newark.com', Future: 'futureelectronics.com', Verical: 'verical.com', Rutronik: 'rutronik.com', Schukat: 'schukat.com', TTI: 'tti.com', TME: 'tme.eu', RS: 'rs-online.com', Allied: 'alliedelec.com', Sager: 'sager.com', Master: 'masterelectronics.com', Heilind: 'heilind.com', Bisco: 'bisco.com', Rochester: 'rocelec.com' };
const COLORS = { lcsc: '#1A56DB', digikey: '#CC0000', mouser: '#0B4EA2', element14: '#E35205', evelta: '#5B2C83', robu: '#0E8A5F' };
function vlogo(o, id) {
  const key = id || (o.distributor ? o.distributor.split(/\s/)[0] : o.vendor);
  const dom = DOMAINS[key]; const name = id ? st.vendors[id]?.name || id : vname(o);
  const init = esc(name.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase());
  return `<span class="vlogo" style="background:${COLORS[key] || '#71717A'}">${dom ? `<img src="https://www.google.com/s2/favicons?domain=${dom}&sz=64" alt="" loading="lazy" onerror="this.remove()">` : ''}${dom ? '' : init}</span>`;
}
const vcell = (o) => `<span class="vend">${vlogo(o)}${esc(vname(o))}</span>`;
const pill = (t, k = '') => `<span class="pill ${k}">${esc(t)}</span>`;
const kindPill = (s) => (s.pending ? '<span class="skel" style="width:90px;display:inline-block"></span>' : !s.row ? pill('No offer', 'r') : s.kind === 'warn' ? pill(s.reason, 'a') : st.picks[s.i] ? pill('Your pick', 'b') : pill(s.reason, 'g'));
const ICON = {
  search: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L14 14"/></svg>',
  boms: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="2.5" y="2" width="11" height="12" rx="2"/><path d="M5 5.5h6M5 8h6M5 10.5h4"/></svg>',
  order: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 3h2l1.5 7.5h7L14 5H5"/><circle cx="6.5" cy="13" r="1"/><circle cx="11.5" cy="13" r="1"/></svg>',
  vendors: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M2 6l1.2-3.5h9.6L14 6M2 6h12v7.5H2zM6 13.5V10h4v3.5"/></svg>',
  settings: '<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="8" cy="8" r="2.2"/><path d="M8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M3.6 12.4l1.1-1.1M11.3 4.7l1.1-1.1"/></svg>',
  upload: '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M10 13V3M6 7l4-4 4 4M3 13v2.5A1.5 1.5 0 004.5 17h11a1.5 1.5 0 001.5-1.5V13"/></svg>',
};
const GH = 'https://github.com/everyai-com/partscout';
const GH_ICON = '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>';
const ghLink = (cls = '') => `<a class="gh ${cls}" href="${GH}" target="_blank" rel="noopener">${GH_ICON}<span>Open source · Contribute</span></a>`;
const canDeep = () => st.deepOn && (st.deepMode === 'browser' || ['digikey', 'mouser', 'element14'].some((v) => !st.vendors[v]?.enabled));
// Cookieless first-party analytics: random per-tab session id, no personal data.
const SID = (sessionStorage.ps_sid ||= crypto.randomUUID().slice(0, 12)); const T0 = Date.now();
const beacon = (b) => { try { navigator.sendBeacon('/api/t', new Blob([JSON.stringify({ sid: SID, ...b })], { type: 'application/json' })); } catch { /* ignore */ } };
const ev = (name, detail = '') => beacon({ type: 'event', name, detail: String(detail).slice(0, 120) });
beacon({ type: 'start', ref: document.referrer });
setInterval(() => document.visibilityState === 'visible' && beacon({ type: 'ping', dur: Date.now() - T0 }), 15000);
addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && beacon({ type: 'ping', dur: Date.now() - T0 }));
// Session recording (rrweb): all inputs masked, chunks sent to the Worker → R2. Notice shown until dismissed.
(function startRecording() {
  if (!window.rrweb) return void addEventListener('load', () => window.rrweb && startRecording(), { once: true });
  let buf = [], seq = 0, bytes = 0;
  const flush = () => { if (!buf.length || seq >= 400) return; const body = JSON.stringify(buf); buf = []; bytes += body.length;
    fetch(`/api/rec/${SID}/${seq++}`, { method: 'POST', body, keepalive: body.length < 60000, headers: { 'content-type': 'application/json', 'x-ref': document.referrer.slice(0, 80) } }).catch(() => {}); };
  window.rrweb.record({ emit: (e) => { buf.push(e); if (buf.length >= 200) flush(); }, maskAllInputs: true, maskTextSelector: '[data-private], .cmdk .res', blockClass: 'rr-block', sampling: { mousemove: 50, scroll: 150, input: 'last' }, recordCanvas: false, collectFonts: false });
  setInterval(flush, 10000); addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
})();
if (localStorage.ps_recok) document.getElementById('recnote')?.remove();
const toast = (t) => { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => e.classList.remove('on'), 2200); };

// ---------- render ----------
function render() {
  if (st.lines.length && Object.keys(st.quotes).length) { st.solved = solve(); st.solved.forEach((s, i) => (s.i = i)); }
  const v = VIEWS[st.view]();
  $('#view').innerHTML = v.body;
  $('#actions').innerHTML = v.actions || '';
  $('#crumbs').innerHTML = (v.crumbs || []).map((c, i, a) => `<span class="${i < a.length - 1 ? 'c1' : ''}" ${c[1] ? `data-a="${c[1]}"` : ''}>${esc(c[0])}</span>`).join('<span class="sep">/</span>');
  renderNav(); v.bind?.(); bindCommon(); renderDrawer();
  document.querySelectorAll('input[name="q"]').forEach((i) => { i.value = st.sq || ''; }); const fq = $('#q'); if (fq) fq.value = st.q || '';
}
function renderNav() {
  const hasBom = st.lines.length > 0; const sec = { search: ['search', 'part'], boms: ['boms', 'upload', 'reading', 'map', 'bom'], order: ['order'], vendors: ['vendors'], settings: ['settings'] };
  const on = (k) => (sec[k].includes(st.view) ? 'on' : '');
  $('#nav').innerHTML = [['search', 'Part search', ''], ['boms', 'BOMs', st.recent?.length || ''], ...(hasBom ? [['order', 'Order', Object.keys(totals().by).length || '']] : []), ['vendors', 'Vendors', Object.values(st.vendors).filter((v) => v.enabled).length], ['settings', 'Settings', '']]
    .map(([k, t, c]) => `<a class="${on(k)}" data-a="nav" data-v="${k === 'boms' ? (hasBom ? 'bom' : 'boms') : k}">${ICON[k]}${t}<span class="ct">${c}</span></a>`).join('');
  $('#recent').innerHTML = (st.recent || []).slice(0, 12).map((b) => `<a class="${b.id === st.bomId ? 'on' : ''}" data-a="openbom" data-id="${b.id}">${esc(b.name || 'Untitled BOM')}</a>`).join('') || '<span class="faint" style="padding:4px 8px;font-size:12px">No saved BOMs yet</span>';
  const live = Object.values(st.vendors).filter((v) => v.enabled).length;
  $('#sbfoot').innerHTML = `<span style="display:flex;align-items:center;gap:6px"><span class="dot g"></span>${live} vendors live</span><span>USD→INR ${st.usdInr} <span class="faint">· ${st.fxSource.startsWith('live') ? 'live' : 'fixed'}</span></span>${ghLink()}`;
}
function go(view) { st.view = view; st.menu = false; $('#sb').classList.remove('on'); render(); window.scrollTo(0, 0); }

const steps = (n) => `<div class="steps">${['Upload', 'Map columns', 'Review picks'].map((t, i) => `<div data-n="${i + 1}" class="${i + 1 < n ? 'done' : i + 1 === n ? 'on' : ''}">${t}</div>`).join('')}</div>`;

const lifePill = (l) => (!l ? '' : pill(l, l === 'Active' ? 'g' : l === 'Obsolete' ? 'r' : 'a'));
const searchBox = (big) => `<form class="psearch ${big ? 'big' : ''}" data-form="search"><svg width="15" height="15" viewBox="0 0 16 16"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M10.5 10.5L14 14" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg><input type="text" name="q" placeholder="Search a part: MPN or keyword, e.g. ESP32-S3, 10uF 0603" autocomplete="off">${btn('Search', 'primary sm', 'type="submit"')}</form>`;

const VIEWS = {
  search() {
    const r = st.sres; const q = st.sq || '';
    let body = `<div class="ph"><div><h1>Part search</h1><div class="sub">Live from DigiKey, Mouser, element14 and LCSC. Check price, stock and lifecycle before you design a part in.</div></div></div>${searchBox(true)}`;
    if (st.sloading) body += `<div class="card" style="margin-top:14px">${Array.from({ length: 6 }, () => '<div class="srow"><span class="skel" style="width:160px"></span><span class="skel" style="width:280px"></span><span class="skel" style="width:60px"></span></div>').join('')}</div>`;
    else if (r && !r.length) body += `<div class="card empty" style="margin-top:14px"><h2>No parts found for “<span data-private>${esc(q)}</span>”</h2><p>Try the exact manufacturer part number, or fewer keywords (e.g. “10uF 0603 25V”).</p></div>`;
    else if (r) body += `<div class="card" style="margin-top:14px"><div class="srow h"><span>Part</span><span>Description</span><span>Lifecycle</span><span class="r">Stock</span><span>Found at</span></div>${r.map((p, k) => `<div class="srow" data-a="openpart" data-mpn="${esc(p.mpn)}"><span><b class="mono">${esc(p.mpn)}</b><br><span class="muted" style="font-size:12px">${esc(p.manufacturer)}</span></span><span class="muted ell">${esc(p.description)}</span><span>${lifePill(p.lifecycle) || '<span class="faint">—</span>'}</span><span class="r num">${p.stockTotal ? p.stockTotal.toLocaleString() : '—'}</span><span class="muted" style="font-size:12px">${esc(p.sources.join(', '))}</span></div>`).join('')}</div>`;
    return { crumbs: [['Search']], body };
  },
  part() {
    const P = st.pdata || {}; const meta = P.part || {}; const mpn = st.pmpn; const qty = st.pqty;
    const q = st.pquote; const rows = (q?.results || []).flatMap((r) => r.offers.map((o) => ({ o, c: landed(o, qty, st.vendors[o.vendor], st.usdInr) }))).filter((x) => x.c).sort((a, b) => (a.c.inStock === false) - (b.c.inStock === false) || a.c.total - b.c.total);
    const best = rows[0];
    const offers = !q ? `<div style="padding:14px">${Array.from({ length: 4 }, () => '<div class="skel" style="margin:12px 0"></div>').join('')}</div>` : !rows.length ? '<div class="empty" style="padding:30px"><h2>No vendor has this part right now</h2><p>Check alternatives below.</p></div>'
      : `<table class="dt"><thead><tr><th>Vendor</th><th>SKU</th><th class="r">Stock</th><th class="r">MOQ</th><th class="r">Order qty</th><th class="r">Unit landed</th><th class="r">Total landed</th><th>Arrives</th><th class="hide-m">Price breaks</th><th></th></tr></thead><tbody>${rows.map((x) => { const d = arrive(x.c.days); const fx = x.o.currency === 'USD' ? st.usdInr : 1;
        return `<tr class="${x === best ? 'sel' : ''}"><td>${vcell(x.o)}</td><td class="mono muted">${esc(x.o.sku || '')}</td><td class="r num">${x.o.stock == null ? '—' : x.o.stock.toLocaleString()}</td><td class="r num">${x.o.moq}</td><td class="r num">${x.c.orderQty.toLocaleString()}</td><td class="r num">${inr(x.c.total / x.c.orderQty)}</td><td class="r num" style="font-weight:600">${inr(x.c.total, 0)}</td><td>${d ? fmtDate(d) : '—'}${x.c.inStock === false ? ' ' + pill('short', 'a') : ''}</td>
        <td class="hide-m muted num" style="font-size:11.5px">${[...x.o.priceBreaks].sort((a, b) => a.qty - b.qty).slice(0, 5).map((b) => `${b.qty}+ ${inr(b.price * fx)}`).join(' · ')}</td><td><a href="${esc(x.o.url)}" target="_blank" rel="noopener">Open ↗</a></td></tr>`; }).join('')}</tbody></table>`;
    const alts = (P.alternatives || []).map((a) => `<div class="srow" data-a="openpart" data-mpn="${esc(a.mpn)}" style="grid-template-columns:1.2fr 1fr 2fr 90px"><span class="mono"><b>${esc(a.mpn)}</b></span><span class="muted">${esc(a.manufacturer)}</span><span>${pill(a.type)} <span class="muted ell">${esc(typeof a.description === 'string' ? a.description : '')}</span></span><span class="r num">${a.stock != null ? a.stock.toLocaleString() : ''}</span></div>`).join('');
    const kpi = (k, v, sub) => `<div class="card kpi"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${sub}</div></div>`;
    const body = `<div class="ph"><div><h1 class="mono" style="font-size:20px">${esc(mpn)}</h1><div class="sub">${esc([meta.manufacturer, meta.category].filter(Boolean).join(' · '))}</div>
        <div style="margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap">${lifePill(meta.lifecycle) || (st.pdata ? pill('Lifecycle unknown') : '')}${meta.datasheet ? `<a href="${esc(meta.datasheet)}" target="_blank" rel="noopener">Datasheet ↗</a>` : ''}<span class="muted ell" style="max-width:620px">${esc(meta.description || '')}</span></div></div>
        <div class="right"><label class="muted" style="display:flex;align-items:center;gap:6px">Qty <input class="input" type="number" id="pqty" min="1" value="${qty}" style="width:100px"></label>${btn('Add to BOM', 'primary', 'data-a="addbom"')}</div></div>
      ${meta.lifecycle && meta.lifecycle !== 'Active' ? `<div class="banner a"><b>${esc(meta.lifecycle)}.</b> Not a good choice for a new design${(P.alternatives || []).length ? ', see alternatives below' : ''}.</div>` : ''}
      <div class="kpis" style="grid-template-columns:repeat(4,1fr)">${kpi('Best landed', best ? inr(best.c.total, 0) : '—', best ? `${vname(best.o)} · ${inr(best.c.total / best.c.orderQty)}/unit` : '')}${kpi('Vendors with stock', rows.filter((x) => x.c.inStock !== false).length, `${rows.length} offers total`)}
        ${kpi('Total stock', rows.reduce((a, x) => a + (x.o.stock || 0), 0).toLocaleString(), 'across listed vendors')}${kpi('Fastest arrival', rows.length ? (() => { const d = Math.min(...rows.filter((x) => x.c.inStock !== false).map((x) => x.c.days ?? 999)); return d < 999 ? fmtDate(arrive(d)) : '—'; })() : '—', 'in stock offers')}</div>
      <div class="tablewrap" style="max-height:none">${offers}</div>
      <div class="pgrid">${meta.params?.length ? `<div class="card" style="padding:14px 16px"><h4 class="h4">Specifications</h4>${meta.params.map(([k, v]) => `<div class="spec"><span class="muted">${esc(k)}</span><span>${esc(v)}</span></div>`).join('')}</div>` : ''}
      <div class="card" style="padding:14px 16px"><h4 class="h4">Alternatives & equivalents</h4>${!st.pdata ? '<div class="skel"></div>' : alts || '<span class="muted">No substitutes listed by DigiKey or Mouser.</span>'}</div></div>
      <div class="foot">Landed for ${qty.toLocaleString()} units: GST for India-billed vendors, BCD + SWS + IGST for imports, shipping not included (it depends on your whole order).</div>`;
    return { crumbs: [['Search', 'nav-search'], [mpn]], body, bind() { $('#pqty').onchange = (e) => { st.pqty = Math.max(1, +e.target.value || 1); render(); }; } };
  },
  boms() {
    const list = st.recent || [];
    const body = list.length ? `${searchBox()}<div class="ph" style="margin-top:20px"><div><h1>BOMs</h1><div class="sub">Saved bills of materials. Prices refresh when you open one.</div></div><div class="right">${ghLink('pillgh')}${btn('New BOM', 'primary', 'data-a="newbom"')}</div></div>
      <div class="card list"><div class="row h" style="grid-template-columns:1fr 160px 120px"><span>Name</span><span>Saved</span><span></span></div>
      ${list.map((b) => `<div class="row" style="grid-template-columns:1fr 160px 120px;cursor:pointer" data-a="openbom" data-id="${b.id}"><span class="vend">${ICON.boms}${esc(b.name || 'Untitled BOM')}</span><span class="muted">${new Date(b.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span><span class="r" style="text-align:right">${btn('Open', 'sm')}</span></div>`).join('')}</div>`
      : `${searchBox(true)}<div class="card empty" style="margin-top:20px"><div class="ic">${ICON.upload}</div><h2>Source your first BOM</h2><p>Upload an Excel or CSV bill of materials. PartScout finds every part across DigiKey, Mouser, LCSC, element14, Robu, Evelta and Octopart distributors, then picks a vendor per line by landed cost and arrival date.</p>
        <div style="display:flex;gap:8px;justify-content:center">${btn('Upload BOM', 'primary', 'data-a="newbom"')}${btn('Try the sample BOM', '', 'data-a="sample"')}</div>
        <div style="margin-top:22px">${ghLink('pillgh')}</div><p class="faint" style="margin:8px auto 0;font-size:12px">MIT licensed. Self-host it with your own vendor keys, or add a distributor.</p></div>`;
    return { body, crumbs: [['BOMs']], actions: '' };
  },
  upload() {
    const err = st.err ? `<div class="banner r"><b>${esc(st.err.split('|')[0])}</b> ${esc(st.err.split('|')[1] || '')}</div>` : '';
    return {
      crumbs: [['BOMs', 'nav-boms'], ['New BOM']],
      body: `<div class="onb">${steps(1)}<div class="ph"><div><h1>Upload a BOM</h1><div class="sub">Excel or CSV from KiCad, Altium, Eagle or a spreadsheet. Any column order.</div></div></div>${err}
        <div class="drop" id="drop"><div class="ic">${ICON.upload}</div><h3>Drop your BOM here</h3><p>.xlsx, .xls or .csv, up to a few thousand lines</p>${btn('Choose file', 'primary', 'data-a="choose"')} ${btn('Use sample BOM', '', 'data-a="sample"')}</div>
        <div class="form"><div class="field"><label>Boards to build</label><input class="input" type="number" min="1" id="boards" value="${st.boards}"></div>
        <div class="field"><label>Need by</label><input class="input" type="date" id="needby" value="${st.needBy}"></div>
        <div class="field"><label>Optimise for</label><select class="input" id="goal">${MODES.map(([k, t]) => `<option value="${k}" ${st.mode === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
        <div class="hint"><span>✓ Auto-detects MPN, qty, refdes</span><span>✓ Landed cost with GST + customs</span><span>✓ 7 vendor sources</span><span>${ghLink()}</span></div></div>`,
      bind() {
        const d = $('#drop');
        d.onclick = (e) => { if (!e.target.closest('button')) $('#file').click(); };
        ['dragover', 'dragenter'].forEach((t) => d.addEventListener(t, (e) => { e.preventDefault(); d.classList.add('over'); }));
        ['dragleave', 'drop'].forEach((t) => d.addEventListener(t, () => d.classList.remove('over')));
        d.addEventListener('drop', (e) => { e.preventDefault(); e.dataTransfer.files[0] && readFile(e.dataTransfer.files[0]); });
        $('#boards').oninput = (e) => { st.boards = Math.max(1, +e.target.value || 1); };
        $('#needby').onchange = (e) => { st.needBy = e.target.value || st.needBy; };
        $('#goal').onchange = (e) => { st.mode = e.target.value; };
      },
    };
  },
  reading() {
    return { crumbs: [['BOMs', 'nav-boms'], ['New BOM']], body: `<div class="onb">${steps(1)}<div class="card reading"><div style="display:flex;align-items:center;gap:8px"><b class="mono">${esc(st.name)}</b><span class="muted" style="margin-left:auto">${st.readPct || 10}%</span></div><div class="bar"><div style="width:${st.readPct || 10}%"></div></div><div style="margin-top:12px">
      ${(st.readSteps || []).map(([t, done]) => `<div class="row ${done ? 'ok' : ''}">${done ? '<span class="dot g"></span>' : '<span class="dot b"></span>'}${esc(t)}</div>`).join('')}</div></div></div>` };
  },
  map() {
    const hdr = st.rows[st.det.headerRow] || []; const map = st.det.map; const missing = map.mpn === undefined;
    const roleOf = (i) => Object.entries(map).find(([, c]) => c === i)?.[0] || '';
    const sample = (i) => st.rows.slice(st.det.headerRow + 1, st.det.headerRow + 4).map((r) => r[i]).filter((x) => String(x).trim()).join(', ');
    const rows = hdr.map((h, i) => { if (!String(h).trim() && !roleOf(i)) return ''; const r = roleOf(i); const c = r ? st.det.conf?.[r] ?? 99 : 0;
      return `<div class="maprow"><b>${esc(h || 'Column ' + (i + 1))}</b><span class="arrow faint">→</span><select class="input" data-col="${i}"><option value="">Don’t import</option>${FIELDS.map(([f, t]) => `<option value="${f}" ${r === f ? 'selected' : ''}>${t}</option>`).join('')}</select>
        <span class="conf">${r ? pill(`${c}% match`, c < 80 ? 'a' : 'g') : pill('Skipped')}</span><span class="sample">${esc(sample(i))}</span></div>`; }).join('');
    const go_ = btn(`Find offers for ${st.lines.length} parts →`, 'primary', `data-a="fetch" ${missing || !st.lines.length ? 'disabled' : ''}`);
    return {
      crumbs: [['BOMs', 'nav-boms'], [st.name || 'New BOM']], actions: go_,
      body: `<div class="onb" style="max-width:980px">${steps(2)}<div class="ph"><div><h1>Map columns</h1><div class="sub">${esc(st.sheet || 'Sheet 1')} · header row <input class="input" type="number" id="hdr" min="1" value="${st.det.headerRow + 1}" style="width:60px;height:24px;display:inline-block;padding:0 6px"> · ${st.lines.length} lines found</div></div><div class="right">${go_}</div></div>
        ${missing ? '<div class="banner r"><b>Choose the part number (MPN) column.</b> We need it to ask vendors.</div>' : `<div class="banner g"><b>${Object.keys(map).length} columns matched.</b> Check them, then find offers.</div>`}
        <div class="card"><div class="maprow h"><span>Column in your file</span><span></span><span>Imports as</span><span>Match</span><span>Sample values</span></div>${rows}</div></div>`,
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
  bom() {
    const t = totals(); const dl = deadlineDays(); const vlist = Object.values(st.vendors);
    const done = st.lines.filter((l) => st.quotes[l.mpn]).length; const pct = st.lines.length ? Math.round((100 * done) / st.lines.length) : 0;
    const arriveD = t.lastDays ? arrive(t.lastDays) : null; const spare = arriveD ? Math.round((new Date(st.needBy) - arriveD) / DAY) : null;
    const names = Object.keys(t.by).map(groupName);
    const kpi = (k, v, s, extra = '') => `<div class="card kpi"><div class="k">${k}</div><div class="v">${v}</div><div class="s">${s}</div>${extra}</div>`;
    const kpis = `<div class="kpis">${kpi('Landed total', st.fetching && !t.total ? '<span class="skel" style="width:110px;height:20px;display:block"></span>' : inr(t.total, 0), `${inr(t.total / st.boards, 0)} per board · tax + shipping in`)}
      ${kpi('Everything arrives', arriveD ? fmtDate(arriveD) : '—', spare == null ? `need by ${fmtDate(new Date(st.needBy))}` : spare >= 0 ? `<span style="color:var(--green)">${spare} days before need-by</span>` : `<span style="color:var(--red)">${-spare} days late</span>`)}
      ${kpi('Orders to place', names.length, esc(names.join(', ')) || '—')}
      ${kpi('Coverage', `${t.covered}<span class="muted" style="font-size:14px;font-weight:500"> / ${st.lines.length}</span>`, st.fetching ? `fetching… ${done}/${st.lines.length}` : `${st.lines.length - t.covered} without an offer`, `<div class="bar"><div style="width:${st.fetching ? pct : (100 * t.covered) / Math.max(1, st.lines.length)}%"></div></div>`)}
      ${kpi('Needs attention', t.needsYou, t.needsYou ? 'lines to review' : 'all lines decided')}</div>`;
    const down = vlist.filter((v) => v.enabled && st.lines.some((l) => st.quotes[l.mpn]?.results?.some((r) => r.vendor === v.id && r.status === 'error')));
    let banner = '';
    if (st.fetching) banner = `<div class="banner b"><span class="dot b"></span><b>Fetching offers from ${vlist.filter((v) => v.enabled).length} sources…</b> <span>${vlist.filter((v) => v.enabled).map((v) => { const p = st.progress[v.id]; return `${v.name} ${p ? p.done : 0}/${st.lines.length}`; }).join(' · ')}</span><span class="act">${btn('Cancel', 'sm', 'data-a="cancel"')}</span></div>`;
    else if (down.length) banner = `<div class="banner a"><b>${down.map((v) => v.name).join(', ')} didn’t answer for some parts.</b> Using cached prices where available.<span class="act">${btn('Retry', 'sm', 'data-a="retry"')}</span></div>`;
    const late = st.mode === 'deadline' && st.solved.some((s) => s.row && days(s.row) > dl);
    if (!st.fetching && late) {
      const saved = st.mode; st.mode = 'fastest'; const fast = solve(); st.mode = saved;
      const fd = Math.max(...fast.filter((s) => s.row).map((s) => days(s.row))); const fdate = fd < 999 ? arrive(fd) : null;
      banner += `<div class="banner a"><b>Not everything arrives by ${fmtDate(new Date(st.needBy))}.</b> ${fdate ? `Earliest full set: ${fmtDate(fdate)}.` : ''}<span class="act">${fdate ? btn(`Use ${fmtDate(fdate)}`, 'sm', `data-a="takedate" data-d="${iso(fdate)}"`) : ''}${btn('Clear deadline', 'sm', 'data-a="cleardl"')}</span></div>`;
    }
    const f = st.filters; const q = (st.q || '').toLowerCase();
    const enabled = vlist.filter((v) => v.enabled);
    const toolbar = `<div class="tb"><div class="seg" id="modes">${MODES.map(([k, t2]) => `<button data-m="${k}" class="${st.mode === k ? 'on' : ''}">${t2}</button>`).join('')}</div>
      ${st.mode === 'deadline' ? `<input class="input" type="date" id="needby2" value="${st.needBy}" style="width:150px;height:28px">` : ''}
      <span class="grow"></span><input type="text" class="filter-search" id="q" placeholder="Filter parts…">
      <button class="chipbtn ${f.stock ? 'on' : ''}" data-a="fstock">In stock</button>
      <span style="position:relative"><button class="chipbtn ${f.off.size ? 'on' : ''}" data-a="fmenu">Vendors${f.off.size ? ` · ${enabled.length - f.off.size}` : ''}</button>${st.menu ? `<div class="card menu" style="right:0">${enabled.map((v) => `<label><input type="checkbox" data-v="${v.id}" ${f.off.has(v.id) ? '' : 'checked'}>${vlogo(null, v.id)}${esc(v.name)}</label>`).join('')}</div>` : ''}</span>
      <label class="chipbtn ${f.maxUnit ? 'on' : ''}">Max ₹/unit <input type="number" id="fmax" placeholder="any" value="${f.maxUnit ?? ''}"></label>
      ${f.stock || f.off.size || f.maxUnit ? btn('Clear', 'ghost sm', 'data-a="clearf"') : ''}</div>`;
    const rows = st.lines.map((l, i) => ({ l, i, s: st.solved[i] || { pending: true, i } })).filter(({ l }) => !q || `${l.mpn} ${l.description} ${l.refdes} ${l.manufacturer}`.toLowerCase().includes(q));
    const tr = ({ l, i, s }) => {
      const r = s.row; const d = r && arrive(r.cost.days);
      const alts = r ? alternatives(s).map((a) => { const dd = a.cost.total - r.cost.total; return `<span class="alt">${vlogo(a.o)}<span class="num">${dd >= 0 ? '+' : '−'}${kinr(Math.abs(dd))}</span></span>`; }).join('') : '';
      return `<tr data-i="${i}" class="${st.drawer === i ? 'sel' : ''}"><td class="idx">${String(i + 1).padStart(2, '0')}</td>
        <td class="part"><div class="m">${esc(l.mpn)}</div><div class="d">${esc([l.manufacturer, l.description].filter(Boolean).join(' · '))}</div></td>
        <td class="r num">${need(l).toLocaleString()}</td>
        <td>${s.pending ? '<span class="skel" style="width:90px;display:inline-block"></span>' : r ? vcell(r.o) : st.deep[l.mpn] && Object.values(st.deep[l.mpn]).some((x) => x.status === 'running') ? '<span class="muted">Deep search…</span>' : canDeep() ? btn('Deep search', 'sm', `data-deep="${i}"`) : '<span class="faint">Not listed</span>'}</td>
        <td class="hide-m">${kindPill({ ...s, i })}</td>
        <td class="r num hide-m">${r ? inr(r.cost.total / r.cost.orderQty) : ''}</td>
        <td class="r num" style="font-weight:500">${r ? inr(r.cost.total, 0) : s.pending ? '<span class="skel" style="width:50px;display:inline-block"></span>' : '—'}</td>
        <td class="hide-m">${r ? (d ? `<span class="${st.mode === 'deadline' && days(r) > dl ? '' : ''}">${fmtDate(d)}</span>` : '<span class="faint">unknown</span>') : ''}</td>
        <td class="r num hide-m">${r ? (r.o.stock == null ? '<span class="faint">—</span>' : r.o.stock.toLocaleString()) : ''}</td>
        <td class="hide-m"><div class="alts">${alts}</div></td></tr>`;
    };
    const table = `<div class="tablewrap"><table class="dt"><thead><tr><th>#</th><th>Part</th><th class="r">Qty</th><th>Vendor</th><th class="hide-m">Why</th><th class="r hide-m">Unit</th><th class="r">Line total</th><th class="hide-m">Arrives</th><th class="r hide-m">Stock</th><th class="hide-m">Alternatives</th></tr></thead>
      <tbody>${rows.map(tr).join('') || `<tr><td colspan="10"><div class="empty" style="padding:30px"><h2>No parts match “<span data-private>${esc(st.q)}</span>”</h2></div></td></tr>`}</tbody></table></div>`;
    const allOut = !st.fetching && st.solved.length && st.solved.every((s) => s.pending || !s.row) && st.lines.some((l) => st.quotes[l.mpn]?.results?.some((r) => r.offers.length));
    const body = `<div class="ph"><div><h1>${esc(st.name || 'BOM')}</h1><div class="sub">${st.lines.length} lines · ${(+st.boards).toLocaleString()} boards · need by ${fmtDate(new Date(st.needBy))}</div></div></div>${kpis}${banner}${toolbar}
      ${allOut ? `<div class="card empty"><h2>No offers match these filters</h2><p>Every offer is out of stock, above your max price, or from a vendor you turned off.</p>${btn('Clear filters', 'primary', 'data-a="clearf"')}</div>` : table}
      <div class="foot">Landed = goods + BCD 10% + SWS + IGST 18% for imports, GST 18% for India-billed vendors, plus per-vendor shipping. Dates assume ordering today. Prices cached 24h.</div>`;
    return { body, crumbs: [['BOMs', 'nav-boms'], [st.name || 'BOM']], actions: `${btn('Save & share', '', 'data-a="save"')}${btn('Export', '', 'data-a="xlsx"')}${btn('Review order →', 'primary', `data-a="order" ${st.fetching ? 'disabled' : ''}`)}`, bind: bindBom };
  },
  order() {
    const t = totals(); const groups = Object.entries(t.by); const arriveD = t.lastDays ? arrive(t.lastDays) : null; const missing = st.solved.filter((s) => !s.row).length;
    const customs = st.solved.reduce((a, s) => a + (s.row && s.row.o.origin === 'import' ? s.row.cost.tax : 0), 0);
    const carts = groups.map(([g, v]) => { const any = v.lines[0].s.row.o;
      return `<div class="card cart"><div class="h">${vlogo(any)}<b>${esc(groupName(g))}</b>${pill(cartDays(v))}<span class="amt">${inr(v.total, 0)}</span></div>
      ${v.lines.map(({ i, s }) => `<div class="li"><span class="mono">${esc(st.lines[i].mpn)}</span><span class="muted num">×${s.row.cost.orderQty.toLocaleString()} · ${inr(s.row.cost.total, 0)}</span></div>`).join('')}
      <div class="f">Goods ${inr(v.goods, 0)} · tax ${inr(v.tax, 0)} · ship ${v.ship ? inr(v.ship, 0) : 'free'}${btn('Cart CSV', 'sm', `data-cart="${esc(g)}"`)}</div></div>`; }).join('');
    return {
      crumbs: [['BOMs', 'nav-boms'], [st.name || 'BOM', 'nav-bom'], ['Order']],
      actions: `${btn('PDF', '', 'data-a="print"')}${btn('Save & share', '', 'data-a="save"')}${btn('Export Excel', 'primary', 'data-a="xlsx"')}`,
      body: `<div class="ph"><div><h1>Order</h1><div class="sub">${groups.length} cart${groups.length === 1 ? '' : 's'}${arriveD ? ` · everything by ${fmtDate(arriveD)}` : ''}</div></div></div>
        ${st.saved ? `<div class="banner g"><b>Saved. Link copied.</b> <a href="${esc(st.saved)}">${esc(st.saved)}</a></div>` : ''}
        ${missing ? `<div class="banner a"><b>${missing} line${missing > 1 ? 's have' : ' has'} no vendor.</b> They’re marked UNSOURCED in the export.<span class="act">${btn('Review', 'sm', 'data-a="nav-bom"')}</span></div>` : ''}
        <div class="carts">${carts}</div>
        <div class="card totals"><div><div class="k">Goods</div><div class="v">${inr(t.goods, 0)}</div></div><div><div class="k">GST</div><div class="v">${inr(t.tax - customs, 0)}</div></div><div><div class="k">Customs + IGST</div><div class="v">${inr(customs, 0)}</div></div><div><div class="k">Shipping</div><div class="v">${inr(t.ship, 0)}</div></div><div><div class="k">Landed total</div><div class="v">${inr(t.total, 0)}</div></div></div>`,
    };
  },
  vendors() {
    const cov = (id) => st.lines.filter((l) => st.quotes[l.mpn]?.results?.some((r) => r.vendor === id && r.offers.length)).length;
    const rows = Object.entries(st.vendors).map(([id, v]) => `<div class="row"><span class="vend">${vlogo(null, id)}<span><b style="font-weight:500">${esc(v.name)}</b><br><span class="muted" style="font-size:12px">${id === 'octopart' ? 'Arrow, Avnet, Newark, Future, Verical… via TinyFish' : ['evelta', 'robu'].includes(id) ? 'Store search via TinyFish' : id === 'lcsc' ? 'Public catalogue API' : 'Official API'}</span></span></span>
      <span>${v.enabled ? pill('Live', 'g') : pill('Off', '')}</span><span class="muted">${v.origin === 'india' ? 'INR · GST only' : 'USD · import duty'}</span><span class="muted">${v.shipDays[0]}–${v.shipDays[1]} days</span>
      <span class="muted">${v.currency === 'USD' ? '$' : '₹'}${v.ship.cost} shipping${v.ship.freeOver ? `, free over ${v.currency === 'USD' ? '$' : '₹'}${v.ship.freeOver.toLocaleString()}` : ''}</span><span class="num" style="text-align:right">${st.lines.length && Object.keys(st.quotes).length ? `${cov(id)}/${st.lines.length} parts` : ''}</span></div>`).join('');
    return { crumbs: [['Vendors']], body: `<div class="ph"><div><h1>Vendors</h1><div class="sub">Sources PartScout queries for every part. Keys live in the Cloudflare Secrets Store.</div></div></div>
      <div class="card list"><div class="row h"><span>Vendor</span><span>Status</span><span>Pricing</span><span>Delivery</span><span>Shipping</span><span style="text-align:right">Coverage</span></div>${rows}</div>` };
  },
  settings() {
    return { crumbs: [['Settings']], body: `<div class="ph"><div><h1>Settings</h1><div class="sub">Defaults for new BOMs and how landed cost is computed.</div></div></div><div class="settings">
      <div class="card"><div class="h"><b>Build</b><span>Used to size every order line.</span></div>
        <div class="r"><label>Boards to build</label><input class="input" type="number" id="s-boards" min="1" value="${st.boards}" style="max-width:160px"></div>
        <div class="r"><label>Need by</label><input class="input" type="date" id="s-needby" value="${st.needBy}" style="max-width:180px"></div>
        <div class="r"><label>Default goal</label><select class="input" id="s-goal" style="max-width:220px">${MODES.map(([k, t]) => `<option value="${k}" ${st.mode === k ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
        <div class="r"><label>Deliver to</label><span>India</span></div></div>
      <div class="card"><div class="h"><b>Landed cost</b><span>Applied to every offer.</span></div>
        <div class="r"><label>USD → INR</label><span class="num">${st.usdInr} <span class="muted">(${esc(st.fxSource)})</span></span></div>
        <div class="r"><label>Imports (LCSC, Octopart distributors)</label><span>BCD 10% + SWS 10% of BCD + IGST 18%</span></div>
        <div class="r"><label>India-billed (DigiKey IN, Mouser IN, element14, Robu, Evelta)</label><span>GST 18% (unless the price includes it)</span></div>
        <div class="r"><label>Price cache</label><span>24 hours, per vendor and part</span></div></div></div>`,
      bind() {
        $('#s-boards').onchange = (e) => { st.boards = Math.max(1, +e.target.value || 1); toast('Boards updated'); render(); };
        $('#s-needby').onchange = (e) => { st.needBy = e.target.value || st.needBy; toast('Need-by updated'); render(); };
        $('#s-goal').onchange = (e) => { st.mode = e.target.value; toast('Goal updated'); render(); };
      } };
  },
};

function cartDays(v) {
  const ds = v.lines.map(({ s }) => s.row.cost.days).filter((d) => d != null);
  if (!ds.length) return 'date unknown';
  const lo = Math.min(...ds), hi = Math.max(...ds); return lo === hi ? `${hi} days` : `${lo}–${hi} days`;
}

// ---------- drawer (part detail) ----------
function renderDrawer() {
  const on = st.drawer != null && st.view === 'bom' && st.lines[st.drawer];
  $('#drawer').classList.toggle('on', !!on); $('#scrim').classList.toggle('on', !!on);
  if (!on) return;
  const i = st.drawer; const l = st.lines[i]; const s = st.solved[i] || {}; const dq = st.deep[l.mpn] || {};
  let body = '';
  if (s.row) {
    const r = s.row; const d = arrive(r.cost.days);
    body += `<div class="sec"><h4>Pick ${kindPill({ ...s, i })}</h4><div class="facts"><div><div class="k">Vendor</div><div class="v">${vcell(r.o)}</div></div><div><div class="k">Line total</div><div class="v">${inr(r.cost.total, 0)}</div></div><div><div class="k">Arrives</div><div class="v">${d ? fmtDate(d) : '—'}</div></div><div><div class="k">Order qty</div><div class="v">${r.cost.orderQty.toLocaleString()}</div></div></div></div>`;
    const all = [...s.cands].sort((a, b) => a.cost.total - b.cost.total); const seen = new Set();
    const best = all.filter((x) => x.key === r.key || (!seen.has(groupOf(x.o)) && seen.add(groupOf(x.o))));
    const rows = st.showAll ? all : best; const per = (x) => x.cost.total / x.cost.orderQty; const mx = Math.max(...rows.map(per));
    body += `<div class="sec"><h4>Offers · landed per unit <span class="faint" style="text-transform:none;font-weight:400;letter-spacing:0">hatched = short stock · click to pick</span></h4>
      ${rows.map((x) => { const dd = arrive(x.cost.days); return `<div class="offer ${x.key === r.key ? 'on' : ''}" data-use="${esc(x.key)}"><div class="nm">${vlogo(x.o)}<div><b>${esc(vname(x.o))}</b><small>${esc(x.o.distributor ? 'via Octopart · ' + (x.o.sku || '') : x.o.sku || '')}</small></div></div>
        <div class="hide-m"><div class="b ${x.cost.inStock === false ? 'hatch' : ''}" style="width:${Math.max(6, (100 * per(x)) / mx).toFixed(0)}%"></div></div><span class="num" style="text-align:right">${inr(per(x))}</span>
        <span style="color:${x.cost.inStock === false ? 'var(--red)' : 'var(--text-2)'}">${dd ? fmtDate(dd) : '—'}</span><span class="num muted hide-m" style="text-align:right">${x.o.stock == null ? '—' : x.o.stock.toLocaleString()}</span>
        <a class="hide-m" href="${esc(x.o.url)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" style="text-align:right">Open ↗</a></div>`; }).join('')}
      ${all.length > best.length ? `<div style="margin-top:6px">${btn(st.showAll ? 'Best offer per vendor' : `Show all ${all.length} offers`, 'ghost sm', 'data-a="showall"')}</div>` : ''}</div>`;
    const b = r.o; const sorted = [...b.priceBreaks].sort((x, y) => x.qty - y.qty); const applies = [...sorted].reverse().find((x) => r.cost.orderQty >= x.qty) || sorted[0]; const fx = b.currency === 'USD' ? st.usdInr : 1;
    body += `<div class="sec"><h4>${esc(vname(b))} price breaks</h4><div class="breaks">${sorted.slice(0, 7).map((x) => `<div class="${x === applies ? 'on' : ''}"><div class="q">${x.qty.toLocaleString()}+</div><div class="num">${inr(x.price * fx)}</div></div>`).join('')}</div>
      <div class="muted" style="margin-top:8px;font-size:12px">Ordering ${r.cost.orderQty.toLocaleString()}${r.cost.orderQty !== need(l) ? ' (MOQ / multiple)' : ''} · goods ${inr(r.cost.base)} · tax ${inr(r.cost.tax)} · <a href="${esc(b.url)}" target="_blank" rel="noopener">Open on ${esc(vname(b))} ↗</a></div></div>`;
  }
  const dv = Object.keys(dq);
  if (s.row && !dv.length && st.deepMode === 'browser') body += `<div class="sec"><h4>Deep search</h4><div class="muted" style="display:flex;align-items:center;gap:10px">Also check Robu in a headless browser (~10 s).${btn('Run deep search', 'sm', 'data-a="deep"')}</div></div>`;
  if (!s.row || dv.length) {
    body += `<div class="sec"><h4>Deep search</h4>${!s.row && !dv.length && !canDeep() ? '<div class="banner a"><b>No vendor lists this part.</b> Check the MPN or try an alternative part.</div>' : ''}${!s.row && !dv.length && canDeep() ? `<div class="banner a"><b>No vendor lists this part.</b> Deep search opens ${st.deepMode === 'browser' ? 'Robu in a headless browser (about 10 s)' : 'vendor sites in a browser (about 2 min)'}.<span class="act">${btn('Run deep search', 'primary sm', 'data-a="deep"')}</span></div>` : ''}
      ${dv.map((v) => { const x = dq[v]; const offers = x.status === 'done' ? (v === 'browser' ? st.quotes[l.mpn].results.filter((rr) => rr.via === 'browser').flatMap((rr) => rr.offers) : (st.quotes[l.mpn].results.find((rr) => rr.vendor === v)?.offers || []).filter((o) => o.via === 'agent')) : [];
        return `<div class="offer" style="cursor:default"><div class="nm">${vlogo(null, v === 'browser' ? 'robu' : v)}<div><b>${esc(v === 'browser' ? 'Robu (headless browser)' : st.vendors[v]?.name || v)}</b><small>${x.status === 'running' ? `Searching… ${x.elapsed || 0}s` : x.status === 'error' ? esc(x.note || 'Failed') : offers.length ? `${offers.length} found` : 'Not listed'}</small></div></div><span></span><span></span><span></span><span></span>
        <span style="text-align:right">${x.status === 'running' ? pill('Running', 'b') : x.status === 'error' ? pill('Failed', 'r') : offers.length ? pill('Found', 'g') : pill('None')}</span></div>`; }).join('')}</div>`;
  }
  $('#drawer').innerHTML = `<div class="dh"><div><div class="t">${esc(l.mpn)}</div><div class="s">${esc([l.manufacturer, l.description].filter(Boolean).join(' · '))}</div>
    <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">${pill(`Line ${i + 1} of ${st.lines.length}`)}${l.refdes ? pill(l.refdes.length > 28 ? l.refdes.slice(0, 28) + '…' : l.refdes) : ''}${pill(`Need ${need(l).toLocaleString()} (${l.qty} × ${st.boards})`)}</div></div>
    <div class="x">${btn('↑', 'sm', `data-a="prev" ${i ? '' : 'disabled'}`)}${btn('↓', 'sm', `data-a="next" ${i < st.lines.length - 1 ? '' : 'disabled'}`)}${btn('✕', 'sm ghost', 'data-a="close"')}</div></div>
    <div class="db">${body}</div><div class="df">${st.picks[i] ? btn('Reset to auto-pick', '', 'data-a="unpick"') : ''}${btn('Done', 'primary', 'data-a="close"')}</div>`;
  $('#drawer').querySelectorAll('[data-use]').forEach((e) => e.onclick = () => { st.picks[st.drawer] = e.dataset.use; toast('Pick updated'); render(); });
  bindCommon($('#drawer'));
}

// ---------- command palette ----------
function cmdItems() {
  const cq = ($('#cq')?.value || '').trim();
  const items = [...(cq.length > 1 ? [{ g: 'Part search', t: `Search vendors for “${cq}”`, a: () => runSearch(cq) }] : []),
    { g: 'Actions', t: 'New BOM', a: () => ACTIONS.newbom() }, { g: 'Actions', t: 'Try the sample BOM', a: () => ACTIONS.sample() },
    ...(st.lines.length ? [{ g: 'Actions', t: 'Export Excel', a: () => ACTIONS.xlsx() }, { g: 'Actions', t: 'Save & share link', a: () => ACTIONS.save() }, { g: 'Actions', t: 'Review order', a: () => go('order') },
      ...MODES.map(([k, t]) => ({ g: 'Optimise', t: `Optimise for ${t.toLowerCase()}`, a: () => { st.mode = k; go('bom'); } })),
      ...st.lines.map((l, i) => ({ g: 'Parts', t: l.mpn, m: [l.description, st.solved[i]?.row ? vname(st.solved[i].row.o) : 'no offer'].filter(Boolean).join(' · '), a: () => { go('bom'); st.drawer = i; render(); } }))] : []),
    { g: 'Go to', t: 'BOMs', a: () => go(st.lines.length ? 'bom' : 'boms') }, { g: 'Go to', t: 'Vendors', a: () => go('vendors') }, { g: 'Go to', t: 'Settings', a: () => go('settings') },
    ...(st.recent || []).map((b) => ({ g: 'Saved BOMs', t: b.name || 'Untitled BOM', a: () => openBom(b.id) })),
  ];
  return items;
}
function openCmdk() {
  const el = $('#cmdk'); el.classList.add('on'); el.innerHTML = '<div class="box"><input type="text" id="cq" placeholder="Search parts, vendors, actions…" autocomplete="off"><div class="res" id="cres"></div></div>';
  let sel = 0; let list = [];
  const draw = () => {
    const q = $('#cq').value.toLowerCase(); list = cmdItems().filter((x) => !q || x.g === 'Part search' || `${x.t} ${x.m || ''}`.toLowerCase().includes(q)).slice(0, 40); sel = Math.min(sel, Math.max(0, list.length - 1));
    let g = ''; $('#cres').innerHTML = list.map((x, k) => `${x.g !== g ? `<div class="grp">${(g = x.g)}</div>` : ''}<div class="it ${k === sel ? 'on' : ''}" data-k="${k}">${x.g === 'Parts' ? `<span class="mono">${esc(x.t)}</span>` : esc(x.t)}<span class="meta">${esc(x.m || '')}</span></div>`).join('') || '<div class="grp">No results</div>';
    $('#cres').querySelectorAll('.it').forEach((e) => e.onclick = () => run(+e.dataset.k));
  };
  const run = (k) => { const x = list[k]; closeCmdk(); x?.a(); };
  $('#cq').oninput = () => { sel = 0; draw(); };
  $('#cq').onkeydown = (e) => { if (e.key === 'ArrowDown') { sel = Math.min(sel + 1, list.length - 1); draw(); e.preventDefault(); } else if (e.key === 'ArrowUp') { sel = Math.max(sel - 1, 0); draw(); e.preventDefault(); } else if (e.key === 'Enter') run(sel); else if (e.key === 'Escape') closeCmdk(); };
  el.onclick = (e) => { if (e.target === el) closeCmdk(); };
  draw(); $('#cq').focus();
}
const closeCmdk = () => $('#cmdk').classList.remove('on');
document.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#cmdk').classList.contains('on') ? closeCmdk() : openCmdk(); }
  else if (e.key === 'Escape') { if ($('#cmdk').classList.contains('on')) closeCmdk(); else if (st.drawer != null) { st.drawer = null; render(); } }
  else if (st.drawer != null && !/input|select/i.test(e.target.tagName) && (e.key === 'j' || e.key === 'ArrowDown') && st.drawer < st.lines.length - 1) { st.drawer++; render(); }
  else if (st.drawer != null && !/input|select/i.test(e.target.tagName) && (e.key === 'k' || e.key === 'ArrowUp') && st.drawer > 0) { st.drawer--; render(); }
});
$('#scrim').onclick = () => { st.drawer = null; render(); };

// ---------- binding ----------
function bindCommon(root = document) {
  root.querySelectorAll('[data-a]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); const a = b.dataset.a; if (a.startsWith('nav-')) return go(a.slice(4)); ACTIONS[a]?.(b); });
}
function bindBom() {
  $('#modes')?.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { st.mode = b.dataset.m; render(); } });
  $('#needby2')?.addEventListener('change', (e) => { st.needBy = e.target.value || st.needBy; render(); });
  $('#fmax')?.addEventListener('change', (e) => { st.filters.maxUnit = +e.target.value || null; render(); });
  const q = $('#q'); if (q) q.oninput = (e) => { st.q = e.target.value; const pos = e.target.selectionStart; render(); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); };
  document.querySelectorAll('.menu input').forEach((c) => c.onchange = () => { c.checked ? st.filters.off.delete(c.dataset.v) : st.filters.off.add(c.dataset.v); render(); });
  document.querySelectorAll('.dt tbody tr[data-i]').forEach((r) => r.onclick = (e) => { if (e.target.closest('button')) return; st.drawer = +r.dataset.i; render(); });
  document.querySelectorAll('[data-deep]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); deepSearch(st.lines[+b.dataset.deep].mpn); });
}

async function loadRecent() { try { st.recent = await api('/api/boms'); } catch { st.recent = []; } }
async function openBom(id) { history.replaceState(null, '', '?bom=' + id); st.drawer = null; await loadSaved(id); }

async function runSearch(q) {
  st.sq = q.trim(); if (st.sq.length < 2) return; st.sloading = true; st.sres = null; go('search');
  try { st.sres = (await api('/api/search?q=' + encodeURIComponent(st.sq))).results; } catch (e) { st.sres = []; toast('Search failed: ' + e.message); }
  st.sloading = false; if (st.view === 'search') render();
  if (st.sres?.length === 1 || (st.sres?.[0] && norm(st.sres[0].mpn) === norm(st.sq))) openPart(st.sres[0].mpn);
}
async function openPart(mpn) {
  ev('part_viewed', mpn);
  st.pmpn = mpn; st.pdata = null; st.pquote = null; st.pqty = st.pqty || 100; go('part');
  api('/api/part?mpn=' + encodeURIComponent(mpn)).then((d) => { if (st.pmpn === mpn) { st.pdata = d; render(); } }).catch(() => { st.pdata = { part: null, alternatives: [] }; render(); });
  api('/api/quote', { method: 'POST', body: JSON.stringify({ mpn, vendors: ['lcsc', 'digikey', 'mouser', 'element14', 'evelta'] }) }).then((q) => { if (st.pmpn === mpn) { st.pquote = q; render(); } }).catch(() => { st.pquote = { results: [] }; render(); });
}
const norm = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
document.addEventListener('submit', (e) => { const f = e.target.closest('[data-form="search"]'); if (f) { e.preventDefault(); runSearch(f.q.value); } });

const ACTIONS = {
  recok: () => { localStorage.ps_recok = 1; document.getElementById('recnote')?.remove(); },
  openpart: (b) => openPart(b.dataset.mpn),
  addbom: () => {
    const meta = st.pdata?.part || {};
    const line = { mpn: st.pmpn, qty: 1, manufacturer: meta.manufacturer || '', description: meta.description || '', refdes: '', package: '' };
    if (!st.lines.length) { Object.assign(st, { name: 'Quick picks', bomId: null, saved: null, lines: [], quotes: {}, picks: {}, deep: {} }); st.boards = st.pqty; }
    if (st.lines.some((l) => norm(l.mpn) === norm(line.mpn))) { toast('Already in this BOM'); return go('bom'); }
    ev('add_to_bom', line.mpn); st.lines.push(line); if (st.pquote) st.quotes[line.mpn] = st.pquote;
    toast(`Added to ${st.name || 'BOM'}`); go('bom');
  },
  newbom: () => { st.err = ''; st.drawer = null; go('upload'); },
  menu: () => $('#sb').classList.toggle('on'),
  cmdk: () => openCmdk(),
  nav: (b) => go(b.dataset.v),
  openbom: (b) => openBom(b.dataset.id),
  choose: () => $('#file').click(),
  sample: async () => { const t = await fetch('/sample-bom.csv').then((r) => r.text()); readFile(new File([t], 'sample-15-line.csv', { type: 'text/csv' })); },
  home: () => { st.err = ''; go('upload'); },
  fetch: () => fetchAll(),
  cancel: () => { st.cancel = true; },
  order: () => go('order'),
  summary: () => go('order'),
  compare: () => go('bom'),
  close: () => { st.drawer = null; render(); },
  prev: () => { st.drawer--; render(); }, next: () => { st.drawer++; render(); },
  unpick: () => { delete st.picks[st.drawer]; render(); },
  deep: () => deepSearch(st.lines[st.drawer].mpn),
  showall: () => { st.showAll = !st.showAll; render(); },
  fstock: () => { st.filters.stock = !st.filters.stock; render(); },
  fmenu: () => { st.menu = !st.menu; render(); },
  clearf: () => { st.filters = { stock: false, maxUnit: null, off: new Set() }; render(); },
  takedate: (b) => { st.needBy = b.dataset.d; render(); },
  cleardl: () => { st.mode = 'cheapest'; render(); },
  retry: () => fetchAll(true),
  xlsx: () => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(exportRows()), 'Order'); ev('export_excel', st.lines.length); XLSX.writeFile(wb, `partscout-${(st.name || 'bom').replace(/\.\w+$/, '')}.xlsx`); toast('Excel exported'); },
  print: () => window.print(),
  save: async () => {
    try {
      const { id } = await api('/api/boms', { method: 'POST', body: JSON.stringify({ id: st.bomId, name: st.name, lines: st.lines, picks: { ...st.picks, _settings: { boards: st.boards, needBy: st.needBy, mode: st.mode } } }) });
      st.bomId = id; history.replaceState(null, '', '?bom=' + id); st.saved = location.href; navigator.clipboard?.writeText(location.href).catch(() => {}); toast('Saved · link copied'); await loadRecent(); render();
    } catch (e) { toast('Could not save: ' + e.message); }
  },
};
document.addEventListener('click', (e) => { const b = e.target.closest('[data-cart]'); if (b) cartCsv(b.dataset.cart); if (st.menu && !e.target.closest('.menu,[data-a="fmenu"]')) { st.menu = false; render(); } });
$('#file').onchange = (e) => { e.target.files[0] && readFile(e.target.files[0]); e.target.value = ''; };

// ---------- flows ----------
async function readFile(f) {
  st.err = ''; st.name = f.name; st.bomId = null; st.saved = null; st.drawer = null; history.replaceState(null, '', '/');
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
    st.det = detectColumns(st.rows); st.lines = extractLines(st.rows, st.det); ev('bom_uploaded', `${st.lines.length} lines`);
    st.readSteps.forEach((s) => (s[1] = true)); st.readPct = 100; st.quotes = {}; st.picks = {}; st.deep = {};
    go('map');
  } catch (e) { st.err = `Couldn’t read ${f.name}.|${e.message}`; go('upload'); }
}

async function fetchAll(refresh = false) {
  st.fetching = true; st.cancel = false; st.progress = {}; if (!refresh) st.quotes = {}; go('bom');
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
  if (!st.deepOn) return toast('Deep search is turned off');
  if (st.deepMode === 'browser') {
    const d = (st.deep[mpn] ??= {}); if (d.browser?.status === 'running') return;
    d.browser = { status: 'running', elapsed: 0 }; render(); const t0 = Date.now(); const tick = setInterval(() => { d.browser.elapsed = Math.round((Date.now() - t0) / 1000); render(); }, 2000);
    try {
      const r = await api('/api/deep', { method: 'POST', body: JSON.stringify({ mpn }) });
      if (r.status === 'done') { for (const res of r.results) { const k = qte.results.findIndex((x) => x.vendor === res.vendor); if (k >= 0) qte.results[k] = res; else qte.results.push(res); } d.browser = { status: 'done', found: r.results.reduce((a, x) => a + x.offers.length, 0), cached: r.cached }; toast(d.browser.found ? `Deep search found ${d.browser.found} offer${d.browser.found > 1 ? 's' : ''}` : 'Deep search found nothing on Robu'); }
      else d.browser = { status: 'error', note: r.note };
    } catch (e) { d.browser = { status: 'error', note: e.message }; }
    clearInterval(tick); render(); return;
  }
  // Only vendors whose API didn't already answer are worth a browser run.
  const targets = ['digikey', 'mouser', 'element14'].filter((v) => !st.vendors[v]?.enabled);
  if (!targets.length) return toast('Every vendor API already searched this part');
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
  ev('export_cart', groupName(g));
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
