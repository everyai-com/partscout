// Vendor adapters. Each returns { vendor, status: 'ok'|'none'|'needs_key'|'error', offers: [], note }
// Offer: { vendor, mpn, manufacturer, description, sku, url, stock, moq, mult, leadDays, currency, priceBreaks:[{qty,price}], gstIncluded, origin }

export const VENDORS = {
  lcsc:      { name: 'LCSC',          origin: 'import', currency: 'USD', shipDays: [6, 10], ship: { cost: 20, freeOver: null } },
  digikey:   { name: 'DigiKey',       origin: 'india',  currency: 'INR', shipDays: [3, 5],  ship: { cost: 1700, freeOver: 4000 } }, // INR DDP; shipping is an estimate
  mouser:    { name: 'Mouser',        origin: 'india',  currency: 'INR', shipDays: [4, 6],  ship: { cost: 1700, freeOver: 4000 } }, // INR DDP; shipping is an estimate
  element14: { name: 'element14',  origin: 'india',  currency: 'INR', shipDays: [4, 7],  ship: { cost: 150, freeOver: 1000 } },
  evelta:    { name: 'Evelta',        origin: 'india',  currency: 'INR', shipDays: [2, 5],  ship: { cost: 99, freeOver: 1500 } },
  octopart:  { name: 'Octopart',      origin: 'import', currency: 'USD', shipDays: [5, 8],  ship: { cost: 25, freeOver: 150 } },
  robu:      { name: 'Robu',          origin: 'india',  currency: 'INR', shipDays: [3, 6],  ship: { cost: 99, freeOver: 999 } },
};

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36';
export const norm = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
const num = (s) => { const n = parseFloat(String(s ?? '').replace(/[^0-9.]/g, '')); return Number.isFinite(n) ? n : null; };

// ---------- LCSC (public endpoints: jlcsearch for lookup, LCSC detail for live price/stock) ----------
async function lcscLookup(mpn) {
  // JLCPCB parts search covers the LCSC catalogue; jlcsearch is the fallback.
  try {
    const r = await fetch('https://jlcpcb.com/api/overseas-pcb-order/v1/shoppingCart/smtGood/selectSmtComponentList', {
      method: 'POST', headers: { 'content-type': 'application/json', 'user-agent': UA },
      body: JSON.stringify({ keyword: mpn, currentPage: 1, pageSize: 10 }),
    });
    const list = (await r.json())?.data?.componentPageInfo?.list || [];
    if (list.length) return list.map((c) => ({ lcsc: String(c.componentCode).replace(/^C/, ''), mfr: c.componentModelEn, description: c.describe || c.componentSpecificationEn || '', stock: c.stockCount, price: '' }));
  } catch { /* fall through */ }
  const r = await fetch(`https://jlcsearch.tscircuit.com/components/list.json?search=${encodeURIComponent(mpn)}`);
  return r.ok ? (await r.json()).components || [] : [];
}

async function lcsc(mpn) {
  const components = await lcscLookup(mpn);
  const want = norm(mpn);
  const hits = components.filter((c) => norm(c.mfr) === want).concat(components.filter((c) => norm(c.mfr) !== want && norm(c.mfr).startsWith(want))).slice(0, 2);
  const offers = [];
  for (const c of hits) {
    const code = `C${c.lcsc}`;
    let o = {
      vendor: 'lcsc', mpn: c.mfr, manufacturer: '', description: c.description, sku: code,
      url: `https://www.lcsc.com/product-detail/${code}.html`, stock: c.stock, moq: 1, mult: 1, leadDays: null,
      currency: 'USD', origin: 'import', gstIncluded: false,
      priceBreaks: String(c.price || '').split(',').map((p) => { const [q, v] = p.split(':'); return { qty: parseInt(q), price: num(v) }; }).filter((b) => b.price),
    };
    try {
      const d = await fetch(`https://wmsc.lcsc.com/ftps/wm/product/detail?productCode=${code}`, { headers: { 'user-agent': UA } });
      const j = d.ok ? await d.json() : null;
      const p = j?.result;
      if (p?.productPriceList?.length) {
        o = { ...o, manufacturer: p.brandNameEn || '', stock: p.stockNumber ?? o.stock, moq: p.minBuyNumber || 1, mult: p.minBuyNumber || 1,
          priceBreaks: p.productPriceList.map((b) => ({ qty: b.ladder, price: b.usdPrice })) };
      }
    } catch { /* keep jlcsearch data */ }
    if (o.priceBreaks.length) offers.push(o);
  }
  return offers;
}

