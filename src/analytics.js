// First-party, cookieless analytics: sessions + named events in D1 (queryable by /admin/stats),
// mirrored to Workers Analytics Engine for long-term querying. No Workers AI.
const BOT = /bot|crawl|spider|slurp|curl|wget|python|httpclient|headless|playwright|puppeteer|lighthouse|preview|facebookexternalhit|monitor/i;
export const EVENT_NAMES = new Set(['pageview', 'bom_uploaded', 'part_searched', 'part_viewed', 'deep_search', 'export_excel', 'export_cart', 'share', 'quote', 'add_to_bom']);
const device = (ua) => (/mobile|iphone|android(?!.*tablet)/i.test(ua) ? 'mobile' : /ipad|tablet/i.test(ua) ? 'tablet' : 'desktop');
const host = (r) => { try { return r ? new URL(r).hostname.replace(/^www\./, '') : ''; } catch { return ''; } };

export async function track(env, req, name, { sid = '', detail = '' } = {}) {
  if (!EVENT_NAMES.has(name)) return;
  const ua = req.headers.get('user-agent') || ''; const country = req.cf?.country || ''; const bot = BOT.test(ua) ? 1 : 0;
  try { env.EVENTS?.writeDataPoint({ blobs: [name, country, device(ua), String(detail).slice(0, 96), bot ? 'bot' : 'human'], doubles: [1], indexes: [name] }); } catch { /* AE optional */ }
  await env.DB.prepare('INSERT INTO events (ts, name, sid, country, detail) VALUES (?,?,?,?,?)').bind(Date.now(), name, sid.slice(0, 40), country, String(detail).slice(0, 200)).run();
  if (sid && name !== 'pageview') await env.DB.prepare('UPDATE sessions SET actions = actions + 1, last = ? WHERE sid = ?').bind(Date.now(), sid).run();
}

// POST /api/t  { sid, type: 'start'|'ping'|'event', name?, detail?, ref?, dur? }
export async function collect(env, req, b = {}) {
  const sid = String(b.sid || '').slice(0, 40); if (!sid) return;
  const ua = req.headers.get('user-agent') || ''; const now = Date.now();
  if (b.type === 'start') {
    await env.DB.prepare(`INSERT INTO sessions (sid, started, last, ref, country, device, ua, bot) VALUES (?,?,?,?,?,?,?,?)
      ON CONFLICT(sid) DO UPDATE SET pages = pages + 1, last = excluded.last`).bind(sid, now, now, host(b.ref), req.cf?.country || '', device(ua), ua.slice(0, 160), BOT.test(ua) ? 1 : 0).run();
    await track(env, req, 'pageview', { sid, detail: host(b.ref) });
  } else if (b.type === 'ping') {
    await env.DB.prepare('UPDATE sessions SET last = ?, duration_ms = MAX(duration_ms, ?) WHERE sid = ?').bind(now, Math.min(+b.dur || 0, 6 * 3600e3), sid).run();
  } else if (b.type === 'event') await track(env, req, String(b.name), { sid, detail: b.detail });
}

const safeEq = (a, b) => { a = String(a); b = String(b); if (a.length !== b.length) return false; let x = 0; for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i); return x === 0; };
export function adminAuth(env, req) {
  if (!env.ADMIN_PASSWORD) return false;
  const h = req.headers.get('authorization') || ''; if (!h.startsWith('Basic ')) return false;
  const [, pass] = atob(h.slice(6)).split(':'); return safeEq(pass || '', env.ADMIN_PASSWORD);
}

export async function stats(env, days) {
  const since = Date.now() - days * 864e5; const q = (sql, ...a) => env.DB.prepare(sql).bind(...a).all().then((r) => r.results);
  const [[tot], byDay, refs, countries, devices, actions, bots, tf, recent] = await Promise.all([
    q('SELECT COUNT(*) sessions, SUM(pages) pages, AVG(NULLIF(duration_ms,0)) avg_ms, SUM(bot) bots FROM sessions WHERE started > ?', since),
    q("SELECT date(started/1000,'unixepoch') d, COUNT(*) n FROM sessions WHERE started > ? AND bot = 0 GROUP BY d ORDER BY d", since),
    q("SELECT COALESCE(NULLIF(ref,''),'(direct)') k, COUNT(*) n FROM sessions WHERE started > ? AND bot = 0 GROUP BY k ORDER BY n DESC LIMIT 12", since),
    q("SELECT COALESCE(NULLIF(country,''),'??') k, COUNT(*) n FROM sessions WHERE started > ? AND bot = 0 GROUP BY k ORDER BY n DESC LIMIT 12", since),
    q('SELECT device k, COUNT(*) n FROM sessions WHERE started > ? AND bot = 0 GROUP BY k ORDER BY n DESC', since),
    q("SELECT name k, COUNT(*) n FROM events WHERE ts > ? AND name != 'pageview' GROUP BY k ORDER BY n DESC", since),
    q("SELECT substr(ua,1,60) k, COUNT(*) n FROM sessions WHERE started > ? AND bot = 1 GROUP BY k ORDER BY n DESC LIMIT 8", since),
    q("SELECT COUNT(*) n FROM agent_runs WHERE started_at > ?", since),
    q("SELECT sid, started, duration_ms, ref, country, device, pages, actions FROM sessions WHERE started > ? AND bot = 0 ORDER BY started DESC LIMIT 25", since),
  ]);
  return { days, tot, byDay, refs, countries, devices, actions, bots, deepRuns: tf[0]?.n || 0, recent };
}
