// Quick part search (no BOM): keyword → candidate parts, and part → lifecycle, datasheet, specs, alternatives.
// Uses key-based vendors only (DigiKey, Mouser, element14) plus LCSC's public catalogue. No TinyFish.
import { digikeyToken, norm } from './vendors.js';

const LIFE = (s) => {
  const t = String(s || '').toLowerCase();
  if (!t || /active|new product|in production/.test(t)) return t ? 'Active' : null;
  if (/not (recommended )?for new design|nrnd/.test(t)) return 'NRND';
  if (/last time buy|ltb|end of life|eol/.test(t)) return 'Last time buy';
  if (/obsolete|discontinued/.test(t)) return 'Obsolete';
  return s;
};
const dkHeaders = async (env) => ({ authorization: `Bearer ${await digikeyToken(env)}`, 'X-DIGIKEY-Client-Id': env.DIGIKEY_CLIENT_ID, 'X-DIGIKEY-Locale-Site': 'IN', 'X-DIGIKEY-Locale-Currency': 'INR', 'X-DIGIKEY-Locale-Language': 'en', 'content-type': 'application/json' });

async function dkSearch(q, env, limit = 20) {
  if (!env.DIGIKEY_CLIENT_ID) return [];
  const r = await fetch('https://api.digikey.com/products/v4/search/keyword', { method: 'POST', headers: await dkHeaders(env), body: JSON.stringify({ Keywords: q, Limit: limit }) });
  if (!r.ok) return [];
  const j = await r.json();
  return [...(j.ExactMatches || []), ...(j.Products || [])].map((p) => ({
    mpn: p.ManufacturerProductNumber, manufacturer: p.Manufacturer?.Name || '', description: p.Description?.DetailedDescription || p.Description?.ProductDescription || '',
    lifecycle: LIFE(p.ProductStatus?.Status), datasheet: p.DatasheetUrl || '', photo: p.PhotoUrl || '', category: p.Category?.Name || '', stock: p.QuantityAvailable ?? null,
    params: (p.Parameters || []).filter((x) => x.ValueText && x.ValueText !== '-').slice(0, 14).map((x) => [x.ParameterText, x.ValueText]), src: 'DigiKey', url: p.ProductUrl,
  }));
}

async function mouserSearch(q, env, limit = 20) {
  if (!env.MOUSER_API_KEY) return [];
  const r = await fetch(`https://api.mouser.com/api/v1/search/keyword?apiKey=${env.MOUSER_API_KEY}&countryCode=IN`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ SearchByKeywordRequest: { keyword: q, records: limit, startingRecord: 0, searchOptions: 'InStock' } }),
  });
  if (!r.ok) return [];
  return ((await r.json()).SearchResults?.Parts || []).map((p) => ({
    mpn: p.ManufacturerPartNumber, manufacturer: p.Manufacturer || '', description: p.Description || '', lifecycle: LIFE(p.LifecycleStatus || (String(p.IsDiscontinued) === 'true' ? 'Discontinued' : '')),
    datasheet: p.DataSheetUrl || '', photo: p.ImagePath || '', category: p.Category || '', stock: parseInt(p.AvailabilityInStock) || null, params: [], src: 'Mouser', url: p.ProductDetailUrl,
    replacement: p.SuggestedReplacement || '',
  }));
}