// ---------- TinyFish fetch (for Indian stores without APIs) ----------
// TinyFish is opt-in: it only runs when a key is set AND TINYFISH_ENABLED=true.
export const tinyfishOn = (env) => !!env.TINYFISH_API_KEY && String(env.TINYFISH_ENABLED || '').toLowerCase() === 'true';

// Plain HTML → text, so store pages can be parsed without a scraping service.
export function htmlText(h) {
  return String(h).replace(/<(script|style|noscript)[^>]*>[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#8377;|&#x20b9;/gi, '₹').replace(/&[a-z#0-9]+;/gi, ' ').replace(/\s+/g, ' ');
}

async function tinyFetch(env, url) {
  if (!env.TINYFISH_API_KEY) throw Object.assign(new Error('TINYFISH_API_KEY not set'), { needsKey: true });
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch('https://api.fetch.tinyfish.ai', {
      method: 'POST', headers: { 'X-API-Key': env.TINYFISH_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({ urls: [url] }),
    });
    const j = await r.json().catch(() => ({}));
    const err = j.errors?.[0]?.error || (!r.ok ? `HTTP ${r.status}` : null);
    if (String(err).includes('RATE_LIMIT') || r.status === 429) { await new Promise((s) => setTimeout(s, 1500 * (attempt + 1))); continue; }
    if (err && !j.results?.length) throw new Error(`tinyfish: ${err}`);
    return j.results?.[0]?.text || '';
  }
  throw new Error('tinyfish: rate limited');
}

const SKIP_WORDS = /\b(board|module|kit|breakout|shield|adapter)\b/i;
function relevant(title, mpn) {
  return norm(title).includes(norm(mpn)) && !(SKIP_WORDS.test(title) && !SKIP_WORDS.test(mpn));
}

export function parseEvelta(text, mpn) {
  const out = [];
  const re = /SKU:\s*(\S+)\s+(.+?)\s+(?:\d+\s+reviews?\s+)?(?:MSRP[\s\S]*?)?Now\s+₹\s*([\d,]+(?:\.\d+)?)\s+ex\.\s*GST([\s\S]*?)(?=Quick view|SKU:|$)/g;
  let m;
  while ((m = re.exec(text))) {
    const [, sku, title, price, tail] = m;
    if (!relevant(title, mpn)) continue;
    const days = tail.match(/Delivered in (\d+)\s*-\s*(\d+)\s*Days/i);
    const oos = /out of stock|sold out/i.test(tail);
    out.push({ vendor: 'evelta', mpn, manufacturer: '', description: title.trim(), sku, url: `https://evelta.com/search.php?search_query=${encodeURIComponent(sku)}`,
      stock: oos ? 0 : null, moq: 1, mult: 1, leadDays: days ? +days[2] : null, currency: 'INR', origin: 'india', gstIncluded: false,
      priceBreaks: [{ qty: 1, price: num(price) }] });
  }
  return out.slice(0, 3);
}

export function parseRobu(text, mpn) {
  const lines = text.split('\n').map((l) => l.trim());
  const out = [];
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].startsWith('SKU:')) continue;
    const title = lines[i - 1];
    const before = lines.slice(Math.max(0, i - 3), i - 1).join(' ');
    const priceLine = lines.slice(i + 1, i + 4).find((l) => l.startsWith('₹'));
    if (!priceLine || !relevant(title, mpn)) continue;
    const incl = lines.slice(i + 1, i + 5).some((l) => /Incl\. GST/i.test(l));
    out.push({ vendor: 'robu', mpn, manufacturer: '', description: title, sku: lines[i].slice(4).trim(),
      url: `https://robu.in/?s=${encodeURIComponent(mpn)}&post_type=product`, stock: /out of stock/i.test(before) ? 0 : null,
      moq: 1, mult: 1, leadDays: null, currency: 'INR', origin: 'india', gstIncluded: incl,
      priceBreaks: [{ qty: 1, price: num(priceLine) }] });
  }
  return out.slice(0, 3);
}

