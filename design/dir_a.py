"""Direction A — Ledger: dense, keyboard-first matrix (Linear/Notion register)."""
from data import BOM, VENDORS, BOARDS, offers, inr

O = offers()
VN = [v[0] for v in VENDORS]
FONTS = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap"><style>*{box-sizing:border-box}</style>'
BASE = "margin:0;background:var(--a-ground);color:var(--a-ink);font-family:var(--a-font);font-size:13px;line-height:1.45"

def chip(t, c):
    return f'<span style="display:inline-block;padding:1px 6px;border-radius:4px;font-size:11px;font-weight:500;color:var(--a-{c});border:1px solid var(--a-line);background:var(--a-surface)">{t}</span>'

def btn(t, primary=False):
    if primary:
        return f'<span style="display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 12px;border-radius:6px;background:var(--a-accent);color:#fff;font-weight:500">{t}</span>'
    return f'<span style="display:inline-flex;align-items:center;gap:6px;height:28px;padding:0 10px;border-radius:6px;border:1px solid var(--a-line);background:var(--a-surface)">{t}</span>'

def kbd(t):
    return f'<span style="font-family:var(--a-mono);font-size:11px;color:var(--a-muted);border:1px solid var(--a-line);border-radius:3px;padding:0 4px">{t}</span>'

def shell(active, body, crumbs):
    nav = ""
    for i, (k, n) in enumerate([("upload", "Upload"), ("map", "Map columns"), ("compare", "Compare"), ("summary", "Summary & export")]):
        on = k == active
        nav += f'<div style="display:flex;align-items:center;gap:8px;padding:5px 8px;border-radius:5px;{"background:var(--a-surface);border:1px solid var(--a-line);font-weight:500" if on else "color:var(--a-muted);border:1px solid transparent"}"><span style="font-family:var(--a-mono);font-size:11px;color:var(--a-muted)">{i+1}</span>{n}</div>'
    boms = "".join(f'<div style="padding:4px 8px;color:var(--a-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{b}</div>' for b in ["sensor-node-rev-c.xlsx", "motor-ctrl-v2.xlsx", "gateway-mini.csv"])
    return f'''<!doctype html><html><head>{FONTS}</head><body style="{BASE}">
<div style="display:flex;min-height:100vh">
<aside style="width:216px;flex:none;background:var(--a-well);border-right:1px solid var(--a-line);padding:14px 10px;display:flex;flex-direction:column;gap:2px">
<div style="display:flex;align-items:center;gap:8px;padding:0 8px 14px"><span style="width:18px;height:18px;border-radius:4px;background:var(--a-ink);color:#fff;font-size:11px;font-weight:600;display:grid;place-items:center">P</span><b style="font-weight:600">PartScout</b><span style="margin-left:auto;color:var(--a-muted);font-size:11px">TFC</span></div>
<div style="padding:4px 8px;font-size:11px;color:var(--a-muted);text-transform:uppercase;letter-spacing:.06em">This BOM</div>{nav}
<div style="padding:16px 8px 4px;font-size:11px;color:var(--a-muted);text-transform:uppercase;letter-spacing:.06em">Recent</div>{boms}
</aside>
<main style="flex:1;min-width:0">
<header style="height:44px;display:flex;align-items:center;gap:8px;padding:0 20px;border-bottom:1px solid var(--a-line);background:var(--a-surface)"><span style="color:var(--a-muted)">{crumbs}</span><span style="margin-left:auto;display:flex;gap:8px;align-items:center">{kbd("⌘K")}<span style="color:var(--a-muted)">Ship to Hyderabad · INR · GST 18%</span></span></header>
{body}</main></div></body></html>'''

# ---------- desktop screens ----------
def upload():
    body = f'''<div style="padding:28px 32px;max-width:860px">
<h1 style="font-size:18px;font-weight:600;margin:0 0 4px">New sourcing run</h1>
<p style="margin:0 0 20px;color:var(--a-muted)">Drop a BOM. We detect columns, query 6 vendors and price every line landed in Hyderabad.</p>
<div style="border:1px dashed #C9C8C1;border-radius:8px;background:var(--a-surface);padding:40px;text-align:center">
<div style="font-size:14px;font-weight:500">Drop .xlsx, .xls or .csv</div>
<div style="color:var(--a-muted);margin:4px 0 14px">or paste rows from a sheet · up to 2,000 lines</div>{btn("Choose file", True)}</div>
<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:var(--a-line);border:1px solid var(--a-line);border-radius:8px;overflow:hidden;margin-top:20px">
{"".join(f'<div style="background:var(--a-surface);padding:10px 12px"><div style="color:var(--a-muted);font-size:11px">{k}</div><div style="font-weight:500;margin-top:2px">{v}</div></div>' for k,v in [("Build quantity","250 boards"),("Need by",'Dec 18, 2026'),("Ship to","Hyderabad 500032"),("Currency","INR, GST 18%")])}</div>
<div style="margin-top:20px;font-weight:500">Vendors</div>
<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">{"".join(f'<span style="display:inline-flex;gap:6px;align-items:center;padding:3px 8px;border:1px solid var(--a-line);border-radius:5px;background:var(--a-surface)"><span style="width:8px;height:8px;border-radius:2px;background:var(--a-accent)"></span>{v[0]} <span style="color:var(--a-muted)">{v[1]}</span></span>' for v in VENDORS)}</div>
<div style="margin-top:28px;font-weight:500">Recent runs</div>
<table style="width:100%;border-collapse:collapse;margin-top:6px">{"".join(f'<tr style="border-top:1px solid var(--a-line)"><td style="padding:7px 0;font-family:var(--a-mono);font-size:12px">{a}</td><td style="color:var(--a-muted)">{b} lines</td><td style="color:var(--a-muted)">{c}</td><td style="text-align:right">{d}</td></tr>' for a,b,c,d in [("sensor-node-rev-c.xlsx",8,"2 h ago","₹1,84,220"),("motor-ctrl-v2.xlsx",41,"Nov 27","₹6,12,900"),("gateway-mini.csv",23,"Nov 21","₹2,40,110")])}</table>
</div>'''
    return shell("upload", body, "Sourcing / <b style='color:var(--a-ink);font-weight:500'>New run</b>")

