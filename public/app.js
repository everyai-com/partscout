import { detectColumns, extractLines, landed, shippingFor, pickBest } from './cost.js';

const $ = (s) => document.querySelector(s);
const FIELDS = ['mpn', 'qty', 'manufacturer', 'description', 'refdes', 'package'];
const st = { rows: [], det: null, lines: [], quotes: {}, picks: {}, vendors: {}, usdInr: 84.5, open: new Set(), deep: {}, mode: 'cheapest' };
const showErr = (m) => { const e = $('#global-err'); e.textContent = m; e.classList.toggle('hidden', !m); };
const api = async (u, o) => { const r = await fetch(u, o); const j = await r.json().catch(() => ({ error: `HTTP ${r.status}` })); if (!r.ok || j.error) throw new Error(j.error || `HTTP ${r.status}`); return j; };
const inr = (n) => n == null ? '—' : '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: n < 100 ? 2 : 0 });
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function init() {
  let v; try { v = await api('/api/vendors'); } catch (e) { return showErr('Could not reach the PartScout API: ' + e.message); }
  st.usdInr = v.usdInr; $('#fx').textContent = `${v.usdInr} (${v.fxSource})`;
  for (const x of v.vendors) st.vendors[x.id] = x;
  $('#vendor-status').innerHTML = v.vendors.map((x) => `<span class="chip ${x.enabled ? 'ok' : 'warn'}" title="${x.enabled ? 'Live' : 'No API key — deep search via browser agent'}"><i></i>${esc(x.name)}</span>`).join('');
  $('#f-vendors').innerHTML = v.vendors.map((x) => `<label class="small"><input type="checkbox" data-v="${x.id}" checked>${esc(x.name)}</label>`).join(' ');
  const id = new URLSearchParams(location.search).get('bom');
  if (id) loadSaved(id);
}

function loadRows(rows) {
  st.rows = rows.filter((r) => r.some((c) => String(c ?? '').trim()));
  st.det = detectColumns(st.rows);
  renderMapping();
  $('#step-map').classList.remove('hidden');
}

async function loadFile(f) {
  try { showErr(''); const wb = XLSX.read(await f.arrayBuffer()); loadRows(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false })); }
  catch (e) { showErr(`Couldn't read ${f.name}: ${e.message}`); }
}
$('#file').onchange = (e) => e.target.files[0] && loadFile(e.target.files[0]);
const drop = $('#drop');
['dragover', 'dragenter'].forEach((t) => drop.addEventListener(t, (e) => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach((t) => drop.addEventListener(t, () => drop.classList.remove('over')));
drop.addEventListener('drop', (e) => { e.preventDefault(); e.dataTransfer.files[0] && loadFile(e.dataTransfer.files[0]); });
$('#sample').onclick = async () => {
  const wb = XLSX.read(await fetch('/sample-bom.csv').then((r) => r.text()), { type: 'string' });
  loadRows(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '', raw: false }));
};

function renderMapping() {
  const hdr = st.rows[st.det.headerRow] || [];
  const opts = (sel) => `<option value="">—</option>` + hdr.map((h, i) => `<option value="${i}" ${sel === i ? 'selected' : ''}>${esc(h || 'Col ' + (i + 1))}</option>`).join('');
  $('#mapping').innerHTML = `<label>Header row<input type="number" id="hdr" value="${st.det.headerRow + 1}" min="1" style="width:5em"></label>` +
    FIELDS.map((f) => `<label>${f}<select data-f="${f}">${opts(st.det.map[f])}</select></label>`).join('');
  $('#hdr').onchange = (e) => { st.det.headerRow = +e.target.value - 1; renderMapping(); };
  $('#mapping').querySelectorAll('select').forEach((s) => s.onchange = () => { s.value === '' ? delete st.det.map[s.dataset.f] : st.det.map[s.dataset.f] = +s.value; renderPreview(); });
  renderPreview();
}
function renderPreview() {
  st.lines = extractLines(st.rows, st.det);
  $('#preview').innerHTML = `<table><thead><tr><th>#</th>${FIELDS.map((f) => `<th>${f}</th>`).join('')}</tr></thead><tbody>` +
    st.lines.map((l, i) => `<tr><td>${i + 1}</td>${FIELDS.map((f) => `<td>${esc(l[f])}</td>`).join('')}</tr>`).join('') + '</tbody></table>' +
    '';
  $('#progress').textContent = st.lines.length ? `${st.lines.length} lines found` : 'No part numbers found — pick the MPN column above';
  $('#fetch').disabled = !st.lines.length;
}