// Evelta (BigCommerce) serves search results as plain HTML, no scraper needed.
const evelta = async (mpn) => {
  const r = await fetch(`https://evelta.com/search.php?search_query=${encodeURIComponent(mpn)}`, { headers: { 'user-agent': UA, accept: 'text/html' } });
  if (!r.ok) throw new Error(`evelta ${r.status}`);
  return parseEvelta(htmlText(await r.text()), mpn);
};
const robu = async (mpn, env) => parseRobu(await tinyFetch(env, `https://robu.in/?s=${encodeURIComponent(mpn)}&post_type=product`), mpn);

// ---------- Official APIs (enabled when keys are set) ----------
function needKey(...names) { return (env) => names.every((n) => env[n]); }

let dkToken = null;
export async function digikeyToken(env) {
  if (dkToken && dkToken.exp > Date.now() + 30e3) return dkToken.v;
  const j = await fetch('https://api.digikey.com/v1/oauth2/token', {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: env.DIGIKEY_CLIENT_ID, client_secret: env.DIGIKEY_CLIENT_SECRET, grant_type: 'client_credentials' }),
  }).then((r) => r.json());
  if (!j.access_token) throw new Error(`digikey auth: ${j.error_description || j.error || 'no token'}`);
  dkToken = { v: j.access_token, exp: Date.now() + (j.expires_in || 600) * 1000 };
  return dkToken.v;
}

// DigiKey India (Product Information v4): INR prices, delivered duty paid, so only GST is added.
async function digikey(mpn, env) {
  const r = await fetch('https://api.digikey.com/products/v4/search/keyword', {
    method: 'POST',
    headers: { authorization: `Bearer ${await digikeyToken(env)}`, 'X-DIGIKEY-Client-Id': env.DIGIKEY_CLIENT_ID, 'X-DIGIKEY-Locale-Site': 'IN',
      'X-DIGIKEY-Locale-Currency': 'INR', 'X-DIGIKEY-Locale-Language': 'en', 'content-type': 'application/json' },
    body: JSON.stringify({ Keywords: mpn, Limit: 10 }),
  });
  if (r.status === 401) dkToken = null;
  if (!r.ok) throw new Error(`digikey ${r.status}: ${(await r.text()).slice(0, 120)}`);
  const j = await r.json();
  const cur = j.SearchLocaleUsed?.Currency || 'INR';
  const seen = new Set();
  const prods = [...(j.ExactMatches || []), ...(j.Products || [])].filter((p) => norm(p.ManufacturerProductNumber) === norm(mpn) && !seen.has(p.ProductUrl) && seen.add(p.ProductUrl));
  return prods.slice(0, 2).flatMap((p) => (p.ProductVariations || [])
    .filter((v) => v.StandardPricing?.length && !/marketplace/i.test(v.Supplier?.Name || ''))
    .slice(0, 3).map((v) => ({
      vendor: 'digikey', mpn: p.ManufacturerProductNumber, manufacturer: p.Manufacturer?.Name || '', description: p.Description?.ProductDescription || '',
      sku: v.DigiKeyProductNumber, url: p.ProductUrl, stock: v.QuantityAvailableforPackageType ?? p.QuantityAvailable ?? 0, moq: v.MinimumOrderQuantity || 1, mult: 1,
      leadDays: num(p.ManufacturerLeadWeeks) ? num(p.ManufacturerLeadWeeks) * 7 : null, currency: cur === 'USD' ? 'USD' : 'INR', origin: cur === 'USD' ? 'import' : 'india',
      gstIncluded: false, note: v.PackageType?.Name,
      priceBreaks: v.StandardPricing.map((b) => ({ qty: b.BreakQuantity, price: b.UnitPrice })),
    })));
}