COLS = [("Designator", "Reference", 99), ("Manufacturer Part #", "MPN", 99), ("Mfr", "Manufacturer", 96), ("Description", "Description", 92), ("Qty", "Qty per board", 98), ("Footprint", "— ignore", 0), ("Supplier PN", "Vendor SKU (optional)", 71)]

def mapping():
    head = "".join(f'<th style="text-align:left;padding:8px 10px;border-right:1px solid var(--a-line);min-width:120px;vertical-align:top"><div style="font-weight:500">{c}</div><div style="margin-top:6px;display:flex;align-items:center;justify-content:space-between;gap:6px;height:24px;padding:0 6px;border:1px solid {"var(--a-accent)" if p>0 and p<80 else "var(--a-line)"};border-radius:5px;background:var(--a-surface);font-weight:400;{"color:var(--a-muted)" if p==0 else ""}">{t}<span style="color:var(--a-muted)">▾</span></div><div style="margin-top:4px;font-size:11px;font-weight:400;color:var(--a-{"good" if p>=90 else "warn" if p else "muted"})">{f"{p}% match" if p else "not used"}</div></th>' for c, t, p in COLS)
    rows = ""
    for ref, mpn, mfr, desc, per, _ in BOM:
        rows += f'<tr style="border-top:1px solid var(--a-line)">' + "".join(f'<td style="padding:6px 10px;border-right:1px solid var(--a-line);white-space:nowrap;{"font-family:var(--a-mono);font-size:12px" if i in (1,6) else ""}">{x}</td>' for i, x in enumerate([ref, mpn, mfr, desc[:30], per, "0603" if "0603" in desc else "—", "—" if per < 8 else "C25804"])) + "</tr>"
    body = f'''<div style="padding:24px 32px">
<div style="display:flex;align-items:end;gap:12px"><div><h1 style="font-size:18px;font-weight:600;margin:0 0 4px">Map columns</h1><p style="margin:0;color:var(--a-muted)">sensor-node-rev-c.xlsx · sheet “BOM” · header on row 3 · 8 lines</p></div><span style="margin-left:auto;display:flex;gap:8px">{btn("Header row: 3 ▾")}{btn("Continue to compare  ↵", True)}</span></div>
<div style="margin:16px 0 12px;padding:8px 12px;border:1px solid var(--a-line);border-radius:6px;background:var(--a-surface);display:flex;gap:16px;align-items:center">{chip("5 auto-mapped","good")}{chip("1 to confirm","warn")}{chip("1 ignored","muted")}<span style="color:var(--a-muted)">“Supplier PN” looks like LCSC codes — use it to pin LCSC matches?</span></div>
<div style="border:1px solid var(--a-line);border-radius:8px;overflow:hidden;background:var(--a-surface)"><table style="border-collapse:collapse;width:100%"><thead style="background:var(--a-well)"><tr>{head}</tr></thead><tbody>{rows}</tbody></table></div>
</div>'''
    return shell("map", body, "Sourcing / sensor-node-rev-c / <b style='color:var(--a-ink);font-weight:500'>Map columns</b>")

def cell(o, best):
    if o is None:
        return '<td style="padding:6px 10px;border-left:1px solid var(--a-line);color:#BDBCB5;text-align:right">—</td>'
    sel = best
    st = "good" if o["instock"] else "bad" if o["stock"] == 0 else "warn"
    return f'''<td style="padding:5px 8px;border-left:1px solid var(--a-line);text-align:right;{"background:var(--a-accent-soft);box-shadow:inset 2px 0 0 var(--a-accent)" if sel else ""}"><div style="font-family:var(--a-mono);font-size:12px;{"font-weight:500" if sel else ""}">{inr(o["landed"])}</div><div style="font-size:11px;color:var(--a-{st})">{f'{o["stock"]:,}' if o["stock"] else "0"} · {o["lead"]}</div></td>'''