async function e14Search(q, env, limit = 15) {
  if (!env.ELEMENT14_API_KEY) return [];
  const u = new URL('https://api.element14.com/catalog/products');
  u.search = new URLSearchParams({ term: `any:${q}`, 'storeInfo.id': 'in.element14.com', 'resultsSettings.offset': '0', 'resultsSettings.numberOfResults': String(limit),
    'resultsSettings.responseGroup': 'large', 'callInfo.responseDataFormat': 'json', 'callInfo.apiKey': env.ELEMENT14_API_KEY }).toString();
  const r = await fetch(u); if (!r.ok) return [];
  return ((await r.json()).keywordSearchReturn?.products || []).map((p) => ({
    mpn: p.translatedManufacturerPartNumber, manufacturer: p.vendorName || p.brandName || '', description: p.displayName || '', lifecycle: p.productStatus === 'STOCKED' ? 'Active' : LIFE(p.productStatus),
    datasheet: p.datasheets?.[0]?.url || '', photo: '', category: '', stock: p.stock?.level ?? null, params: (p.attributes || []).slice(0, 10).map((a) => [a.attributeLabel, `${a.attributeValue}${a.attributeUnit ? ' ' + a.attributeUnit : ''}`]), src: 'element14',
  }));
}

async function lcscSearch(q, limit = 15) {
  try {
    const r = await fetch(`https://jlcsearch.tscircuit.com/components/list.json?search=${encodeURIComponent(q)}`);
    return ((await r.json()).components || []).slice(0, limit).map((c) => ({ mpn: c.mfr, manufacturer: '', description: c.description, lifecycle: null, datasheet: '', photo: '', category: c.subcategory || '', stock: c.stock, params: c.package ? [['Package', c.package]] : [], src: 'LCSC' }));
  } catch { return []; }
}

// Merge candidates from all sources by normalised MPN; richer fields win.
function merge(lists) {
  const by = new Map();
  for (const list of lists) for (const p of list) {
    if (!p.mpn) continue; const k = norm(p.mpn); const cur = by.get(k);
    if (!cur) { by.set(k, { ...p, sources: [p.src], stockTotal: p.stock || 0 }); continue; }
    for (const f of ['manufacturer', 'description', 'lifecycle', 'datasheet', 'photo', 'category', 'replacement']) if (!cur[f] && p[f]) cur[f] = p[f];
    if (p.params?.length > (cur.params?.length || 0)) cur.params = p.params;
    if (!cur.sources.includes(p.src)) cur.sources.push(p.src); cur.stockTotal += p.stock || 0;
  }
  return [...by.values()];
}

export async function searchParts(q, env) {
  const lists = await Promise.all([dkSearch(q, env).catch(() => []), mouserSearch(q, env).catch(() => []), e14Search(q, env).catch(() => []), lcscSearch(q)]);
  const all = merge(lists); const nq = norm(q);
  const score = (p) => (norm(p.mpn) === nq ? 1000 : norm(p.mpn).startsWith(nq) ? 500 : 0) + p.sources.length * 50 + Math.log10(1 + p.stockTotal) * 5 - (p.lifecycle && p.lifecycle !== 'Active' ? 40 : 0);
  return all.sort((a, b) => score(b) - score(a)).slice(0, 30);
}

async function dkSubstitutes(mpn, env) {
  if (!env.DIGIKEY_CLIENT_ID) return [];
  const r = await fetch(`https://api.digikey.com/products/v4/search/${encodeURIComponent(mpn)}/substitutions`, { headers: await dkHeaders(env) });
  if (!r.ok) return [];
  const j = await r.json();
  return (j.ProductSubstitutes || []).slice(0, 10).map((s) => ({ mpn: s.ManufacturerProductNumber, manufacturer: s.Manufacturer?.Name || '', type: s.SubstituteType || 'Substitute', description: s.Description?.ProductDescription || s.Description || '', stock: s.QuantityAvailable ?? null, src: 'DigiKey' }));
}

export async function partInfo(mpn, env) {
  const [found, subs] = await Promise.all([searchParts(mpn, env), dkSubstitutes(mpn, env).catch(() => [])]);
  const me = found.find((p) => norm(p.mpn) === norm(mpn)) || null;
  const alts = [...subs];
  if (me?.replacement && !alts.some((a) => norm(a.mpn) === norm(me.replacement))) alts.unshift({ mpn: me.replacement, manufacturer: me.manufacturer, type: 'Suggested replacement (Mouser)', src: 'Mouser' });
  return { part: me, alternatives: alts };
}
