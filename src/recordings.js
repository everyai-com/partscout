// Session recordings: rrweb event chunks → R2 (30-day lifecycle), index in D1, replay under /admin.
const MAX_CHUNK = 512 * 1024, MAX_CHUNKS = 400;

export async function ingest(env, req, sid, seq, body) {
  if (!env.REC || !/^[a-z0-9-]{6,40}$/i.test(sid) || !(seq >= 0 && seq < MAX_CHUNKS) || body.byteLength > MAX_CHUNK) return 400;
  const ua = req.headers.get('user-agent') || '';
  if (/bot|crawl|spider|headless|playwright|puppeteer/i.test(ua)) return 204;
  await env.REC.put(`${sid}/${String(seq).padStart(4, '0')}.json`, body, { httpMetadata: { contentType: 'application/json' } });
  const now = Date.now(); const dev = /mobile|iphone|android/i.test(ua) ? 'mobile' : 'desktop';
  await env.DB.prepare(`INSERT INTO recordings (sid, started, last, chunks, bytes, country, device, ref) VALUES (?,?,?,1,?,?,?,?)
    ON CONFLICT(sid) DO UPDATE SET last = excluded.last, chunks = chunks + 1, bytes = bytes + excluded.bytes`)
    .bind(sid, now, now, body.byteLength, req.cf?.country || '', dev, (req.headers.get('x-ref') || '').slice(0, 80)).run();
  return 204;
}

export async function events(env, sid) {
  const list = await env.REC.list({ prefix: `${sid}/` });
  const parts = await Promise.all(list.objects.sort((a, b) => a.key.localeCompare(b.key)).map((o) => env.REC.get(o.key).then((r) => r?.json()).catch(() => [])));
  return parts.flat();
}

export async function purge(env) {
  await env.DB.prepare('DELETE FROM recordings WHERE started < ?').bind(Date.now() - 30 * 864e5).run();
}

const e = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const dur = (ms) => (ms < 60e3 ? `${Math.round(ms / 1e3)}s` : `${Math.floor(ms / 60e3)}m ${Math.round((ms % 60e3) / 1e3)}s`);
const shell = (title, body) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>
<style>body{margin:0;font:13px/1.5 Inter,system-ui,sans-serif;background:#FAFAFA;color:#111}main{max-width:1200px;margin:0 auto;padding:24px}a{color:#4F46E5}h1{font-size:20px;margin:0 0 4px}.m{color:#71717A}
table{width:100%;border-collapse:collapse;background:#fff;border:1px solid #E8E8EC;border-radius:10px;overflow:hidden}td,th{text-align:left;padding:8px 10px;border-bottom:1px solid #E8E8EC}th{color:#71717A;font-weight:500;background:#F7F7F8}</style></head><body><main>${body}</main></body></html>`;

export async function listPage(env) {
  const { results } = await env.DB.prepare('SELECT * FROM recordings ORDER BY started DESC LIMIT 200').all();
  return shell('PartScout · Recordings', `<h1>Session recordings</h1><div class="m">Last 30 days · inputs masked · <a href="/admin/stats">Stats</a></div><br>
<table><tr><th>Started (UTC)</th><th>Duration</th><th>Country</th><th>Device</th><th>Referrer</th><th>Size</th><th></th></tr>
${results.map((r) => `<tr><td>${new Date(r.started).toISOString().slice(0, 16).replace('T', ' ')}</td><td>${dur(r.last - r.started)}</td><td>${e(r.country)}</td><td>${e(r.device)}</td><td>${e(r.ref || '(direct)')}</td><td>${Math.round(r.bytes / 1024)} KB</td><td><a href="/admin/replay/${e(r.sid)}">Replay →</a></td></tr>`).join('') || '<tr><td colspan="7" class="m">No recordings yet</td></tr>'}</table>`);
}

export function replayPage(sid) {
  return shell('Replay', `<div style="margin-bottom:12px"><a href="/admin/sessions">← All recordings</a> · <span class="m">${e(sid)}</span></div><div id="p"></div>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/rrweb-player@1.0.0-alpha.4/dist/style.css">
<script src="https://cdn.jsdelivr.net/npm/rrweb-player@1.0.0-alpha.4/dist/index.js"></script>
<script>fetch('/admin/replay/${e(sid)}.json').then(r=>r.json()).then(ev=>{if(ev.length<2){document.getElementById('p').textContent='Not enough events to replay.';return}
new rrwebPlayer({target:document.getElementById('p'),props:{events:ev,width:Math.min(1150,innerWidth-48),height:Math.round(Math.min(1150,innerWidth-48)*0.6),autoPlay:false,showController:true}})})</script>`);
}
