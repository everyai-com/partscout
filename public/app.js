import { detectColumns, extractLines, landed, shippingFor, pickBest } from './cost.js';

const $ = (s) => document.querySelector(s);
const FIELDS = ['mpn', 'qty', 'manufacturer', 'description', 'refdes', 'package'];
const st = { rows: [], det: null, lines: [], quotes: {}, picks: {}, vendors: {}, usdInr: 84.5, open: new Set() };
const inr = (n) => n == null ? '—' : '₹' + n.toLocaleString('en-IN', { maximumFractionDigits: n < 100 ? 2 : 0 });
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

async function init() {
  const v = await fetch('/api/vendors').then((r) => r.json());
  st.usdInr = v.usdInr; $('#fx').textContent = v.usdInr;
  for (const x of v.vendors) st.vendors[x.id] = x;
  $('#vendor-status').innerHTML = 'Vendors: ' + v.vendors.map((x) => `<span class="pill ${x.enabled ? 'ok' : ''}" title="${x.enabled ? '' : 'needs ' + esc(x.keys)}">${esc(x.name)}${x.enabled ? '' : ' (needs key)'}</span>`).join(' ');
  $('#f-vendors').innerHTML = v.vendors.filter((x) => x.enabled).map((x) => `<label class="small"><input type="checkbox" data-v="${x.id}" checked>${esc(x.name)}</label>`).join(' ');
  const id = new URLSearchParams(location.search).get('bom');
  if (id) loadSaved(id);
}

function loadRows(rows) {
  st.rows = rows.filter((r) => r.some((c) => String(c ?? '').trim()));
  st.det = detectColumns(st.rows);
  renderMapping();
  $('#step-map').classList.remove('hidden');
}

$('#file').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  const wb = XLSX.read(await f.arrayBuffer());
  loadRows(XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }));
};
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
    `<p class="muted small">${st.lines.length} lines</p>`;
}

$('#fetch').onclick = async () => {
  $('#fetch').disabled = true;
  let done = 0; const q = [...st.lines.keys()];
  $('#step-results').classList.remove('hidden');
  const worker = async () => { for (let i; (i = q.shift()) !== undefined;) {
    const l = st.lines[i];
    try { st.quotes[l.mpn] = await fetch('/api/quote', { method: 'POST', body: JSON.stringify({ mpn: l.mpn }) }).then((r) => r.json()); }
    catch (e) { st.quotes[l.mpn] = { results: [] }; }
    $('#progress').textContent = `${++done}/${st.lines.length} parts fetched`;
    delete st.picks[i]; render();
  } };
  await Promise.all([worker(), worker(), worker()]);
  $('#fetch').disabled = false;
};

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
  if (st.picks[i] && rows.find((r) => r.key === st.picks[i])) return rows.find((r) => r.key === st.picks[i]);
  const b = pickBest(rows, $('#mode').value, +$('#deadline').value);
  return b;
}

function render() {
  const tb = $('#results tbody'); let h = '';
  st.lines.forEach((l, i) => {
    const q = st.quotes[l.mpn]; const p = q ? pickedRow(i) : null; const rows = q ? offersFor(i) : [];
    const stat = q ? (q.results || []).map((r) => `<span class="pill ${r.status === 'ok' ? 'ok' : r.status === 'error' ? 'bad' : ''}" title="${esc(r.note || '')}">${esc(st.vendors[r.vendor]?.name)}: ${r.status === 'ok' ? r.offers.length : r.status.replace('_', ' ')}</span>`).join(' ') : '<span class="muted">…</span>';
    h += `<tr><td class="toggle" data-i="${i}">${st.open.has(i) ? '▾' : '▸'}</td><td><b>${esc(l.mpn)}</b><div class="muted small">${esc(l.description)}</div></td><td class="num">${need(l)}</td>
      <td>${p ? `${esc(st.vendors[p.o.vendor].name)} <span class="muted small">${esc(p.o.sku)}</span>` : q ? '<span class="pill bad">no offer</span>' : ''}</td>
      <td class="num">${p ? inr(p.cost.unitInr) : ''}</td><td class="num">${p ? inr(p.cost.total) : ''}</td><td class="num">${p ? (p.cost.days ?? '?') : ''}</td><td>${stat}</td></tr>`;
    if (st.open.has(i)) {
      h += `<tr class="offers"><td colspan="8"><table><thead><tr><th></th><th>Vendor</th><th>SKU / item</th><th class="num">Stock</th><th class="num">MOQ</th><th class="num">Order qty</th><th class="num">Unit</th><th class="num">Goods ₹</th><th class="num">Tax ₹</th><th class="num">Landed ₹</th><th class="num">Days</th><th>Breaks</th></tr></thead><tbody>` +
        rows.sort((a, b) => (a.cost?.total ?? 1e12) - (b.cost?.total ?? 1e12)).map((r) => { const c = r.cost; const sel = p && p.key === r.key;
          return `<tr class="${sel ? 'sel' : ''}"><td><input type="radio" name="p${i}" data-i="${i}" data-k="${esc(r.key)}" ${sel ? 'checked' : ''}></td><td>${esc(st.vendors[r.o.vendor].name)}</td>
          <td><a href="${esc(r.o.url)}" target="_blank" rel="noopener">${esc(r.o.sku || 'link')}</a><div class="muted small">${esc((r.o.description || '').slice(0, 70))}</div></td>
          <td class="num">${r.o.stock == null ? '?' : r.o.stock.toLocaleString()}</td><td class="num">${r.o.moq}</td><td class="num">${c?.orderQty ?? ''}</td>
          <td class="num">${c ? (r.o.currency === 'USD' ? '$' + c.unit.toFixed(4) : inr(c.unit)) : ''}</td><td class="num">${inr(c?.base)}</td><td class="num">${inr(c?.tax)}</td><td class="num"><b>${inr(c?.total)}</b></td><td class="num">${c?.days ?? '?'}</td>
          <td class="small muted">${(r.o.priceBreaks || []).map((b) => `${b.qty}+: ${r.o.currency === 'USD' ? '$' : '₹'}${b.price}`).join(' · ')}</td></tr>`; }).join('') +
        (rows.length ? '' : '<tr><td colspan="12" class="muted">No offers match the filters.</td></tr>') + '</tbody></table></td></tr>';
    }
  });
  tb.innerHTML = h;
  tb.querySelectorAll('.toggle').forEach((t) => t.onclick = () => { const i = +t.dataset.i; st.open.has(i) ? st.open.delete(i) : st.open.add(i); render(); });
  tb.querySelectorAll('input[type=radio]').forEach((r) => r.onchange = () => { st.picks[r.dataset.i] = r.dataset.k; render(); });
  renderSummary();
}