CNT = None
def compare():
    head = "".join(f'<th style="padding:8px 10px;border-left:1px solid var(--a-line);text-align:right;font-weight:500;min-width:88px">{v}<div style="font-weight:400;font-size:11px;color:var(--a-muted)">{r}</div></th>' for v, r, *_ in VENDORS)
    rows, total = "", 0
    for i, (mpn, p) in enumerate(O.items()):
        by = {o["vendor"]: o for o in p["offers"]}
        best = p["offers"][0]
        total += best["ext"]
        rows += f'<tr style="border-top:1px solid var(--a-line);{"background:#FAFAF7" if i==1 else ""}"><td style="padding:6px 10px;width:20px;color:var(--a-muted)"><span style="display:inline-block;width:12px;height:12px;border:1px solid #C9C8C1;border-radius:3px;{"background:var(--a-accent);border-color:var(--a-accent)" if i==1 else ""}"></span></td><td style="padding:6px 10px;max-width:190px"><div style="font-family:var(--a-mono);font-size:12px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{mpn}</div><div style="font-size:11px;color:var(--a-muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">{p["ref"]} · {p["desc"][:26]}</div></td><td style="padding:6px 10px;text-align:right;font-family:var(--a-mono);font-size:12px">{p["qty"]:,}</td>' + "".join(cell(by.get(v), by.get(v) is best) for v in VN) + f'<td style="padding:6px 12px;border-left:1px solid var(--a-line);text-align:right;font-family:var(--a-mono);font-size:12px;font-weight:500">{inr(best["ext"])}</td></tr>'
    filters = "".join(f'<span style="display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 8px;border:1px solid var(--a-line);border-radius:5px;background:var(--a-surface)">{t}</span>' for t in ["In stock only ✓", "Arrives by Dec 18 ✓", "Price: landed ▾", "Vendors: 6 ▾", "+ Filter"])
    body = f'''<div style="padding:14px 20px 0;display:flex;align-items:center;gap:8px">{filters}<span style="margin-left:auto;display:flex;gap:6px">{btn("Auto-pick: cheapest ▾")}{btn("Review picks →", True)}</span></div>
<div style="padding:8px 20px;color:var(--a-muted);font-size:12px;display:flex;gap:16px"><span>8 lines · 250 boards</span><span>Cells show <b style="color:var(--a-ink);font-weight:500">landed unit price</b> (unit + GST + customs) · stock · lead</span><span style="margin-left:auto">{kbd("J")} {kbd("K")} move · {kbd("←")} {kbd("→")} pick · {kbd("Space")} detail</span></div>
<div style="margin:0 20px 20px;border:1px solid var(--a-line);border-radius:8px;overflow:hidden;background:var(--a-surface)"><table style="border-collapse:collapse;width:100%"><thead style="background:var(--a-well);font-size:12px"><tr><th></th><th style="text-align:left;padding:8px 10px;font-weight:500">Part</th><th style="text-align:right;padding:8px 10px;font-weight:500">Qty</th>{head}<th style="padding:8px 12px;border-left:1px solid var(--a-line);text-align:right;font-weight:500">Line total</th></tr></thead><tbody>{rows}</tbody>
<tfoot><tr style="border-top:1px solid var(--a-line);background:var(--a-well)"><td colspan="3" style="padding:8px 10px;font-weight:500">Picked total, landed</td>{"".join(f'<td style="border-left:1px solid var(--a-line);padding:8px 10px;text-align:right;color:var(--a-muted);font-size:11px">{n} line{"" if n==1 else "s"}</td>' for n in [sum(1 for p in O.values() if p['offers'][0]['vendor']==v) for v in VN])}<td style="padding:8px 12px;border-left:1px solid var(--a-line);text-align:right;font-family:var(--a-mono);font-weight:600">{inr(total)}</td></tr></tfoot></table></div>'''
    return shell("compare", body, "Sourcing / sensor-node-rev-c / <b style='color:var(--a-ink);font-weight:500'>Compare</b>")

def detail():
    mpn = "TPS62160DGKR"
    p = O[mpn]
    rows = ""
    for j, o in enumerate(p["offers"]):
        br = " ".join(f'<span style="color:var(--a-muted)">{b}+</span> {inr(x)}' for b, x in o["breaks"])
        rows += f'<tr style="border-top:1px solid var(--a-line);{"background:var(--a-accent-soft)" if j==0 else ""}"><td style="padding:7px 10px"><input type="radio" {"checked" if j==0 else ""}> <b style="font-weight:500">{o["vendor"]}</b></td><td style="font-family:var(--a-mono);font-size:12px">{br}</td><td style="text-align:right;color:var(--a-{"good" if o["instock"] else "bad"})">{o["stock"]:,}</td><td style="text-align:right">{o["moq"]}</td><td style="text-align:right">{o["lead"]}</td><td style="text-align:right;font-family:var(--a-mono);font-size:12px">{int(o["duty"]*100)}%</td><td style="text-align:right;font-family:var(--a-mono);font-size:12px;font-weight:500;padding-right:10px">{inr(o["landed"])}</td><td style="color:var(--a-accent);padding-right:10px">↗</td></tr>'
    back = compare().split("<main", 1)
    panel = f'''<div style="position:fixed;top:0;right:0;bottom:0;width:760px;background:var(--a-surface);border-left:1px solid var(--a-line);box-shadow:-12px 0 32px rgba(0,0,0,.08);padding:20px 24px;overflow:hidden">
<div style="display:flex;align-items:center;gap:8px;color:var(--a-muted)">U2 · 2 of 8 <span style="margin-left:auto">{kbd("Esc")}</span></div>
<div style="font-family:var(--a-mono);font-size:16px;font-weight:500;margin-top:8px">{mpn}</div><div style="color:var(--a-muted)">{p["mfr"]} · {p["desc"]}</div>
<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:1px;background:var(--a-line);border:1px solid var(--a-line);border-radius:6px;overflow:hidden;margin:16px 0">{"".join(f'<div style="background:var(--a-surface);padding:8px 10px"><div style="font-size:11px;color:var(--a-muted)">{k}</div><div style="font-weight:500">{v}</div></div>' for k,v in [("Need","250"),("Picked",p["offers"][0]["vendor"]),("Landed / unit",inr(p["offers"][0]["landed"])),("Arrives","Dec 6")])}</div>
<table style="border-collapse:collapse;width:100%;font-size:12px"><thead style="color:var(--a-muted);text-align:right"><tr><th style="text-align:left;font-weight:500;padding:6px 10px">Vendor</th><th style="text-align:left;font-weight:500">Price breaks (unit, ex-GST)</th><th style="font-weight:500">Stock</th><th style="font-weight:500">MOQ</th><th style="font-weight:500">Lead</th><th style="font-weight:500">Duty</th><th style="font-weight:500;padding-right:10px">Landed</th><th></th></tr></thead><tbody>{rows}</tbody></table>
<div style="margin-top:16px;padding:10px 12px;border:1px solid var(--a-line);border-radius:6px;background:var(--a-well)"><b style="font-weight:500">Alternates</b> <span style="color:var(--a-muted)">pin-compatible</span><div style="margin-top:6px;font-family:var(--a-mono);font-size:12px">TPS62162DGKR · MP2359DJ-LF-Z <span style="color:var(--a-muted);font-family:var(--a-font)">(needs layout check)</span></div></div>
</div>'''
    return back[0] + "<main" + back[1].replace("</body>", panel + '<div style="position:fixed;inset:0;right:760px;background:rgba(20,20,16,.18)"></div></body>')

