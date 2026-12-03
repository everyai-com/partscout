import { searchParts, partInfo } from './search.js';
import { collect, track, adminAuth, stats } from './analytics.js';
import { browserDeep, BROWSER_SITES } from './browser.js';
import { adminPage } from './admin.js';
import { ingest, events as recEvents, listPage, replayPage, purge } from './recordings.js';
import { ADAPTERS, VENDORS, AGENT_SITES, agentStart, agentPoll, norm, tinyfishOn } from './vendors.js';

const TTL = 24 * 3600 * 1000;
const json = (d, s = 200) => new Response(JSON.stringify(d), { status: s, headers: { 'content-type': 'application/json' } });

async function quoteVendor(env, vendor, mpn, refresh) {
  const a = ADAPTERS[vendor];
  const key = norm(mpn);
  const row = await env.DB.prepare('SELECT json, fetched_at FROM offers_cache WHERE vendor=? AND mpn=?').bind(vendor, key).first();
  const fresh = row && Date.now() - row.fetched_at < TTL;
  if (!a.ready(env)) {
    // No API key: serve what a browser-agent deep search found, else say how to get data.
    if (fresh) return { ...JSON.parse(row.json), cached: row.fetched_at };
    return { vendor, status: 'off', offers: [], note: `Off (needs ${a.keys})` };
  }
  if (!refresh && fresh) return { ...JSON.parse(row.json), cached: row.fetched_at };
  let res;
  try {
    const offers = await a.run(mpn, env);
    res = { vendor, status: offers.length ? 'ok' : 'none', offers };
  } catch (e) {
    const note = String(e.message || e).slice(0, 200);
    // A revoked/invalid scraping key is a configuration state, not an outage: mark the vendor off quietly.
    if (/HTTP 40[13]|unauthori[sz]ed|forbidden/i.test(note)) return { vendor, status: 'off', offers: [], note: 'Off (key rejected)' };
    // Vendor down: fall back to the last cached prices, however old, and say so.
    if (row) return { ...JSON.parse(row.json), status: 'error', stale: row.fetched_at, note };
    return { vendor, status: 'error', offers: [], note };
  }
  await env.DB.prepare('INSERT OR REPLACE INTO offers_cache (vendor, mpn, fetched_at, json) VALUES (?,?,?,?)').bind(vendor, key, Date.now(), JSON.stringify(res)).run();
  return res;
}

let fxCache = null, fxSource = 'fixed';
async function fxRate(env) {
  if (fxCache && Date.now() - fxCache.at < 3600e3) return fxCache.v;
  try {
    const j = await fetch('https://open.er-api.com/v6/latest/USD', { cf: { cacheTtl: 3600 } }).then((r) => r.json());
    if (j?.rates?.INR) { fxCache = { v: +j.rates.INR.toFixed(2), at: Date.now() }; fxSource = 'live (open.er-api.com)'; return fxCache.v; }
  } catch { /* fall back */ }
  fxSource = 'fixed'; return +env.USD_INR || 84.5;
}

// Keys may come from Worker secrets or from the account Secrets Store bindings.
async function withStoreKeys(env) {
  const env2 = { ...env };
  for (const [name, binding] of [['MOUSER_API_KEY', 'MOUSER_KEY_STORE'], ['ELEMENT14_API_KEY', 'ELEMENT14_KEY_STORE'], ['DIGIKEY_CLIENT_ID', 'DIGIKEY_ID_STORE'], ['DIGIKEY_CLIENT_SECRET', 'DIGIKEY_SECRET_STORE']]) {
    if (!env2[name] && env[binding]) { try { env2[name] = await env[binding].get(); } catch { /* binding unavailable */ } }
  }
  return env2;
}

