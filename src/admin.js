const e = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const bars = (rows) => { const mx = Math.max(1, ...rows.map((r) => r.n)); return rows.map((r) => `<div class="b"><span>${e(r.k)}</span><i style="width:${(100 * r.n) / mx}%"></i><b>${r.n}</b></div>`).join('') || '<p class="m">No data yet</p>'; };
const dur = (ms) => (!ms ? '—' : ms < 60e3 ? `${Math.round(ms / 1e3)}s` : `${Math.floor(ms / 60e3)}m ${Math.round((ms % 60e3) / 1e3)}s`);
export function adminPage(d) {
  const t = d.tot || {};
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PartScout · Stats</title><meta name="robots" content="noindex">
<style>body{margin:0;font:13px/1.5 Inter,system-ui,sans-serif;background:#FAFAFA;color:#111}main{max-width:1100px;margin:0 auto;padding:24px}h1{font-size:20px;margin:0 0 4px}.m{color:#71717A}
.k{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;margin:16px 0}.c{background:#fff;border:1px solid #E8E8EC;border-radius:10px;padding:14px 16px}.c .v{font-size:22px;font-weight:600}
.g{display:grid;grid-template-columns:1fr 1fr;gap:12px}.c h3{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#71717A;margin:0 0 10px}
.b{display:grid;grid-template-columns:140px 1fr 50px;gap:8px;align-items:center;padding:3px 0}.b span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.b i{height:8px;background:#4F46E5;border-radius:4px;display:block}.b b{text-align:right;font-weight:500}
table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:6px 8px;border-bottom:1px solid #E8E8EC;font-size:12.5px}th{color:#71717A;font-weight:500}a{color:#4F46E5}
nav a{margin-right:10px}@media(max-width:800px){.k{grid-template-columns:1fr 1fr}.g{grid-template-columns:1fr}}</style></head><body><main>
<h1>PartScout · Stats</h1><div class="m">Last ${d.days} days · humans only unless noted · <nav style="display:inline">${[1, 7, 30, 90].map((n) => `<a href="?days=${n}">${n}d</a>`).join('')}<a href="/admin/sessions">Session replays</a><a href="https://dash.cloudflare.com/a54b12fe3ef06df16ff0041d79c18fc0/web-analytics/overview?siteTag~in=0efc840879934d51bb97968de574ab6c" target="_blank">Cloudflare Web Analytics ↗</a></nav></div>
<div class="k"><div class="c"><div class="m">Sessions</div><div class="v">${(t.sessions || 0) - (t.bots || 0)}</div></div><div class="c"><div class="m">Page views</div><div class="v">${t.pages || 0}</div></div>
<div class="c"><div class="m">Avg time on site</div><div class="v">${dur(t.avg_ms)}</div></div><div class="c"><div class="m">Bot sessions</div><div class="v">${t.bots || 0}</div></div><div class="c"><div class="m">Deep-search runs</div><div class="v">${d.deepRuns}</div></div></div>
<div class="g"><div class="c"><h3>Sessions per day</h3>${bars(d.byDay.map((r) => ({ k: r.d, n: r.n })))}</div><div class="c"><h3>Actions</h3>${bars(d.actions)}</div>
<div class="c"><h3>Top referrers</h3>${bars(d.refs)}</div><div class="c"><h3>Countries</h3>${bars(d.countries)}</div>
<div class="c"><h3>Devices</h3>${bars(d.devices)}</div><div class="c"><h3>Bots (by user agent)</h3>${bars(d.bots)}</div></div>
<div class="c" style="margin-top:12px"><h3>Recent sessions</h3><table><tr><th>Started</th><th>Duration</th><th>Referrer</th><th>Country</th><th>Device</th><th>Pages</th><th>Actions</th></tr>
${d.recent.map((r) => `<tr><td>${new Date(r.started).toISOString().slice(0, 16).replace('T', ' ')}</td><td>${dur(r.duration_ms)}</td><td>${e(r.ref || '(direct)')}</td><td>${e(r.country)}</td><td>${e(r.device)}</td><td>${r.pages}</td><td>${r.actions}</td></tr>`).join('')}</table></div>
</main></body></html>`;
}