def summary():
    by = {}
    for p in O.values():
        b = p["offers"][0]
        by.setdefault(b["vendor"], []).append((p, b))
    total = sum(b["ext"] for p in O.values() for b in [p["offers"][0]])
    blocks = ""
    for v, items in by.items():
        sub = sum(b["ext"] for _, b in items)
        blocks += f'<tr style="border-top:1px solid var(--a-line);background:var(--a-well)"><td colspan="4" style="padding:7px 10px;font-weight:600">{v} <span style="color:var(--a-muted);font-weight:400">· {len(items)} lines</span></td><td style="text-align:right;padding-right:10px;font-family:var(--a-mono);font-weight:500">{inr(sub)}</td></tr>'
        for p, b in items:
            blocks += f'<tr style="border-top:1px solid var(--a-line)"><td style="padding:6px 10px 6px 22px;font-family:var(--a-mono);font-size:12px">{p["mpn"]}</td><td style="color:var(--a-muted)">{p["ref"]}</td><td style="text-align:right;font-family:var(--a-mono);font-size:12px">{p["qty"]:,}</td><td style="text-align:right;font-family:var(--a-mono);font-size:12px">{inr(b["landed"])}</td><td style="text-align:right;padding-right:10px;font-family:var(--a-mono);font-size:12px">{inr(b["ext"])}</td></tr>'
    body = f'''<div style="padding:24px 32px;display:grid;grid-template-columns:1fr 300px;gap:24px">
<div><h1 style="font-size:18px;font-weight:600;margin:0 0 12px">Summary</h1>
<div style="border:1px solid var(--a-line);border-radius:8px;overflow:hidden;background:var(--a-surface)"><table style="border-collapse:collapse;width:100%"><thead style="font-size:12px;color:var(--a-muted)"><tr><th style="text-align:left;padding:8px 10px;font-weight:500">Part</th><th style="text-align:left;font-weight:500">Ref</th><th style="text-align:right;font-weight:500">Qty</th><th style="text-align:right;font-weight:500">Landed / unit</th><th style="text-align:right;padding-right:10px;font-weight:500">Total</th></tr></thead><tbody>{blocks}</tbody></table></div></div>
<div><div style="border:1px solid var(--a-line);border-radius:8px;background:var(--a-surface);padding:14px">
{"".join(f'<div style="display:flex;justify-content:space-between;padding:4px 0;{"border-top:1px solid var(--a-line);margin-top:6px;padding-top:10px;font-weight:600" if k=="Landed total" else ""}"><span style="{"" if k=="Landed total" else "color:var(--a-muted)"}">{k}</span><span style="font-family:var(--a-mono)">{v}</span></div>' for k,v in [("Parts, ex-tax",inr(total/1.2)),("GST 18%",inr(total*0.15)),("Customs",inr(total*0.03)),("Shipping (4 orders)",inr(3500)),("Landed total",inr(total+3500)),("Per board",inr((total+3500)/BOARDS))])}
<div style="margin-top:12px;color:var(--a-good)">All lines arrive by Dec 9 · 9 days spare</div></div>
<div style="margin-top:16px;font-weight:500">Export</div>
<div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">{btn("Excel — one sheet per vendor", True)}{btn("CSV for DigiKey / Mouser cart upload")}{btn("LCSC BOM tool format")}{btn("PDF quote for approval")}{btn("Copy share link")}</div></div></div>'''
    return shell("summary", body, "Sourcing / sensor-node-rev-c / <b style='color:var(--a-ink);font-weight:500'>Summary & export</b>")

# ---------- mobile ----------
def mshell(title, sub, body, cta):
    return f'''<!doctype html><html><head>{FONTS}</head><body style="{BASE}">
<header style="height:48px;display:flex;align-items:center;gap:10px;padding:0 14px;border-bottom:1px solid var(--a-line);background:var(--a-surface)"><span style="width:18px;height:18px;border-radius:4px;background:var(--a-ink);color:#fff;font-size:11px;font-weight:600;display:grid;place-items:center">P</span><div style="line-height:1.2"><div style="font-weight:600">{title}</div><div style="font-size:11px;color:var(--a-muted)">{sub}</div></div></header>
{body}
<div style="position:sticky;bottom:0;padding:10px 14px;background:var(--a-surface);border-top:1px solid var(--a-line);display:flex;gap:8px"><span style="flex:1;display:grid;place-items:center;height:40px;border-radius:8px;background:var(--a-accent);color:#fff;font-weight:500">{cta}</span></div></body></html>'''