export default {
  async fetch(req, rawEnv, ctx) {
    const env = await withStoreKeys(rawEnv);
    const url = new URL(req.url);
    const p = url.pathname;
    try {
      if (p === '/api/vendors') {
        return json({ usdInr: await fxRate(env), fxSource: fxSource, deep: tinyfishOn(env) || !!env.BROWSER, deepMode: tinyfishOn(env) ? 'agent' : env.BROWSER ? 'browser' : null, vendors: Object.entries(VENDORS).map(([id, v]) => ({ id, ...v, enabled: ADAPTERS[id].ready(env), keys: ADAPTERS[id].keys || null })) });
      }
      if (p === '/api/t' && req.method === 'POST') { const body = await req.json().catch(() => ({})); ctx.waitUntil(collect(env, req, body).catch((e) => console.log('collect', e.message))); return new Response(null, { status: 204 }); }
      const rm = p.match(/^\/api\/rec\/([\w-]+)\/(\d+)$/);
      if (rm && req.method === 'POST') return new Response(null, { status: await ingest(env, req, rm[1], +rm[2], await req.arrayBuffer()) });
      if (p.startsWith('/admin/sessions') || p.startsWith('/admin/replay/')) {
        if (!adminAuth(env, req)) return new Response('Authentication required', { status: 401, headers: { 'www-authenticate': 'Basic realm="PartScout admin"' } });
        const html = (h) => new Response(h, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
        if (p === '/admin/sessions') { ctx.waitUntil(purge(env)); return html(await listPage(env)); }
        const sid = p.slice('/admin/replay/'.length);
        return sid.endsWith('.json') ? json(await recEvents(env, sid.slice(0, -5))) : html(replayPage(sid));
      }
      if (p === '/admin/stats' || p === '/admin/stats.json') {
        if (!adminAuth(env, req)) return new Response('Authentication required', { status: 401, headers: { 'www-authenticate': 'Basic realm="PartScout admin"' } });
        const data = await stats(env, Math.min(90, +url.searchParams.get('days') || 7));
        return p.endsWith('.json') ? json(data) : new Response(adminPage(data), { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
      }
      if (p === '/api/search') {
        const q = (url.searchParams.get('q') || '').trim().slice(0, 80);
        if (q.length < 2) return json({ results: [] });
        const ck = `search:${q.toLowerCase()}`;
        const row = await env.DB.prepare('SELECT json, fetched_at FROM offers_cache WHERE vendor=? AND mpn=?').bind('_search', ck).first();
        if (row && Date.now() - row.fetched_at < 6 * 3600e3) return json(JSON.parse(row.json));
        ctx.waitUntil(track(env, req, 'part_searched', { detail: q }).catch(() => {}));
        const res = { q, results: await searchParts(q, env) };
        await env.DB.prepare('INSERT OR REPLACE INTO offers_cache (vendor, mpn, fetched_at, json) VALUES (?,?,?,?)').bind('_search', ck, Date.now(), JSON.stringify(res)).run();
        return json(res);
      }
      if (p === '/api/part') {
        const mpn = (url.searchParams.get('mpn') || '').trim().slice(0, 80);
        if (!mpn) return json({ error: 'mpn required' }, 400);
        const ck = `part:${norm(mpn)}`;
        const row = await env.DB.prepare('SELECT json, fetched_at FROM offers_cache WHERE vendor=? AND mpn=?').bind('_part', ck).first();
        if (row && Date.now() - row.fetched_at < TTL) return json(JSON.parse(row.json));
        const res = await partInfo(mpn, env);
        await env.DB.prepare('INSERT OR REPLACE INTO offers_cache (vendor, mpn, fetched_at, json) VALUES (?,?,?,?)').bind('_part', ck, Date.now(), JSON.stringify(res)).run();
        return json(res);
      }
      if (p === '/api/quote' && req.method === 'POST') {
        const { mpn, vendors, refresh } = await req.json();
        if (!mpn) return json({ error: 'mpn required' }, 400);
        const list = (vendors?.length ? vendors : Object.keys(ADAPTERS)).filter((v) => ADAPTERS[v]);
        const results = await Promise.all(list.map((v) => quoteVendor(env, v, String(mpn).trim(), refresh)));
        return json({ mpn, results });
      }
      if (p === '/api/deep' && env.BROWSER && !tinyfishOn(env)) {
        // Browser Rendering deep search: one click = Robu + Octopart pages for one MPN.
        if (req.method !== 'POST') return json({ error: 'POST only' }, 405);
        const mpn = String((await req.json().catch(() => ({}))).mpn || '').trim().slice(0, 80);
        if (!mpn) return json({ error: 'mpn required' }, 400);
        const key = norm(mpn); const vendors = Object.keys(BROWSER_SITES);
        const hits = await Promise.all(vendors.map((v) => env.DB.prepare('SELECT json, fetched_at FROM offers_cache WHERE vendor=? AND mpn=?').bind(v, key).first()));
        if (hits.every((h) => h && Date.now() - h.fetched_at < TTL && JSON.parse(h.json).via === 'browser')) return json({ status: 'done', cached: true, results: hits.map((h) => JSON.parse(h.json)) });
        const cap = +env.DEEP_DAILY_CAP || 30;
        const used = (await env.DB.prepare("SELECT COUNT(*) n FROM agent_runs WHERE vendor='browser' AND started_at > ?").bind(Date.now() - 864e5).first()).n;
        if (used >= cap) return json({ status: 'error', note: `Daily deep-search limit reached (${cap}/day). Try tomorrow.` });
        await env.DB.prepare('INSERT OR REPLACE INTO agent_runs VALUES (?,?,?,?,?,?)').bind('browser', key, 'br-' + Date.now(), Date.now(), 'running', null).run();
        ctx.waitUntil(track(env, req, 'deep_search', { detail: mpn }).catch(() => {}));
        let results;
        try { results = await browserDeep(env, mpn); }
        catch (e) { await env.DB.prepare("UPDATE agent_runs SET status='error', note=? WHERE vendor='browser' AND mpn=?").bind(String(e.message).slice(0, 200), key).run(); return json({ status: 'error', note: 'Browser unavailable: ' + String(e.message).slice(0, 120) }); }
        for (const r of results) if (r.status !== 'error') await env.DB.prepare('INSERT OR REPLACE INTO offers_cache (vendor, mpn, fetched_at, json) VALUES (?,?,?,?)').bind(r.vendor, key, Date.now(), JSON.stringify(r)).run();
        await env.DB.prepare("UPDATE agent_runs SET status='done' WHERE vendor='browser' AND mpn=?").bind(key).run();
        return json({ status: 'done', results });
      }
      if (p === '/api/deep') {
        // Browser-agent search for vendors without API keys. POST starts (or reuses) a run, GET polls it.
        const q = req.method === 'POST' ? await req.json() : Object.fromEntries(url.searchParams);
        const vendor = q.vendor, mpn = String(q.mpn || '').trim();
        if (!AGENT_SITES[vendor] || !mpn) return json({ error: 'vendor and mpn required' }, 400);
        if (!tinyfishOn(env)) return json({ status: 'off', note: 'Deep search is turned off' });
        const key = norm(mpn);
        // Cache first: a deep result from the last 24h is reused, never re-run.
        const hit = await env.DB.prepare('SELECT json, fetched_at FROM offers_cache WHERE vendor=? AND mpn=?').bind(vendor, key).first();
        if (hit && Date.now() - hit.fetched_at < TTL && JSON.parse(hit.json).via === 'agent') return json({ status: 'done', result: JSON.parse(hit.json), cached: true });
        let run = await env.DB.prepare('SELECT * FROM agent_runs WHERE vendor=? AND mpn=?').bind(vendor, key).first();
        if (req.method === 'POST' && (!run || run.status === 'error' || (run.status === 'running' && Date.now() - run.started_at > 15 * 60e3))) {
          // Daily cap on browser-agent runs across all users.
          const cap = +env.DEEP_DAILY_CAP || 20;
          const used = (await env.DB.prepare('SELECT COUNT(*) n FROM agent_runs WHERE started_at > ?').bind(Date.now() - 864e5).first()).n;
          if (used >= cap) return json({ status: 'error', note: `Daily deep-search limit reached (${cap}/day). Try tomorrow.` });
          ctx.waitUntil(track(env, req, 'deep_search', { detail: `${vendor}:${mpn}` }).catch(() => {}));
          const runId = await agentStart(env, vendor, mpn);
          await env.DB.prepare('INSERT OR REPLACE INTO agent_runs VALUES (?,?,?,?,?,?)').bind(vendor, key, runId, Date.now(), 'running', null).run();
          run = { run_id: runId, status: 'running', started_at: Date.now() };
        }
        if (!run) return json({ status: 'idle' });
        if (run.status !== 'running') return json({ status: run.status, note: run.note });
        const r = await agentPoll(env, vendor, mpn, run.run_id);
        if (r.status === 'running') return json({ ...r, elapsed: Math.round((Date.now() - run.started_at) / 1000) });
        const res = r.status === 'done' ? { vendor, status: r.offers.length ? 'ok' : 'none', offers: r.offers, via: 'agent' } : null;
        if (res) await env.DB.prepare('INSERT OR REPLACE INTO offers_cache (vendor, mpn, fetched_at, json) VALUES (?,?,?,?)').bind(vendor, key, Date.now(), JSON.stringify(res)).run();
        await env.DB.prepare('UPDATE agent_runs SET status=?, note=? WHERE vendor=? AND mpn=?').bind(res ? 'done' : 'error', r.note || null, vendor, key).run();
        return json(res ? { status: 'done', result: res } : r);
      }
      if (p === '/api/boms' && req.method === 'POST') {
        const b = await req.json();
        const id = b.id || crypto.randomUUID().slice(0, 8);
        ctx.waitUntil(track(env, req, 'share', { detail: `${id} ${(b.lines || []).length} lines` }).catch(() => {}));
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