async function mouser(mpn, env) {
  return (await mouserRaw(mpn, env)).filter((o) => o.priceBreaks.length);
}
// Days until stock: next incoming shipment date when out of stock, else the factory lead time.
function mouserLead(p) {
  const next = (p.AvailabilityOnOrder || []).map((o) => Date.parse(o.Date)).filter((d) => d > Date.now()).sort((a, b) => a - b)[0];
  if (next) return Math.ceil((next - Date.now()) / 864e5);
  return num(p.LeadTime) || null;
}
async function mouserRaw(mpn, env) {
  const r = await fetch(`https://api.mouser.com/api/v1/search/partnumber?apiKey=${env.MOUSER_API_KEY}&countryCode=IN`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ SearchByPartRequest: { mouserPartNumber: mpn, partSearchOptions: 'Exact', mouserPaysCustomsAndDuties: true } }),
  });
  if (!r.ok) throw new Error(`mouser ${r.status}`);
  const j = await r.json();
  if (j.Errors?.length) throw new Error(`mouser: ${j.Errors[0].Message || j.Errors[0].Code}`);
  const parts = (j.SearchResults?.Parts || []).filter((p) => norm(p.ManufacturerPartNumber) === norm(mpn));
  return parts.slice(0, 2).map((p) => ({
    vendor: 'mouser', mpn: p.ManufacturerPartNumber, manufacturer: p.Manufacturer, description: p.Description, sku: p.MouserPartNumber,
    url: p.ProductDetailUrl, stock: num(p.AvailabilityInStock) ?? num(String(p.Availability || '').match(/^[\d,]+/)?.[0]) ?? 0, moq: num(p.Min) || 1, mult: num(p.Mult) || 1,
    // Mouser India quotes INR delivered duty paid: only GST is added on top.
    leadDays: mouserLead(p), currency: /INR/i.test(p.PriceBreaks?.[0]?.Currency) ? 'INR' : 'USD',
    origin: /INR/i.test(p.PriceBreaks?.[0]?.Currency) ? 'india' : 'import', gstIncluded: false, note: 'Mouser India, DDP',
    priceBreaks: (p.PriceBreaks || []).map((b) => ({ qty: b.Quantity, price: typeof b.RawPrice === 'number' ? b.RawPrice : num(b.RawPrice ?? b.Price) })).filter((b) => b.price),
    description: [p.Description, p.IsDiscontinued === 'true' || p.IsDiscontinued === true ? 'DISCONTINUED' : '', p.LifecycleStatus].filter(Boolean).join(' · '),
  }));
}

async function element14(mpn, env) {
  const u = new URL('https://api.element14.com/catalog/products');
  u.search = new URLSearchParams({ term: `manuPartNum:${mpn}`, 'storeInfo.id': 'in.element14.com', 'resultsSettings.offset': '0',
    'resultsSettings.numberOfResults': '3', 'resultsSettings.responseGroup': 'large', 'callInfo.responseDataFormat': 'json', 'callInfo.apiKey': env.ELEMENT14_API_KEY }).toString();
  const r = await fetch(u);
  if (!r.ok) throw new Error(`element14 ${r.status}`);
  const j = await r.json();
  if (j.Fault || j.error) throw new Error(`element14: ${JSON.stringify(j.Fault || j.error).slice(0, 120)}`);
  const prods = (j.manufacturerPartNumberSearchReturn?.products || []).filter((p) => norm(p.translatedManufacturerPartNumber) === norm(mpn));
  // INR, ex-GST; element14 India imports from its SG/UK stock, so only GST is added. leastLeadTime applies when out of stock.
  return prods.filter((p) => p.prices?.length).slice(0, 3).map((p) => ({
    vendor: 'element14', mpn: p.translatedManufacturerPartNumber, manufacturer: p.vendorName || p.brandName, description: p.displayName, sku: p.sku,
    url: `https://in.element14.com/search?st=${encodeURIComponent(p.sku)}`, stock: p.stock?.level ?? 0, moq: p.translatedMinimumOrderQuality || 1, mult: p.orderMultiples || 1,
    leadDays: p.stock?.leastLeadTime || null, currency: 'INR', origin: 'india', gstIncluded: false,
    priceBreaks: (p.prices || []).map((b) => ({ qty: b.from, price: b.cost })),
  }));
}