def m_upload():
    return mshell("New sourcing run", "PartScout", f'''<div style="padding:16px 14px"><div style="border:1px dashed #C9C8C1;border-radius:8px;background:var(--a-surface);padding:28px 16px;text-align:center"><div style="font-weight:500;font-size:14px">Choose a BOM file</div><div style="color:var(--a-muted);margin-top:4px">.xlsx .xls .csv · up to 2,000 lines</div></div>
<div style="margin-top:14px;border:1px solid var(--a-line);border-radius:8px;background:var(--a-surface)">{"".join(f'<div style="display:flex;justify-content:space-between;padding:10px 12px;{"border-top:1px solid var(--a-line)" if i else ""}"><span style="color:var(--a-muted)">{k}</span><span style="font-weight:500">{v} ›</span></div>' for i,(k,v) in enumerate([("Build quantity","250"),("Need by","Dec 18"),("Ship to","Hyderabad"),("Vendors","6")]))}</div>
<div style="margin-top:18px;font-weight:500">Recent</div>{"".join(f'<div style="display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid var(--a-line)"><span style="font-family:var(--a-mono);font-size:12px">{a}</span><span style="color:var(--a-muted)">{b}</span></div>' for a,b in [("sensor-node-rev-c.xlsx","2 h"),("motor-ctrl-v2.xlsx","Nov 27"),("gateway-mini.csv","Nov 21")])}</div>''', "Choose file")

def m_mapping():
    rows = "".join(f'<div style="display:flex;align-items:center;gap:8px;padding:10px 12px;{"border-top:1px solid var(--a-line)" if i else ""}"><div style="flex:1"><div style="font-weight:500">{c}</div><div style="font-size:11px;color:var(--a-muted);font-family:var(--a-mono)">{["U1","ESP32-S3-WROOM-1-N8R8","Espressif","Wi-Fi/BLE module…","1","0603","C25804"][i]}</div></div><span style="font-size:11px;color:var(--a-{"good" if p>=90 else "warn" if p else "muted"})">{f"{p}%" if p else ""}</span><span style="padding:4px 8px;border:1px solid {"var(--a-accent)" if 0<p<80 else "var(--a-line)"};border-radius:5px;min-width:96px">{t} ▾</span></div>' for i, (c, t, p) in enumerate(COLS))
    return mshell("Map columns", "sensor-node-rev-c.xlsx · 8 lines", f'<div style="padding:14px"><div style="margin-bottom:10px;color:var(--a-muted)">5 auto-mapped · <span style="color:var(--a-warn)">1 to confirm</span></div><div style="border:1px solid var(--a-line);border-radius:8px;background:var(--a-surface)">{rows}</div></div>', "Continue to compare")

def m_compare():
    cards = ""
    for i, (mpn, p) in enumerate(O.items()):
        if i > 5: break
        b = p["offers"][0]
        alts = " · ".join(f'{o["vendor"]} {inr(o["landed"])}' for o in p["offers"][1:3])
        cards += f'<div style="padding:10px 14px;border-bottom:1px solid var(--a-line);background:var(--a-surface)"><div style="display:flex;justify-content:space-between"><span style="font-family:var(--a-mono);font-size:12px;font-weight:500">{mpn[:20]}</span><span style="font-family:var(--a-mono);font-size:12px;font-weight:500">{inr(b["ext"])}</span></div><div style="display:flex;justify-content:space-between;font-size:11px;color:var(--a-muted);margin-top:2px"><span>{p["ref"]} · ×{p["qty"]:,}</span><span><b style="color:var(--a-accent);font-weight:500">{b["vendor"]}</b> {inr(b["landed"])}/u</span></div><div style="font-size:11px;color:var(--a-muted);margin-top:2px">also {alts}</div></div>'
    return mshell("Compare · 8 lines", "Landed in Hyderabad · by Dec 18", f'<div style="padding:8px 14px;display:flex;gap:6px;overflow:hidden;white-space:nowrap">{"".join(f"<span style=\"padding:3px 8px;border:1px solid var(--a-line);border-radius:5px;background:var(--a-surface)\">{t}</span>" for t in ["In stock ✓","By Dec 18 ✓","Cheapest ▾","Vendors 6"])}</div>{cards}', "Review picks · ₹1,79,840")

def m_detail():
    p = O["TPS62160DGKR"]
    rows = "".join(f'<div style="padding:10px 12px;{"border-top:1px solid var(--a-line)" if j else ""};{"background:var(--a-accent-soft)" if j==0 else ""}"><div style="display:flex;justify-content:space-between"><b style="font-weight:500">{"● " if j==0 else "○ "}{o["vendor"]}</b><span style="font-family:var(--a-mono);font-size:12px;font-weight:500">{inr(o["landed"])}</span></div><div style="display:flex;justify-content:space-between;font-size:11px;color:var(--a-muted);margin-top:2px"><span style="color:var(--a-{"good" if o["instock"] else "bad"})">{o["stock"]:,} in stock · {o["lead"]}</span><span>MOQ {o["moq"]} · 100+ {inr(o["breaks"][2][1])}</span></div></div>' for j, o in enumerate(p["offers"]))
    return mshell("TPS62160DGKR", "U2 · TI · 1A buck · need 250", f'<div style="padding:14px"><div style="display:grid;grid-template-columns:1fr 1fr;gap:1px;background:var(--a-line);border:1px solid var(--a-line);border-radius:8px;overflow:hidden">{"".join(f"<div style=\"background:var(--a-surface);padding:8px 10px\"><div style=\"font-size:11px;color:var(--a-muted)\">{k}</div><div style=\"font-weight:500\">{v}</div></div>" for k,v in [("Picked",p["offers"][0]["vendor"]),("Arrives","Dec 6"),("Landed / unit",inr(p["offers"][0]["landed"])),("Line total",inr(p["offers"][0]["ext"]))])}</div><div style="margin:14px 0 6px;font-weight:500">{len(p["offers"])} offers</div><div style="border:1px solid var(--a-line);border-radius:8px;background:var(--a-surface);overflow:hidden">{rows}</div></div>', "Use LCSC for this line")