$('#fetch').onclick = async () => {
  $('#fetch').disabled = true;
  let done = 0; const q = [...st.lines.keys()];
  $('#step-results').classList.remove('hidden');
  const worker = async () => { for (let i; (i = q.shift()) !== undefined;) {
    const l = st.lines[i];
    try { st.quotes[l.mpn] = await api('/api/quote', { method: 'POST', body: JSON.stringify({ mpn: l.mpn }) }); }
    catch (e) { st.quotes[l.mpn] = { results: [{ vendor: 'lcsc', status: 'error', offers: [], note: e.message }] }; }
    ++done; $('#progress').textContent = `${done}/${st.lines.length} parts fetched`; $('#bar').style.width = `${(100 * done) / st.lines.length}%`;
    delete st.picks[i]; render();
  } };
  await Promise.all([worker(), worker(), worker()]);
  $('#fetch').disabled = false;
};

const vname = (o) => o.distributor ? `${o.distributor} · via Octopart` : st.vendors[o.vendor]?.name;
const need = (l) => l.qty * (+$('#builds').value || 1);
function filters() {
  return { stock: $('#f-stock').checked, lead: +$('#f-lead').value || null, cost: +$('#f-cost').value || null,
    vendors: new Set([...document.querySelectorAll('#f-vendors input:checked')].map((x) => x.dataset.v)) };
}
function offersFor(i) {
  const l = st.lines[i]; const f = filters();
  const res = st.quotes[l.mpn]?.results || [];
  const rows = res.flatMap((r) => r.offers.map((o, k) => ({ key: `${r.vendor}:${o.sku || k}`, o, cost: landed(o, need(l), st.vendors[o.vendor], st.usdInr) })));
  return rows.filter((r) => f.vendors.has(r.o.vendor) && (!f.stock || r.cost?.inStock !== false) && (!f.lead || (r.cost?.days ?? 999) <= f.lead) && (!f.cost || (r.cost?.unitInr ?? 0) <= f.cost));
}
function pickedRow(i) {
  const rows = offersFor(i);
  if (st.picks[i]) { const m = rows.find((r) => r.key === st.picks[i]); if (m) return m; }
  return st.auto?.[i] ?? pickBest(rows, st.mode, +$('#deadline').value);
}
// Auto-pick across the whole BOM: per-order shipping makes many small vendors expensive,
// so after a per-line pass, re-pick each line counting shipping only when its vendor isn't already used.
const groupOf = (o) => o.distributor ? `octopart|${o.distributor}` : o.vendor;
function computeAuto() {
  const dl = +$('#deadline').value; const auto = {};
  const cands = st.lines.map((l, i) => (st.quotes[l.mpn] ? offersFor(i).filter((r) => r.cost) : []));
  cands.forEach((rows, i) => { auto[i] = pickBest(rows, st.mode, dl); });
  if (st.mode === 'fastest') return auto;
  for (let pass = 0; pass < 3; pass++) {
    cands.forEach((rows, i) => {
      if (!rows.length) return;
      const used = new Set();
      Object.entries(auto).forEach(([k, r]) => { if (+k === i) return; const m = (st.picks[k] && cands[k].find((x) => x.key === st.picks[k])) || r; if (m) used.add(groupOf(m.o)); });
      const ok = st.mode === 'deadline' && rows.some((r) => (r.cost.days ?? 999) <= dl) ? rows.filter((r) => (r.cost.days ?? 999) <= dl) : rows;
      const score = (r) => r.cost.total + (used.has(groupOf(r.o)) ? 0 : shippingFor(st.vendors[r.o.vendor], r.cost.base, st.usdInr)) + (r.cost.inStock === false ? 1e9 : 0);
      auto[i] = [...ok].sort((a, b) => score(a) - score(b))[0];
    });
  }
  return auto;
}
function render() {
  st.auto = computeAuto();
  const tb = $('#results tbody'); let h = '';
  st.lines.forEach((l, i) => {
    const q = st.quotes[l.mpn]; const p = q ? pickedRow(i) : null; const rows = q ? offersFor(i) : [];
    const dq = st.deep[l.mpn] || {};
    const stat = q ? (q.results || []).filter((r) => r.status !== 'needs_key' || dq[r.vendor]).map((r) => { const d = dq[r.vendor];
      const cls = d?.status === 'running' ? 'run' : r.status === 'ok' ? 'ok' : r.status === 'error' || d?.status === 'error' ? 'bad' : '';
      const label = d?.status === 'running' ? `${st.vendors[r.vendor]?.name} · searching ${d.elapsed || 0}s` : `${st.vendors[r.vendor]?.name}${r.status === 'ok' ? ' · ' + r.offers.length : r.status === 'none' ? ' · –' : r.status === 'needs_key' ? ' · no key' : ' · err'}`;
      return `<span class="chip ${cls}" title="${esc(d?.note || r.note || '')}"><i></i>${esc(label)}</span>`; }).join('') : '<span class="chip run"><i></i>fetching</span>';
    const canDeep = q && (q.results || []).some((r) => r.deep && !dq[r.vendor]);
    h += `<tr class="line" data-i="${i}"><td>${st.open.has(i) ? '▾' : '▸'}</td><td><div class="mpn">${esc(l.mpn)}</div><div class="desc">${esc([l.manufacturer, l.description].filter(Boolean).join(' · '))}</div></td><td class="num">${need(l)}</td>
      <td>${p ? `<span class="vend">${esc(vname(p.o))}</span> <span class="muted small mono">${esc(p.o.sku)}</span>` : q ? `<span class="none">No offer</span>${canDeep ? ` <button class="ghost tiny deep" data-i="${i}">Deep search</button>` : ''}` : ''}</td>
      <td class="num">${p ? inr(p.cost.unitInr) : ''}</td><td class="num"><b>${p ? inr(p.cost.total) : ''}</b></td><td class="num">${p ? (p.cost.days ?? '?') : ''}</td><td><div class="chips">${stat}</div></td></tr>`;
    if (st.open.has(i)) {
      h += `<tr class="offers"><td colspan="8"><table><thead><tr><th></th><th>Vendor</th><th>SKU / item</th><th class="num">Stock</th><th class="num">MOQ</th><th class="num">Order qty</th><th class="num">Unit</th><th class="num">Goods ₹</th><th class="num">Tax ₹</th><th class="num">Landed ₹</th><th class="num">Days</th><th>Breaks</th></tr></thead><tbody>` +
        rows.sort((a, b) => (a.cost?.total ?? 1e12) - (b.cost?.total ?? 1e12)).map((r) => { const c = r.cost; const sel = p && p.key === r.key;
          return `<tr class="${sel ? 'sel' : ''}"><td onclick="event.stopPropagation()"><input type="radio" name="p${i}" data-i="${i}" data-k="${esc(r.key)}" ${sel ? 'checked' : ''}></td><td>${esc(vname(r.o))}</td>
          <td><a href="${esc(r.o.url)}" target="_blank" rel="noopener">${esc(r.o.sku || 'link')}</a><div class="muted small">${esc((r.o.description || '').slice(0, 70))}</div></td>
          <td class="num">${r.o.stock == null ? '?' : r.o.stock.toLocaleString()}</td><td class="num">${r.o.moq}</td><td class="num">${c?.orderQty ?? ''}</td>
          <td class="num">${c ? (r.o.currency === 'USD' ? '$' + c.unit.toFixed(4) : inr(c.unit)) : ''}</td><td class="num">${inr(c?.base)}</td><td class="num">${inr(c?.tax)}</td><td class="num"><b>${inr(c?.total)}</b></td><td class="num">${c?.days ?? '?'}</td>
          <td class="small muted">${(r.o.priceBreaks || []).map((b) => `${b.qty}+: ${r.o.currency === 'USD' ? '$' : '₹'}${b.price}`).join(' · ')}</td></tr>`; }).join('') +
        (rows.length ? '' : '<tr><td colspan="12" class="muted">No offers match the filters.</td></tr>') + '</tbody></table></td></tr>';
    }
  });
  tb.innerHTML = h;
  tb.querySelectorAll('tr.line').forEach((t) => t.onclick = (e) => { if (e.target.closest('button')) return; const i = +t.dataset.i; st.open.has(i) ? st.open.delete(i) : st.open.add(i); render(); });
  tb.querySelectorAll('button.deep').forEach((b) => b.onclick = () => deepSearch(st.lines[+b.dataset.i].mpn));
  tb.querySelectorAll('input[type=radio]').forEach((r) => r.onchange = () => { st.picks[r.dataset.i] = r.dataset.k; render(); });
  renderSummary();
}