// ---------- Octopart search page (plain TinyFish fetch): per-distributor stock + USD price breaks ----------
// Franchised distributors only; brokers/marketplaces on Octopart are skipped.
const AUTHORISED = /^(Arrow|Avnet|Newark|Future Electronics|Verical|TTI|RS|Allied|TME|Rutronik|Schukat|Chip One Stop|Sager|Master Electronics|Heilind|Bisco|Onlinecomponents|Rochester)/i;
const CUR = /^(USD|EUR|GBP|INR|CNY|JPY|CAD|AUD)$/;
const isNum = (l) => /^[\d,]+(\.\d+)?$/.test(l);
export function parseOctopart(text, mpn) {
  const L = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const want = norm(mpn); const out = [];
  for (let i = 0; i < L.length; i++) {
    if (L[i] !== 'Bulk Pricing') continue;
    // The product header is the nearest line above that looks like the MPN.
    let head = null;
    for (let k = i - 1; k >= Math.max(0, i - 40) && !head; k--) { if (L[k] === 'Specification' || L[k] === 'Talk to Us!') break; if (norm(L[k]) === want) head = L[k]; }
    if (!head) continue;
    const qtys = []; let j = i + 1;
    while (j < L.length && isNum(L[j])) qtys.push(num(L[j++]));
    while (j < L.length && !['Show All', 'Specification', 'Descriptions'].includes(L[j])) {
      if (/^[<>]?\d+[mhdw]$/.test(L[j])) { j++; continue; }
      const name = L[j++];
      if (/^\d$/.test(L[j])) j++;
      const sku = L[j++]; const nums = []; let pkg = '';
      while (j < L.length && !CUR.test(L[j])) { if (isNum(L[j])) nums.push(num(L[j])); else pkg = L[j]; j++; if (nums.length > 3) break; }
      const cur = L[j++]; const prices = [];
      while (j < L.length && isNum(L[j])) prices.push(num(L[j++]));
      if (j < L.length && /^<?\d+[mhdw]$/.test(L[j])) j++;
      if (!CUR.test(cur || '') || !prices.length) continue;
      const cols = qtys.slice(qtys.length - prices.length);
      out.push({ vendor: 'octopart', distributor: name, mpn: head, manufacturer: '', description: pkg ? `Pkg: ${pkg}` : '', sku: sku.replace(/\\_/g, '_'),
        url: `https://octopart.com/search?q=${encodeURIComponent(mpn)}`, stock: nums[0] ?? null, moq: nums[1] || 1, mult: 1, leadDays: null,
        currency: cur === 'USD' ? 'USD' : cur, origin: 'import', gstIncluded: false, via: 'octopart',
        priceBreaks: prices.map((p, k) => ({ qty: cols[k] || 1, price: p })) });
    }
  }
  return out.filter((o) => (o.currency === 'USD' || o.currency === 'INR') && AUTHORISED.test(o.distributor)).slice(0, 8);
}
const octopart = async (mpn, env) => parseOctopart(await tinyFetch(env, `https://octopart.com/search?q=${encodeURIComponent(mpn)}`), mpn);

export const ADAPTERS = {
  lcsc: { run: lcsc, ready: () => true },
  digikey: { run: digikey, ready: needKey('DIGIKEY_CLIENT_ID', 'DIGIKEY_CLIENT_SECRET'), keys: 'DIGIKEY_CLIENT_ID, DIGIKEY_CLIENT_SECRET' },
  mouser: { run: mouser, ready: needKey('MOUSER_API_KEY'), keys: 'MOUSER_API_KEY' },
  element14: { run: element14, ready: needKey('ELEMENT14_API_KEY'), keys: 'ELEMENT14_API_KEY' },
  evelta: { run: evelta, ready: () => true },
  // Robu (Cloudflare challenge) and Octopart (JS-rendered) need TinyFish, which is off unless explicitly enabled.
  octopart: { run: octopart, ready: tinyfishOn, keys: 'TINYFISH_API_KEY + TINYFISH_ENABLED=true' },
  robu: { run: robu, ready: tinyfishOn, keys: 'TINYFISH_API_KEY + TINYFISH_ENABLED=true' },
};