def m_summary():
    total = sum(p["offers"][0]["ext"] for p in O.values()) + 3500
    by = {}
    for p in O.values():
        b = p["offers"][0]; by[b["vendor"]] = by.get(b["vendor"], 0) + b["ext"]
    return mshell("Summary", "sensor-node-rev-c · 250 boards", f'''<div style="padding:14px"><div style="border:1px solid var(--a-line);border-radius:8px;background:var(--a-surface);padding:14px"><div style="color:var(--a-muted)">Landed total</div><div style="font-family:var(--a-mono);font-size:22px;font-weight:600">{inr(total)}</div><div style="color:var(--a-muted)">{inr(total/BOARDS)} per board · <span style="color:var(--a-good)">all by Dec 9</span></div></div>
<div style="margin-top:12px;border:1px solid var(--a-line);border-radius:8px;background:var(--a-surface)">{"".join(f'<div style="display:flex;justify-content:space-between;padding:10px 12px;{"border-top:1px solid var(--a-line)" if i else ""}"><span>{v}</span><span style="font-family:var(--a-mono)">{inr(s)}</span></div>' for i,(v,s) in enumerate(by.items()))}</div>
<div style="margin-top:12px;display:flex;flex-direction:column;gap:6px">{"".join(f'<div style="height:36px;display:flex;align-items:center;padding:0 12px;border:1px solid var(--a-line);border-radius:8px;background:var(--a-surface)">{t}</div>' for t in ["CSV for DigiKey / Mouser carts","LCSC BOM tool format","PDF quote for approval"])}</div></div>''', "Export Excel")



# ---------- states ----------
def banner(kind, title, text, action=""):
    c = {"bad": "var(--a-bad)", "warn": "var(--a-warn)", "info": "var(--a-accent)"}[kind]
    return f'<div style="display:flex;gap:10px;align-items:center;padding:9px 12px;border:1px solid var(--a-line);border-left:3px solid {c};border-radius:6px;background:var(--a-surface)"><b style="font-weight:500">{title}</b><span style="color:var(--a-muted)">{text}</span><span style="margin-left:auto">{action}</span></div>'

def skel(w, h=10):
    return f'<span style="display:inline-block;width:{w}px;height:{h}px;border-radius:3px;background:linear-gradient(90deg,#EDECE7,#F6F5F1,#EDECE7)"></span>'

def upload_parsing():
    body = f'''<div style="padding:28px 32px;max-width:860px"><h1 style="font-size:18px;font-weight:600;margin:0 0 20px">New sourcing run</h1>
<div style="border:1px solid var(--a-line);border-radius:8px;background:var(--a-surface);padding:18px 20px">
<div style="display:flex;gap:12px;align-items:center"><span style="font-family:var(--a-mono);font-size:12px">sensor-node-rev-c.xlsx</span><span style="color:var(--a-muted)">48 KB</span><span style="margin-left:auto;color:var(--a-muted)">Reading sheet “BOM”…</span></div>
<div style="height:4px;background:var(--a-well);border-radius:2px;margin:12px 0"><div style="width:62%;height:4px;background:var(--a-accent);border-radius:2px"></div></div>
{"".join(f'<div style="display:flex;gap:8px;padding:4px 0;color:var(--a-{c})"><span style="width:14px">{i}</span>{t}</div>' for i,t,c in [("✓","Opened workbook · 3 sheets","good"),("✓","Picked sheet “BOM” (largest table)","good"),("◌","Finding the header row and part-number column","ink"),("","Matching columns","muted")])}
</div></div>'''
    return shell("upload", body, "Sourcing / <b style='color:var(--a-ink);font-weight:500'>New run</b>")

def upload_error():
    return upload().replace('<div style="border:1px dashed', banner("bad", "Couldn’t read motor-ctrl-v2.pdf", "PartScout reads .xlsx, .xls and .csv. Export the BOM from KiCad/Altium as a spreadsheet.", btn("See how")) + '<div style="height:12px"></div><div style="border:1px dashed', 1)

def mapping_error():
    h = mapping().replace("5 auto-mapped", "4 auto-mapped").replace('<span style="color:var(--a-muted)">“Supplier PN”', '<span style="color:var(--a-bad)">No column looks like a manufacturer part number. Pick one, or we’ll search by description (slower, less exact).</span><span style="display:none">')
    h = h.replace(">MPN<span", ' style="color:var(--a-bad)">Choose MPN column…<span', 1)
    return h.replace(btn("Continue to compare  ↵", True), '<span style="display:inline-flex;align-items:center;height:28px;padding:0 12px;border-radius:6px;background:var(--a-well);color:var(--a-muted)">Continue to compare</span>')