function plan() {
  return st.lines.map((l, i) => ({ l, p: st.quotes[l.mpn] ? pickedRow(i) : null }));
}
function renderSummary() {
  const by = {};
  for (const { p } of plan()) if (p) { const gk = p.o.distributor ? `octopart|${p.o.distributor}` : p.o.vendor; const v = (by[gk] ??= { lines: 0, goods: 0, tax: 0, days: 0 }); v.lines++; v.goods += p.cost.base; v.tax += p.cost.tax; v.days = Math.max(v.days, p.cost.days ?? 0); }
  let tot = 0, days = 0; const missing = plan().filter((x) => !x.p).length;
  const rows = Object.entries(by).map(([gk, v]) => { const [id, dist] = gk.split('|'); const ship = shippingFor(st.vendors[id], v.goods, st.usdInr); const t = v.goods + v.tax + ship; tot += t; days = Math.max(days, v.days);
    return `<tr><td>${esc(dist ? dist + ' · via Octopart' : st.vendors[id].name)}</td><td class="num">${v.lines}</td><td class="num">${inr(v.goods)}</td><td class="num">${inr(v.tax)}</td><td class="num">${inr(ship)}</td><td class="num"><b>${inr(t)}</b></td><td class="num">${v.days}</td></tr>`; });
  const covered = st.lines.length - missing;
  $('#stats').innerHTML = [['Landed total', inr(tot)], ['Ready in', days ? `${days} days` : '—'], ['Lines covered', `${covered} / ${st.lines.length}`], ['Vendors', Object.keys(by).length], ['Per board', inr(tot / (+$('#builds').value || 1))]]
    .map(([k, v]) => `<div class="stat"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');
  $('#summary').innerHTML = `<table><thead><tr><th>Vendor</th><th class="num">Lines</th><th class="num">Goods</th><th class="num">Tax/duty</th><th class="num">Shipping</th><th class="num">Total</th><th class="num">Days</th></tr></thead><tbody>${rows.join('')}
    <tr><td><b>All</b></td><td class="num">${st.lines.length - missing}/${st.lines.length}</td><td></td><td></td><td></td><td class="num"><b>${inr(tot)}</b></td><td class="num"><b>${days}</b></td></tr></tbody></table>`;
}

function exportRows() {
  return plan().map(({ l, p }) => ({ MPN: l.mpn, Description: l.description, Refdes: l.refdes, 'Qty needed': need(l), Vendor: p ? vname(p.o) : '', SKU: p?.o.sku || '',
    'Order qty': p?.cost.orderQty ?? '', 'Unit (INR)': p ? +p.cost.unitInr.toFixed(4) : '', 'Goods (INR)': p ? +p.cost.base.toFixed(2) : '', 'Tax (INR)': p ? +p.cost.tax.toFixed(2) : '',
    'Landed (INR)': p ? +p.cost.total.toFixed(2) : '', 'Stock': p?.o.stock ?? '', 'Days': p?.cost.days ?? '', Link: p?.o.url || '' }));
}
$('#export-xlsx').onclick = () => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(exportRows()), 'Order'); XLSX.writeFile(wb, 'partscout-order.xlsx'); };
$('#export-csv').onclick = () => { const ws = XLSX.utils.json_to_sheet(exportRows()); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([XLSX.utils.sheet_to_csv(ws)], { type: 'text/csv' })); a.download = 'partscout-order.csv'; a.click(); };
$('#save').onclick = async () => {
  const { id } = await api('/api/boms', { method: 'POST', body: JSON.stringify({ id: st.bomId, name: 'BOM', lines: st.lines, picks: st.picks }) });
  st.bomId = id; history.replaceState(null, '', '?bom=' + id); $('#saved').textContent = 'Saved: ' + location.href;
};
async function loadSaved(id) {
  let b; try { b = await api('/api/boms/' + id); } catch (e) { return showErr('Saved BOM not found'); }
  st.bomId = id; st.lines = b.lines; st.picks = b.picks || {};
  $('#step-results').classList.remove('hidden'); render();
  for (const l of st.lines) { try { st.quotes[l.mpn] = await api('/api/quote', { method: 'POST', body: JSON.stringify({ mpn: l.mpn }) }); } catch { st.quotes[l.mpn] = { results: [] }; } render(); }
}
$('#mode').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; st.mode = b.dataset.m; $('#mode').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); render(); };

async function deepSearch(mpn) {
  const q = st.quotes[mpn]; if (!q) return;
  const targets = q.results.filter((r) => r.deep && r.status === 'needs_key').map((r) => r.vendor);
  const d = (st.deep[mpn] ??= {});
  await Promise.all(targets.map(async (vendor) => {
    if (d[vendor]?.status === 'running') return;
    d[vendor] = { status: 'running', elapsed: 0 }; render();
    try {
      let r = await api('/api/deep', { method: 'POST', body: JSON.stringify({ vendor, mpn }) });
      while (r.status === 'running') { d[vendor] = r; render(); await new Promise((s) => setTimeout(s, 8000)); r = await api(`/api/deep?vendor=${vendor}&mpn=${encodeURIComponent(mpn)}`); }
      if (r.status === 'done') { const i = q.results.findIndex((x) => x.vendor === vendor); q.results[i] = r.result; d[vendor] = { status: 'done' }; }
      else d[vendor] = { status: 'error', note: r.note || 'Agent run failed' };
    } catch (e) { d[vendor] = { status: 'error', note: e.message }; }
    render();
  }));
}
$('#deep-all').onclick = () => { const miss = plan().filter((x) => !x.p).map((x) => x.l.mpn);
  // at most 2 parts at a time (each runs up to 3 vendor agents)
  const queue = [...miss]; const w = async () => { for (let m; (m = queue.shift());) await deepSearch(m); }; w(); w(); };
['#deadline', '#f-stock', '#f-lead', '#f-cost', '#builds'].forEach((s) => $(s).addEventListener('input', render));
$('#f-vendors').addEventListener('change', render);
$('#autopick').onclick = () => { st.picks = {}; render(); };
init();