// ---------- TinyFish agent (stealth browser) for sites that block plain fetch ----------
export const AGENT_SITES = {
  mouser: (mpn) => `https://www.mouser.in/c/?q=${encodeURIComponent(mpn)}`,
  digikey: (mpn) => `https://www.digikey.in/en/products/result?keywords=${encodeURIComponent(mpn)}`,
  element14: (mpn) => `https://in.element14.com/search?st=${encodeURIComponent(mpn)}`,
};
const AGENT_SCHEMA = '{"offers":[{"mpn":"","manufacturer":"","description":"","sku":"","url":"","stock":0,"moq":1,"mult":1,"lead_weeks":null,"currency":"INR or USD","price_breaks":[{"qty":1,"price":0}]}]}';

export async function agentStart(env, vendor, mpn) {
  const r = await fetch('https://agent.tinyfish.ai/v1/automation/run-async', {
    method: 'POST', headers: { 'X-API-Key': env.TINYFISH_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ url: AGENT_SITES[vendor](mpn), browser_profile: 'stealth',
      goal: `Find the electronic component with manufacturer part number exactly "${mpn}". If the search lands on a list, open the exact matching product. Read stock, minimum order, order multiple, factory lead time, and every quantity price break. Return only JSON shaped like ${AGENT_SCHEMA}. Prices as plain numbers in the currency shown; the price table is usually under a 'Pricing' section, check each packaging option (Cut Tape first). Use null rather than 0 for anything you cannot read. If not found return {"offers":[]}.` }),
  });
  const j = await r.json();
  if (!j.run_id) throw new Error(j.error?.message || j.error || `agent ${r.status}`);
  return j.run_id;
}

function findJson(x) {
  if (!x) return null;
  if (typeof x === 'object') return x.offers ? x : findJson(x.result || x.output || x.data || JSON.stringify(x));
  const m = String(x).match(/\{[\s\S]*\}/);
  try { const o = JSON.parse(m?.[0] || 'null'); return o?.offers ? o : (o ? findJson(o.result || o.output) : null); } catch { return null; }
}

export async function agentPoll(env, vendor, mpn, runId) {
  const j = await fetch(`https://agent.tinyfish.ai/v1/runs/${runId}`, { headers: { 'X-API-Key': env.TINYFISH_API_KEY } }).then((r) => r.json());
  if (['PENDING', 'RUNNING', 'QUEUED'].includes(j.status)) return { status: 'running', steps: j.steps?.length || 0 };
  if (j.status !== 'COMPLETED') return { status: 'error', note: String(j.error?.message || j.error || j.status).slice(0, 200) };
  const data = findJson(j.result);
  const offers = (data?.offers || []).filter((o) => norm(o.mpn).includes(norm(mpn)) || norm(mpn).includes(norm(o.mpn))).map((o) => ({
    vendor, mpn: o.mpn || mpn, manufacturer: o.manufacturer || '', description: o.description || '', sku: o.sku || '', url: o.url || AGENT_SITES[vendor](mpn),
    stock: num(o.stock), moq: num(o.moq) || 1, mult: num(o.mult) || 1, leadDays: o.lead_weeks ? num(o.lead_weeks) * 7 : null,
    currency: /USD|\$/i.test(o.currency) ? 'USD' : 'INR', origin: VENDORS[vendor].origin, gstIncluded: false, via: 'agent',
    priceBreaks: (o.price_breaks || []).map((b) => ({ qty: num(b.qty) || 1, price: num(b.price) })).filter((b) => b.price),
  }));
  return { status: 'done', offers };
}
