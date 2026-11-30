import { ADAPTERS, VENDORS, norm } from './vendors.js';

const TTL = 24 * 3600 * 1000;
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json' } });

async function quoteVendor(env, vendor, mpn, refresh) {
  const a = ADAPTERS[vendor];
  if (!a.ready(env)) return { vendor, status: 'needs_key', offers: [], note: `Set ${a.keys}` };
  const key = norm(mpn);
  if (!refresh) {
    const row = await env.DB.prepare('SELECT json, fetched_at FROM offers_cache WHERE vendor=? AND mpn=?').bind(vendor, key).first();
    if (row && Date.now() - row.fetched_at < TTL) return { ...JSON.parse(row.json), cached: row.fetched_at };
  }
  let res;
  try {
    const offers = await a.run(mpn, env);
    res = { vendor, status: offers.length ? 'ok' : 'none', offers };
  } catch (e) {
    return { vendor, status: 'error', offers: [], note: String(e.message || e).slice(0, 200) };
  }
  await env.DB.prepare('INSERT OR REPLACE INTO offers_cache (vendor, mpn, fetched_at, json) VALUES (?,?,?,?)').bind(vendor, key, Date.now(), JSON.stringify(res)).run();
  return res;
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;
    try {
      if (p === '/api/vendors') {
        return json({ usdInr: +env.USD_INR || 84.5, vendors: Object.entries(VENDORS).map(([id, v]) => ({ id, ...v, enabled: ADAPTERS[id].ready(env), keys: ADAPTERS[id].keys || null })) });
      }
      if (p === '/api/quote' && req.method === 'POST') {
        const { mpn, vendors, refresh } = await req.json();
        if (!mpn) return json({ error: 'mpn required' }, 400);
        const list = (vendors?.length ? vendors : Object.keys(ADAPTERS)).filter((v) => ADAPTERS[v]);
        const results = await Promise.all(list.map((v) => quoteVendor(env, v, String(mpn).trim(), refresh)));
        return json({ mpn, results });
      }
      if (p === '/api/boms' && req.method === 'POST') {
        const b = await req.json();
        const id = b.id || crypto.randomUUID().slice(0, 8);
        await env.DB.prepare('INSERT OR REPLACE INTO boms (id, name, created_at, lines_json, picks_json) VALUES (?,?,?,?,?)')
          .bind(id, b.name || 'BOM', Date.now(), JSON.stringify(b.lines || []), JSON.stringify(b.picks || {})).run();
        return json({ id });
      }
      if (p === '/api/boms' && req.method === 'GET') {
        const { results } = await env.DB.prepare('SELECT id, name, created_at FROM boms ORDER BY created_at DESC LIMIT 50').all();
        return json(results);
      }
      const m = p.match(/^\/api\/boms\/([\w-]+)$/);
      if (m) {
        const r = await env.DB.prepare('SELECT * FROM boms WHERE id=?').bind(m[1]).first();
        return r ? json({ id: r.id, name: r.name, lines: JSON.parse(r.lines_json), picks: JSON.parse(r.picks_json || '{}') }) : json({ error: 'not found' }, 404);
      }
      if (p.startsWith('/api/')) return json({ error: 'not found' }, 404);
      return env.ASSETS.fetch(req);
    } catch (e) {
      return json({ error: String(e.message || e) }, 500);
    }
  },
};