def fetching():
    vend = "".join(f'<tr style="border-top:1px solid var(--a-line)"><td style="padding:8px 10px;font-weight:500">{v}</td><td style="width:50%"><div style="height:4px;background:var(--a-well);border-radius:2px"><div style="width:{p}%;height:4px;border-radius:2px;background:var(--a-{"bad" if s=="err" else "accent" if p<100 else "good"})"></div></div></td><td style="padding:0 10px;color:var(--a-{"bad" if s=="err" else "muted"})">{s if s!="err" else "Timed out · retrying (2/3)"}</td></tr>' for v,p,s in [("DigiKey",100,"8/8 · 31 offers"),("Mouser",100,"8/8 · 27 offers"),("LCSC",75,"6/8"),("Element14",50,"4/8"),("Robu.in",38,"3/8"),("Evelta",20,"err")])
    rows = "".join(f'<tr style="border-top:1px solid var(--a-line)"><td style="padding:9px 10px"><span style="font-family:var(--a-mono);font-size:12px">{m}</span></td>' + "".join(f'<td style="border-left:1px solid var(--a-line);padding:9px 10px;text-align:right">{skel(56)}</td>' for _ in range(6)) + '</tr>' for m in list(O)[:6])
    body = f'''<div style="padding:20px"><div style="display:flex;align-items:center;gap:10px"><h1 style="font-size:16px;font-weight:600;margin:0">Fetching offers</h1><span style="color:var(--a-muted)">31 of 48 vendor lookups · about 20 s left · cached results show instantly</span><span style="margin-left:auto">{btn("Cancel")}</span></div>
<div style="margin:12px 0;border:1px solid var(--a-line);border-radius:8px;background:var(--a-surface)"><table style="width:100%;border-collapse:collapse">{vend}</table></div>
<div style="border:1px solid var(--a-line);border-radius:8px;background:var(--a-surface);overflow:hidden"><table style="width:100%;border-collapse:collapse"><thead style="background:var(--a-well);font-size:12px"><tr><th style="text-align:left;padding:8px 10px;font-weight:500">Part</th>{"".join(f'<th style="text-align:right;padding:8px 10px;font-weight:500;border-left:1px solid var(--a-line)">{v}</th>' for v in VN)}</tr></thead>{rows}</table></div></div>'''
    return shell("compare", body, "Sourcing / sensor-node-rev-c / <b style='color:var(--a-ink);font-weight:500'>Fetching</b>")

def compare_partial():
    h = compare()
    return h.replace('<div style="padding:8px 20px;color', '<div style="padding:10px 20px 0;display:flex;flex-direction:column;gap:6px">' + banner("warn", "Evelta didn’t answer", "Its column shows prices cached Nov 29. Picks avoid it until it refreshes.", btn("Retry")) + banner("bad", "2 lines have no offer", "ABM8-40.000MHZ-B2-T and one more aren’t listed by any vendor.", btn("Deep search both")) + '</div><div style="padding:8px 20px;color', 1)

def compare_empty():
    body = f'''<div style="padding:14px 20px 0;display:flex;align-items:center;gap:8px">{"".join(f'<span style="display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 8px;border:1px solid {"var(--a-accent)" if "Dec 3" in t else "var(--a-line)"};border-radius:5px;background:var(--a-surface)">{t}</span>' for t in ["In stock only ✓", "Arrives by Dec 3 ✓", "Max ₹50/unit ✓", "+ Filter"])}</div>
<div style="margin:16px 20px;border:1px solid var(--a-line);border-radius:8px;background:var(--a-surface);padding:56px;text-align:center"><div style="font-size:14px;font-weight:500">No line meets all three filters</div><div style="color:var(--a-muted);margin:6px 0 14px">Nothing arrives by Dec 3 for 6 of 8 lines. The earliest full set lands Dec 6 (Element14 + Robu.in).</div><span style="display:inline-flex;gap:8px">{btn("Move deadline to Dec 6", True)}{btn("Clear filters")}</span></div>'''
    return shell("compare", body, "Sourcing / sensor-node-rev-c / <b style='color:var(--a-ink);font-weight:500'>Compare</b>")

def detail_nooffer():
    h = detail()
    start = h.index('<div style="position:fixed;top:0;right:0')
    panel = f'''<div style="position:fixed;top:0;right:0;bottom:0;width:760px;background:var(--a-surface);border-left:1px solid var(--a-line);box-shadow:-12px 0 32px rgba(0,0,0,.08);padding:20px 24px">
<div style="color:var(--a-muted)">Y1 · 8 of 8</div><div style="font-family:var(--a-mono);font-size:16px;font-weight:500;margin-top:8px">ABM8-40.000MHZ-B2-T</div><div style="color:var(--a-muted)">Abracon · Crystal 40MHz 10pF, 3.2×2.5mm</div>
<div style="margin-top:16px">{banner("bad","No API offer","None of the 6 vendors lists this exact MPN.")}</div>
<div style="margin-top:14px;border:1px solid var(--a-line);border-radius:6px;padding:14px"><div style="display:flex;align-items:center"><b style="font-weight:500">Deep search</b><span style="margin-left:auto;color:var(--a-muted)">Browsing vendor sites · ~2 min</span></div>
{"".join(f'<div style="display:flex;gap:8px;padding:5px 0;color:var(--a-{c})"><span style="width:14px">{i}</span>{t}</div>' for i,t,c in [("✓","DigiKey site search — 0 results","muted"),("✓","Mouser — found ABM8-40.000MHZ-B2-T-T (tape & reel variant)","good"),("◌","LCSC — searching","ink"),("","Element14, Robu.in, Evelta","muted")])}</div>
<div style="margin-top:14px;font-weight:500">Close matches</div>
<table style="width:100%;border-collapse:collapse;margin-top:6px;font-size:12px">{"".join(f'<tr style="border-top:1px solid var(--a-line)"><td style="padding:7px 0;font-family:var(--a-mono)">{a}</td><td style="color:var(--a-muted)">{b}</td><td style="text-align:right">{c}</td><td style="text-align:right;color:var(--a-accent)">Use</td></tr>' for a,b,c in [("ABM8-40.000MHZ-B2-T-T","Mouser · same part, reel","₹41.20"),("X322540MSB4SI","LCSC · 40MHz 10pF 3225","₹6.80"),("ECS-400-10-36Q-JES-TR","DigiKey · 40MHz 10pF","₹48.90")])}</table></div>'''
    return h[:start] + panel + '<div style="position:fixed;inset:0;right:760px;background:rgba(20,20,16,.18)"></div></body></html>'