function plan() {
  return st.lines.map((l, i) => ({ l, p: st.quotes[l.mpn] ? pickedRow(i) : null }));
}
function renderSummary() {
  const by = {};
  for (const { p } of plan()) if (p) { const v = (by[p.o.vendor] ??= { lines: 0, goods: 0, tax: 0, days: 0 }); v.lines++; v.goods += p.cost.base; v.tax += p.cost.tax; v.days = Math.max(v.days, p.cost.days ?? 0); }
  let tot = 0, days = 0; const missing = plan().filter((x) => !x.p).length;
  const rows = Object.entries(by).map(([id, v]) => { const ship = shippingFor(st.vendors[id], v.goods, st.usdInr); const t = v.goods + v.tax + ship; tot += t; days = Math.max(days, v.days);
    return `<tr><td>${esc(st.vendors[id].name)}</td><td class="num">${v.lines}</td><td class="num">${inr(v.goods)}</td><td class="num">${inr(v.tax)}</td><td class="num">${inr(ship)}</td><td class="num"><b>${inr(t)}</b></td><td class="num">${v.days}</td></tr>`; });
  $('#summary').innerHTML = `<table><thead><tr><th>Vendor</th><th class="num">Lines</th><th class="num">Goods</th><th class="num">Tax/duty</th><th class="num">Shipping</th><th class="num">Total</th><th class="num">Days</th></tr></thead><tbody>${rows.join('')}
    <tr><td><b>All</b></td><td class="num">${st.lines.length - missing}/${st.lines.length}</td><td></td><td></td><td></td><td class="num"><b>${inr(tot)}</b></td><td class="num"><b>${days}</b></td></tr></tbody></table>`;
}

function exportRows() {
  return plan().map(({ l, p }) => ({ MPN: l.mpn, Description: l.description, Refdes: l.refdes, 'Qty needed': need(l), Vendor: p ? st.vendors[p.o.vendor].name : '', SKU: p?.o.sku || '',
    'Order qty': p?.cost.orderQty ?? '', 'Unit (INR)': p ? +p.cost.unitInr.toFixed(4) : '', 'Goods (INR)': p ? +p.cost.base.toFixed(2) : '', 'Tax (INR)': p ? +p.cost.tax.toFixed(2) : '',
    'Landed (INR)': p ? +p.cost.total.toFixed(2) : '', 'Stock': p?.o.stock ?? '', 'Days': p?.cost.days ?? '', Link: p?.o.url || '' }));
}
$('#export-xlsx').onclick = () => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(exportRows()), 'Order'); XLSX.writeFile(wb, 'partscout-order.xlsx'); };
$('#export-csv').onclick = () => { const ws = XLSX.utils.json_to_sheet(exportRows()); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([XLSX.utils.sheet_to_csv(ws)], { type: 'text/csv' })); a.download = 'partscout-order.csv'; a.click(); };
$('#save').onclick = async () => {
  const { id } = await fetch('/api/boms', { method: 'POST', body: JSON.stringify({ id: st.bomId, name: 'BOM', lines: st.lines, picks: st.picks }) }).then((r) => r.json());
  st.bomId = id; history.replaceState(null, '', '?bom=' + id); $('#saved').textContent = 'Saved: ' + location.href;
};
async function loadSaved(id) {
  const b = await fetch('/api/boms/' + id).then((r) => r.json()); if (b.error) return;
  st.bomId = id; st.lines = b.lines; st.picks = b.picks || {};
  $('#step-results').classList.remove('hidden'); render();
  for (const l of st.lines) { st.quotes[l.mpn] = await fetch('/api/quote', { method: 'POST', body: JSON.stringify({ mpn: l.mpn }) }).then((r) => r.json()); render(); }
}
['#mode', '#deadline', '#f-stock', '#f-lead', '#f-cost', '#builds'].forEach((s) => $(s).addEventListener('input', render));
$('#f-vendors').addEventListener('change', render);
$('#autopick').onclick = () => { st.picks = {}; render(); };
init();
