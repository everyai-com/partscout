// Shared by the browser UI and node tests: column detection and landed cost.

const SYN = {
  mpn: ['mpn', 'manufacturer part number', 'mfr part', 'mfr part number', 'mfg part', 'part number', 'part no', 'partnumber', 'pn', 'manufacturer pn', 'mfr #', 'mfr. #', 'part #', 'mfr_pn', 'mpn1'],
  qty: ['qty', 'quantity', 'qnty', 'count', 'qty per board', 'qty/board', 'units'],
  manufacturer: ['manufacturer', 'mfr', 'mfg', 'make', 'brand', 'manufacturer name', 'vendor'],
  description: ['description', 'desc', 'part description', 'comment', 'details'],
  refdes: ['designator', 'designators', 'reference', 'references', 'refdes', 'ref des', 'ref', 'reference designator', 'parts'],
  value: ['value', 'val'],
  package: ['package', 'footprint', 'case', 'pkg', 'case/package'],
};
const clean = (s) => String(s ?? '').toLowerCase().replace(/[_\-]+/g, ' ').replace(/\s+/g, ' ').trim();

function scoreHeader(h, field) {
  const c = clean(h);
  if (!c) return 0;
  if (SYN[field].includes(c)) return 3;
  if (SYN[field].some((s) => s.length > 2 && c.includes(s))) return field === 'mpn' && /lcsc|digi|mouser|supplier/.test(c) ? 0 : 1;
  return 0;
}

// rows: array of arrays. Returns { headerRow, map: {field: colIndex} }
export function detectColumns(rows) {
  let best = { headerRow: 0, map: {}, conf: {}, score: -1 };
  for (let r = 0; r < Math.min(rows.length, 15); r++) {
    const map = {}, conf = {}; let score = 0; const used = new Set();
    for (const field of Object.keys(SYN)) {
      let top = { i: -1, s: 0 };
      rows[r].forEach((h, i) => { const s = scoreHeader(h, field); if (s > top.s && !used.has(i)) top = { i, s }; });
      if (top.i >= 0) { map[field] = top.i; conf[field] = top.s === 3 ? 99 : 82; used.add(top.i); score += top.s; }
    }
    if (score > best.score) best = { headerRow: r, map, conf, score };
  }
  // No MPN header? pick the column whose values look most like part numbers.
  if (best.map.mpn === undefined) {
    const body = rows.slice(best.headerRow + 1, best.headerRow + 30);
    const width = Math.max(...rows.map((r) => r.length));
    let top = { i: -1, s: 0 };
    for (let i = 0; i < width; i++) {
      if (Object.values(best.map).includes(i)) continue;
      const s = body.filter((r) => /^[A-Z0-9][A-Z0-9\-_.\/#+]{4,}$/i.test(String(r[i] ?? '').trim()) && /\d/.test(r[i]) && /[A-Z]/i.test(r[i])).length;
      if (s > top.s) top = { i, s };
    }
    if (top.i >= 0) { best.map.mpn = top.i; best.conf.mpn = 70; }
  }
  return best;
}

export function extractLines(rows, { headerRow, map }) {
  const out = [];
  for (const r of rows.slice(headerRow + 1)) {
    const get = (f) => (map[f] === undefined ? '' : String(r[map[f]] ?? '').trim());
    const mpn = get('mpn');
    if (!mpn) continue;
    const refdes = get('refdes');
    let qty = parseFloat(get('qty'));
    if (!Number.isFinite(qty) || qty <= 0) qty = refdes ? refdes.split(/[,\s]+/).filter(Boolean).length : 1;
    out.push({ mpn, qty, manufacturer: get('manufacturer'), description: get('description') || get('value'), refdes, package: get('package') });
  }
  return out;
}

export const TAX = { bcd: 0.10, sws: 0.10, igst: 0.18, gst: 0.18 };

export function unitPriceAt(breaks, qty) {
  const sorted = [...breaks].filter((b) => b.price > 0).sort((a, b) => a.qty - b.qty);
  if (!sorted.length) return null;
  let p = sorted[0].price;
  for (const b of sorted) if (qty >= b.qty) p = b.price;
  return p;
}

// Returns null if the offer can't be priced.
export function landed(offer, needQty, vendorInfo, usdInr, tax = TAX) {
  const first = Math.min(...(offer.priceBreaks || []).filter((b) => b.price > 0).map((b) => b.qty || 1));
  const moq = Math.max(offer.moq || 1, Number.isFinite(first) ? first : 1), mult = offer.mult || 1;
  let orderQty = Math.max(needQty, moq);
  orderQty = Math.ceil(orderQty / mult) * mult;
  const unit = unitPriceAt(offer.priceBreaks || [], orderQty);
  if (unit == null) return null;
  const fx = offer.currency === 'USD' ? usdInr : 1;
  const base = unit * orderQty * fx;
  let taxAmt;
  if (offer.origin === 'import') {
    const bcd = base * tax.bcd, sws = bcd * tax.sws;
    taxAmt = bcd + sws + (base + bcd + sws) * tax.igst;
  } else taxAmt = offer.gstIncluded ? 0 : base * tax.gst;
  const inStock = offer.stock == null ? null : offer.stock >= orderQty;
  const ship = vendorInfo?.shipDays?.[1] ?? 7;
  const days = inStock === false ? (offer.leadDays ? offer.leadDays + ship : null) : (offer.leadDays && inStock == null ? offer.leadDays : ship);
  return { orderQty, unit, unitInr: unit * fx, base, tax: taxAmt, total: base + taxAmt, inStock, days };
}

// Order-level shipping per vendor (in INR), given vendor subtotals in INR.
export function shippingFor(vendorInfo, subtotalInr, usdInr) {
  const fx = vendorInfo.currency === 'USD' ? usdInr : 1;
  const { cost, freeOver } = vendorInfo.ship;
  if (freeOver != null && subtotalInr >= freeOver * fx) return 0;
  return cost * fx;
}

// mode: 'cheapest' | 'fastest' | 'deadline'
export function pickBest(rows, mode, deadlineDays) {
  const ok = rows.filter((r) => r.cost);
  const byCost = (a, b) => a.cost.total - b.cost.total;
  const d = (r) => r.cost.days ?? 999;
  if (mode === 'fastest') return [...ok].sort((a, b) => d(a) - d(b) || byCost(a, b))[0] || null;
  if (mode === 'deadline') {
    const fit = ok.filter((r) => d(r) <= deadlineDays);
    return (fit.length ? fit.sort(byCost) : [...ok].sort((a, b) => d(a) - d(b)))[0] || null;
  }
  return [...ok].sort((a, b) => (a.cost.inStock === false) - (b.cost.inStock === false) || byCost(a, b))[0] || null;
}