def shared():
    return summary().replace('<div style="margin-top:16px;font-weight:500">Export</div>', '<div style="margin-top:12px">' + banner("info", "Saved", "") + '<div style="margin-top:6px;font-family:var(--a-mono);font-size:12px;padding:7px 10px;border:1px solid var(--a-line);border-radius:6px;background:var(--a-well)">partscout.tfc/r/8kq2-sensor-node</div><div style="color:var(--a-muted);font-size:12px;margin-top:4px">Prices frozen at Dec 1, 00:14 · anyone with the link can view</div></div><div style="margin-top:16px;font-weight:500">Export</div>', 1)

def m_state(title, sub, inner, cta):
    return mshell(title, sub, f'<div style="padding:14px">{inner}</div>', cta)

def m_parsing():
    return m_state("New sourcing run", "Reading file", '<div style="border:1px solid var(--a-line);border-radius:8px;background:var(--a-surface);padding:14px"><div style="font-family:var(--a-mono);font-size:12px">sensor-node-rev-c.xlsx</div><div style="height:4px;background:var(--a-well);border-radius:2px;margin:10px 0"><div style="width:62%;height:4px;background:var(--a-accent)"></div></div><div style="color:var(--a-muted)">Finding the header row…</div></div>', "Cancel")
def m_upload_error():
    return m_upload().replace('<div style="padding:16px 14px">', '<div style="padding:16px 14px"><div style="margin-bottom:12px">' + banner("bad", "Can’t read .pdf", "") + '<div style="color:var(--a-muted);font-size:12px;margin-top:4px">Export the BOM as .xlsx or .csv.</div></div>', 1)
def m_mapping_error():
    return m_mapping().replace("5 auto-mapped · ", '<span style="color:var(--a-bad)">Pick the part-number column</span> · ').replace(">MPN ▾", ' style="color:var(--a-bad)">Choose… ▾', 1)
def m_fetching():
    return m_state("Fetching offers", "31 of 48 lookups", "".join(f'<div style="display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid var(--a-line)"><b style="font-weight:500">{v}</b><span style="color:var(--a-{"bad" if "out" in s else "muted"})">{s}</span></div>' for v,s in [("DigiKey","done · 31"),("Mouser","done · 27"),("LCSC","6/8"),("Element14","4/8"),("Robu.in","3/8"),("Evelta","timed out · retrying")]), "Cancel")
def m_compare_partial():
    return m_compare().replace('<div style="padding:8px 14px;display:flex', '<div style="padding:8px 14px 0">' + banner("warn", "Evelta: cached prices", "") + '</div><div style="padding:8px 14px;display:flex', 1)
def m_compare_empty():
    return m_state("Compare · 0 of 8", "Filters too tight", f'<div style="text-align:center;padding:40px 10px;border:1px solid var(--a-line);border-radius:8px;background:var(--a-surface)"><b style="font-weight:500">Nothing arrives by Dec 3</b><div style="color:var(--a-muted);margin:6px 0 12px">Earliest full set: Dec 6</div>{btn("Clear filters")}</div>', "Move deadline to Dec 6")
def m_detail_nooffer():
    return m_state("ABM8-40.000MHZ-B2-T", "Y1 · no API offer", banner("bad", "No vendor lists it", "") + '<div style="margin-top:12px;border:1px solid var(--a-line);border-radius:8px;background:var(--a-surface);padding:12px"><b style="font-weight:500">Deep search · ~2 min</b><div style="color:var(--a-good);margin-top:6px">Mouser: reel variant found</div><div style="color:var(--a-muted)">LCSC searching…</div></div>', "Use Mouser -T variant")
def m_shared():
    return m_summary().replace('<div style="margin-top:12px;display:flex;flex-direction:column', '<div style="margin-top:12px">' + banner("info", "Saved · link copied", "") + '</div><div style="margin-top:12px;display:flex;flex-direction:column', 1)

SCREENS = [
    ("01 Upload", upload, m_upload), ("02 Upload · reading file", upload_parsing, m_parsing), ("03 Upload · error", upload_error, m_upload_error),
    ("04 Map columns", mapping, m_mapping), ("05 Map columns · missing MPN", mapping_error, m_mapping_error),
    ("06 Fetching offers", fetching, m_fetching), ("07 Compare", compare, m_compare), ("08 Compare · vendor down + no offer", compare_partial, m_compare_partial),
    ("09 Compare · filters empty", compare_empty, m_compare_empty), ("10 Part detail", detail, m_detail), ("11 Part detail · deep search", detail_nooffer, m_detail_nooffer),
    ("12 Summary & export", summary, m_summary), ("13 Saved & shared", shared, m_shared),
]
