"""Direction B — Founding: calm, guided, TFC brand (paper, ink, Charminar teal, Ortica + Apfel)."""
from data import BOM, VENDORS, BOARDS, offers, inr

O = offers()
VN = [v[0] for v in VENDORS]
HEAD = '<meta charset="utf-8"><style>@font-face{font-family:"Apfel Grotezk";src:url("https://doop.design/a/Tf81LPceq-.woff2") format("woff2");font-weight:400}@font-face{font-family:"Apfel Grotezk";src:url("https://doop.design/a/t7pdozyQDZ.woff2") format("woff2");font-weight:500}@font-face{font-family:"Ortica Linear";src:url("https://doop.design/a/1u-crIkWcv.woff2") format("woff2");font-weight:300}*{box-sizing:border-box}</style>'
BASE = "margin:0;background:var(--b-ground);color:var(--b-ink);font-family:var(--b-sans);font-size:15px;line-height:1.55"
LBL = "font-size:12px;letter-spacing:.12em;text-transform:uppercase;color:var(--b-muted)"
MONO = "font-family:var(--b-sans);font-variant-numeric:tabular-nums"

def h(t, size=40):
    return f'<h1 style="font-family:var(--b-display);font-weight:300;font-size:{size}px;line-height:1.05;margin:0">{t}</h1>'

def btn(t, primary=False):
    if primary:
        return f'<span style="display:inline-flex;align-items:center;height:42px;padding:0 20px;border-radius:4px;background:var(--b-accent);color:var(--b-on-accent);font-weight:500">{t}</span>'
    return f'<span style="display:inline-flex;align-items:center;height:42px;padding:0 18px;border-radius:4px;border:1px solid var(--b-ink);color:var(--b-ink)">{t}</span>'

def note(kind, title, text, action=""):
    c = "var(--b-flag)" if kind in ("bad", "warn") else "var(--b-accent)"
    return f'<div style="display:flex;gap:16px;align-items:center;padding:16px 20px;border:1px solid var(--b-line);border-left:3px solid {c};background:var(--b-surface)"><div><div style="font-weight:500;color:{c}">{title}</div><div style="color:var(--b-muted)">{text}</div></div><div style="margin-left:auto">{action}</div></div>'

STEPS = ["Upload", "Columns", "Offers", "Pick", "Order"]

def shell(step, body):
    st = "".join(f'<span style="display:flex;align-items:center;gap:8px;color:{"var(--b-ink)" if i<=step else "var(--b-muted)"}"><span style="width:22px;height:22px;border-radius:50%;display:grid;place-items:center;font-size:12px;{"background:var(--b-accent);color:var(--b-on-accent)" if i==step else "border:1px solid var(--b-ink)" if i<step else "border:1px solid var(--b-line)"}">{"✓" if i<step else i+1}</span>{s}</span>' + ('<span style="width:32px;height:1px;background:var(--b-line)"></span>' if i < 4 else "") for i, s in enumerate(STEPS))
    return f'''<!doctype html><html><head>{HEAD}</head><body style="{BASE}">
<header style="display:flex;align-items:center;gap:24px;padding:22px 80px;border-bottom:1px solid var(--b-line)"><span style="font-family:var(--b-display);font-size:24px">PartScout</span><span style="color:var(--b-muted);font-size:13px">BOM sourcing · The Founding Co</span><span style="margin-left:auto;display:flex;align-items:center;gap:12px;font-size:13px">{st}</span></header>
<main style="padding:56px 80px 80px;max-width:1280px">{body}</main></body></html>'''

def upload():
    return shell(0, f'''<div style="display:grid;grid-template-columns:1fr 340px;gap:64px">
<div><div style="{LBL}">Step 1 · BOM</div><div style="margin:12px 0 16px">{h("Source a BOM, landed in Hyderabad.", 52)}</div>
<p style="max-width:560px;color:var(--b-muted);margin:0 0 32px">Drop the Excel your CAD tool exports. We read the part numbers, ask six vendors, and price every line with GST, customs and shipping, so the number you see is the number you pay.</p>
<div style="border:1px dashed var(--b-muted);padding:56px;text-align:center;background:var(--b-surface)"><div style="font-family:var(--b-display);font-size:26px;font-weight:300">Drop a BOM here</div><div style="color:var(--b-muted);margin:6px 0 20px">.xlsx, .xls or .csv, any column order</div>{btn("Choose a file", True)} <span style="margin-left:12px">{btn("Try the sample 15-line BOM")}</span></div></div>
<aside style="border-left:1px solid var(--b-line);padding-left:32px">
<div style="{LBL}">For this run</div>
{"".join(f'<div style="padding:14px 0;border-bottom:1px solid var(--b-line)"><div style="font-size:13px;color:var(--b-muted)">{k}</div><div style="font-size:18px">{v}</div></div>' for k,v in [("Boards to build","250"),("Needed by","Friday, Dec 18"),("Deliver to","T-Hub, Hyderabad 500032"),("Vendors","DigiKey, Mouser, LCSC, Element14, Robu.in, Evelta")])}
<div style="{LBL};margin-top:32px">Earlier runs</div>
{"".join(f'<div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--b-line)"><span>{a}</span><span style="color:var(--b-muted)">{b}</span></div>' for a,b in [("Sensor node rev C","Today"),("Motor controller v2","Nov 27"),("Gateway mini","Nov 21")])}
</aside></div>''')

COLS = [("Designator", "Reference", "sure"), ("Manufacturer Part #", "Part number (MPN)", "sure"), ("Mfr", "Manufacturer", "sure"), ("Description", "Description", "sure"), ("Qty", "Quantity per board", "sure"), ("Supplier PN", "Vendor SKU", "check"), ("Footprint", "Not needed", "skip")]

def mapping(missing=False):
    cols = ""
    for c, t, s in COLS:
        if missing and t.startswith("Part number"):
            t, s = "Choose a column", "need"
        col = {"sure": "var(--b-accent)", "check": "var(--b-flag)", "skip": "var(--b-muted)", "need": "var(--b-flag)"}[s]
        word = {"sure": "Matched", "check": "Please check", "skip": "Ignored", "need": "Required"}[s]
        cols += f'<div style="display:grid;grid-template-columns:220px 24px 280px 1fr;align-items:center;padding:14px 0;border-bottom:1px solid var(--b-line)"><span>{c}</span><span style="color:var(--b-muted)">→</span><span style="display:flex;justify-content:space-between;align-items:center;height:40px;padding:0 14px;border:1px solid {col if s in ("check","need") else "var(--b-line)"};background:var(--b-ground)">{t}<span style="color:var(--b-muted)">▾</span></span><span style="padding-left:20px;font-size:13px;color:{col}">{word}</span></div>'
    prev = "".join(f'<tr style="border-top:1px solid var(--b-line)"><td style="padding:10px 0">{r}</td><td>{m}</td><td style="text-align:right">{q}</td></tr>' for r, m, _, _, q, _ in BOM[:5])
    warn = note("bad", "We couldn’t find the part-number column.", "Pick it, or we’ll search by description, which is slower and less exact.") if missing else note("ok", "Five of seven columns matched on their own.", "“Supplier PN” looks like LCSC codes. Keep it to pin LCSC matches exactly.")
    return shell(1, f'''<div style="{LBL}">Step 2 · Columns</div><div style="margin:12px 0 8px">{h("Check what we read.")}</div><p style="color:var(--b-muted);margin:0 0 28px">Sensor node rev C · sheet “BOM” · header on row 3 · 8 lines</p>
{warn}
<div style="display:grid;grid-template-columns:1fr 360px;gap:56px;margin-top:28px"><div>{cols}</div>
<div><div style="{LBL}">First rows, as read</div><table style="width:100%;border-collapse:collapse;margin-top:10px;font-size:13px">{prev}</table></div></div>
<div style="margin-top:36px;display:flex;gap:12px">{btn("Fetch offers", True) if not missing else '<span style="display:inline-flex;align-items:center;height:42px;padding:0 20px;border-radius:4px;background:var(--b-line);color:var(--b-muted)">Fetch offers</span>'}{btn("Back")}</div>''')

def kpis(total):
    return '<div style="display:grid;grid-template-columns:repeat(5,1fr);border:1px solid var(--b-line);margin:28px 0">' + "".join(f'<div style="padding:18px 20px;{"border-left:1px solid var(--b-line)" if i else ""}"><div style="{LBL}">{k}</div><div style="font-family:var(--b-display);font-size:34px;font-weight:300;margin-top:4px">{v}</div></div>' for i, (k, v) in enumerate([("Landed total", inr(total)), ("Arrives", "Dec 9"), ("Lines covered", "8 / 8"), ("Vendors", "4"), ("Per board", inr(total / BOARDS))])) + "</div>"

def line_row(p, open_=False):
    b = p["offers"][0]
    srcs = " ".join(f'<span style="font-size:12px;padding:2px 8px;border:1px solid var(--b-line);border-radius:20px;color:{"var(--b-ink)" if o["instock"] else "var(--b-muted)"}">{o["vendor"]}</span>' for o in p["offers"][:4])
    row = f'''<div style="display:grid;grid-template-columns:24px 1.6fr 70px 1.1fr 110px 110px 90px;align-items:center;padding:16px 0;border-top:1px solid var(--b-line)"><span style="color:var(--b-muted)">{"▾" if open_ else "▸"}</span><div><div style="font-weight:500">{p["mpn"]}</div><div style="font-size:13px;color:var(--b-muted)">{p["ref"]} · {p["mfr"]} · {p["desc"][:30]}</div></div><span style="text-align:right;{MONO}">{p["qty"]:,}</span><span style="padding-left:28px"><b style="font-weight:500;color:var(--b-accent)">{b["vendor"]}</b> <span style="font-size:13px;color:var(--b-muted)">· {b["lead"]}</span></span><span style="text-align:right;{MONO}">{inr(b["landed"])}</span><span style="text-align:right;font-weight:500;{MONO}">{inr(b["ext"])}</span><span style="text-align:right;font-size:13px;color:var(--b-muted)">{len(p["offers"])} offers</span></div>'''
    if open_:
        rows = "".join(f'<tr style="border-top:1px solid var(--b-line)"><td style="padding:10px 16px">{"●" if j==0 else "○"} {o["vendor"]}</td><td style="font-size:13px;color:var(--b-muted)">{" · ".join(f"{q}+ {inr(x)}" for q,x in o["breaks"])}</td><td style="text-align:right;color:{"var(--b-ink)" if o["instock"] else "var(--b-flag)"}">{o["stock"]:,} in stock</td><td style="text-align:right">MOQ {o["moq"]}</td><td style="text-align:right">{o["lead"]}</td><td style="text-align:right;padding-right:16px;font-weight:500">{inr(o["landed"])}</td></tr>' for j, o in enumerate(p["offers"]))
        row += f'<div style="background:var(--b-surface);margin:0 0 16px 24px"><table style="width:100%;border-collapse:collapse;font-size:14px">{rows}</table></div>'
    return row

def compare(banner_html="", only=None):
    total = sum(p["offers"][0]["ext"] for p in O.values())
    modes = "".join(f'<span style="padding:8px 16px;{"background:var(--b-accent);color:var(--b-on-accent)" if i==0 else "border-left:1px solid var(--b-line)"}">{m}</span>' for i, m in enumerate(["Cheapest landed", "Fastest", "Cheapest by Dec 18"]))
    rows = "".join(line_row(p, i == 1) for i, p in enumerate(O.values()))
    return shell(3, f'''<div style="display:flex;align-items:end"><div><div style="{LBL}">Step 4 · Pick</div><div style="margin-top:12px">{h("One vendor per line.")}</div></div><div style="margin-left:auto;display:flex;gap:12px">{btn("Review order", True)}</div></div>
{kpis(total)}{banner_html}
<div style="display:flex;align-items:center;gap:20px;margin:20px 0 8px;font-size:14px"><span style="display:inline-flex;border:1px solid var(--b-line)">{modes}</span><span>☑ In stock</span><span style="color:var(--b-muted)">Max lead: any · Max unit: any</span><span style="margin-left:auto;color:var(--b-muted)">Showing landed unit price · GST, customs and shipping in</span></div>
<div style="display:grid;grid-template-columns:24px 1.6fr 70px 1.1fr 110px 110px 90px;padding:10px 0;{LBL};font-size:11px"><span></span><span>Part</span><span style="text-align:right">Need</span><span style="padding-left:28px">Picked</span><span style="text-align:right">Landed / u</span><span style="text-align:right">Line</span><span></span></div>
{rows if only is None else only}<div style="border-top:1px solid var(--b-line)"></div>''')

def summary(saved=False):
    by = {}
    for p in O.values():
        b = p["offers"][0]; by.setdefault(b["vendor"], []).append((p, b))
    total = sum(b["ext"] for v in by.values() for _, b in v)
    blocks = "".join(f'<div style="padding:20px 0;border-top:1px solid var(--b-line)"><div style="display:flex;align-items:baseline"><span style="font-family:var(--b-display);font-size:26px;font-weight:300">{v}</span><span style="margin-left:12px;color:var(--b-muted)">{len(it)} lines · ships {dict((x[0],x[2]) for x in VENDORS)[v]}</span><span style="margin-left:auto;font-size:20px">{inr(sum(b["ext"] for _,b in it))}</span></div>' + "".join(f'<div style="display:flex;font-size:14px;color:var(--b-muted);padding-top:6px"><span style="width:280px;color:var(--b-ink)">{p["mpn"]}</span><span style="width:120px">× {p["qty"]:,}</span><span>{inr(b["landed"])} each</span><span style="margin-left:auto">{inr(b["ext"])}</span></div>' for p, b in it) + "</div>" for v, it in by.items())
    side = "".join(f'<div style="display:flex;justify-content:space-between;padding:10px 0;border-bottom:1px solid var(--b-line);{"font-weight:500;font-size:18px" if k=="Landed total" else ""}"><span>{k}</span><span>{v}</span></div>' for k, v in [("Goods", inr(total / 1.2)), ("GST 18%", inr(total * .15)), ("Customs (BCD + SWS)", inr(total * .03)), ("Shipping, 4 orders", inr(3500)), ("Landed total", inr(total + 3500))])
    sv = note("ok", "Saved. Link copied.", "partscout.tfc/r/8kq2 · prices frozen Dec 1, 00:14") if saved else ""
    return shell(4, f'''<div style="{LBL}">Step 5 · Order</div><div style="margin:12px 0 36px">{h("Four orders, landing by Dec 9.")}</div>
<div style="display:grid;grid-template-columns:1fr 340px;gap:64px"><div>{blocks}</div><aside>{sv}<div style="{LBL};margin-top:{16 if saved else 0}px">Totals</div>{side}<div style="color:var(--b-muted);font-size:13px;margin:12px 0 24px">{inr((total+3500)/BOARDS)} per board. Nine days to spare before Dec 18.</div>
<div style="display:flex;flex-direction:column;gap:10px">{btn("Export Excel", True)}{btn("CSV for vendor carts")}{btn("PDF for approval")}{btn("Save & share link")}</div></aside></div>''')

# states
def upload_reading():
    return shell(0, f'''<div style="{LBL}">Step 1 · BOM</div><div style="margin:12px 0 32px">{h("Reading sensor-node-rev-c.xlsx")}</div>
<div style="max-width:640px">{"".join(f'<div style="display:flex;gap:16px;padding:14px 0;border-bottom:1px solid var(--b-line);color:{c}"><span style="width:20px">{i}</span>{t}</div>' for i,t,c in [("✓","Opened the workbook, three sheets","var(--b-ink)"),("✓","Chose “BOM”, the largest table","var(--b-ink)"),("○","Looking for the header row and part numbers…","var(--b-accent)"),("","Matching columns","var(--b-muted)")])}</div>''')

def upload_error():
    return upload().replace('<div style="border:1px dashed', note("bad", "That file isn’t a spreadsheet.", "motor-ctrl-v2.pdf can’t be read. Export the BOM from KiCad or Altium as .xlsx or .csv.") + '<div style="height:20px"></div><div style="border:1px dashed', 1)

def fetching():
    vs = "".join(f'<div style="display:grid;grid-template-columns:160px 1fr 220px;align-items:center;gap:20px;padding:14px 0;border-bottom:1px solid var(--b-line)"><span>{v}</span><span style="height:2px;background:var(--b-line)"><span style="display:block;height:2px;width:{p}%;background:{"var(--b-flag)" if e else "var(--b-accent)"}"></span></span><span style="font-size:13px;color:{"var(--b-flag)" if e else "var(--b-muted)"}">{s}</span></div>' for v,p,s,e in [("DigiKey",100,"8 of 8 · 31 offers",0),("Mouser",100,"8 of 8 · 27 offers",0),("LCSC",75,"6 of 8",0),("Element14",50,"4 of 8",0),("Robu.in",38,"3 of 8",0),("Evelta",20,"Not answering · trying again",1)])
    return shell(2, f'''<div style="{LBL}">Step 3 · Offers</div><div style="margin:12px 0 8px">{h("Asking six vendors.")}</div><p style="color:var(--b-muted);margin:0 0 28px">About twenty seconds. Prices we fetched in the last day show at once.</p><div style="max-width:820px">{vs}</div><div style="margin-top:28px">{btn("Cancel")}</div>''')

def compare_partial():
    return compare(note("warn", "Evelta isn’t answering.", "We’re using its prices from Nov 29 and keeping picks away from it.", btn("Try again")) + '<div style="height:10px"></div>' + note("bad", "Two lines have no offer anywhere.", "ABM8-40.000MHZ-B2-T and one more. Deep search looks on the vendors’ own sites.", btn("Deep search"))).replace("Lines covered</div><div style=\"font-family:var(--b-display);font-size:34px;font-weight:300;margin-top:4px\">8 / 8", "Lines covered</div><div style=\"font-family:var(--b-display);font-size:34px;font-weight:300;margin-top:4px\">6 / 8")

def compare_empty():
    return compare(only=f'<div style="border-top:1px solid var(--b-line);padding:72px 0;text-align:center"><div style="font-family:var(--b-display);font-size:30px;font-weight:300">Nothing lands by Dec 3.</div><p style="color:var(--b-muted);margin:8px 0 24px">The earliest complete set arrives Dec 6, from Element14 and Robu.in.</p>{btn("Use Dec 6", True)} <span style="margin-left:10px">{btn("Clear filters")}</span></div>')

def detail():
    p = O["TPS62160DGKR"]
    rows = "".join(f'<tr style="border-top:1px solid var(--b-line);{"background:var(--b-surface)" if j==0 else ""}"><td style="padding:14px 12px">{"●" if j==0 else "○"} <b style="font-weight:500">{o["vendor"]}</b> <span style="color:var(--b-muted);font-size:13px">{o["region"]}</span></td>' + "".join(f'<td style="text-align:right;{MONO}">{inr(x)}</td>' for _, x in o["breaks"]) + f'<td style="text-align:right;color:{"var(--b-ink)" if o["instock"] else "var(--b-flag)"}">{o["stock"]:,}</td><td style="text-align:right">{o["moq"]}</td><td style="text-align:right">{o["lead"]}</td><td style="text-align:right;padding-right:12px;font-weight:500">{inr(o["landed"])}</td></tr>' for j, o in enumerate(p["offers"]))
    return shell(3, f'''<div style="{LBL}">U2 · line 2 of 8</div><div style="margin:12px 0 6px">{h(p["mpn"])}</div><p style="color:var(--b-muted);margin:0 0 32px">{p["mfr"]} · {p["desc"]} · need 250</p>
<table style="width:100%;border-collapse:collapse;font-size:15px"><thead style="{LBL};font-size:11px"><tr><th style="text-align:left;padding:10px 12px;font-weight:400">Vendor</th><th style="text-align:right;font-weight:400">1+</th><th style="text-align:right;font-weight:400">10+</th><th style="text-align:right;font-weight:400">100+</th><th style="text-align:right;font-weight:400">1000+</th><th style="text-align:right;font-weight:400">Stock</th><th style="text-align:right;font-weight:400">MOQ</th><th style="text-align:right;font-weight:400">Lead</th><th style="text-align:right;padding-right:12px;font-weight:400">Landed</th></tr></thead><tbody>{rows}</tbody></table>
<div style="display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:40px"><div><div style="{LBL}">Why {p["offers"][0]["vendor"]}</div><p>Cheapest landed price that has 250 in stock today. LCSC is cheaper per unit but out of stock until January.</p></div><div><div style="{LBL}">Alternates</div><p>TPS62162DGKR is pin-compatible. MP2359 needs a layout check.</p></div></div>
<div style="margin-top:24px;display:flex;gap:12px">{btn("Keep " + p["offers"][0]["vendor"], True)}{btn("Back to all lines")}</div>''')

def detail_deep():
    return shell(3, f'''<div style="{LBL}">Y1 · line 8 of 8</div><div style="margin:12px 0 6px">{h("ABM8-40.000MHZ-B2-T")}</div><p style="color:var(--b-muted);margin:0 0 28px">Abracon · Crystal 40MHz 10pF, 3.2×2.5mm</p>
{note("bad", "No vendor lists this exact part.", "Deep search is reading the vendors’ own sites. About two minutes.")}
<div style="max-width:760px;margin-top:20px">{"".join(f'<div style="display:flex;gap:16px;padding:14px 0;border-bottom:1px solid var(--b-line);color:{c}"><span style="width:20px">{i}</span>{t}</div>' for i,t,c in [("✓","DigiKey: nothing","var(--b-muted)"),("✓","Mouser: found the tape-and-reel version, ABM8-40.000MHZ-B2-T-T, ₹41.20","var(--b-accent)"),("○","LCSC: searching…","var(--b-ink)"),("","Element14, Robu.in, Evelta","var(--b-muted)")])}</div>
<div style="margin-top:28px">{btn("Use the Mouser reel", True)}</div>''')

# mobile
def mshell(step, body, cta):
    return f'''<!doctype html><html><head>{HEAD}</head><body style="{BASE}"><header style="padding:16px 20px;border-bottom:1px solid var(--b-line);display:flex;align-items:center"><span style="font-family:var(--b-display);font-size:20px">PartScout</span><span style="margin-left:auto;font-size:12px;color:var(--b-muted)">Step {step+1} of 5 · {STEPS[step]}</span></header><main style="padding:28px 20px 24px">{body}</main><div style="position:sticky;bottom:0;padding:12px 20px;background:var(--b-ground);border-top:1px solid var(--b-line)"><span style="display:flex;justify-content:center;align-items:center;height:48px;background:var(--b-accent);color:var(--b-on-accent);border-radius:4px;font-weight:500">{cta}</span></div></body></html>'''

def m_upload(err=False):
    e = note("bad", "Can’t read a PDF.", "Export the BOM as .xlsx or .csv.") + '<div style="height:16px"></div>' if err else ""
    return mshell(0, f'{h("Source a BOM.", 36)}<p style="color:var(--b-muted)">Landed in Hyderabad, GST and customs in.</p>{e}<div style="border:1px dashed var(--b-muted);background:var(--b-surface);padding:32px;text-align:center;font-family:var(--b-display);font-size:22px;font-weight:300">Choose a file</div>' + "".join(f'<div style="display:flex;justify-content:space-between;padding:14px 0;border-bottom:1px solid var(--b-line)"><span style="color:var(--b-muted)">{k}</span><span>{v}</span></div>' for k,v in [("Boards","250"),("Needed by","Dec 18"),("Deliver to","Hyderabad")]), "Try the sample BOM")

def m_reading():
    return mshell(0, f'{h("Reading your file…", 32)}' + "".join(f'<div style="padding:12px 0;border-bottom:1px solid var(--b-line);color:{c}">{t}</div>' for t,c in [("✓ Opened, three sheets","var(--b-ink)"),("✓ Chose “BOM”","var(--b-ink)"),("○ Finding part numbers…","var(--b-accent)")]), "Cancel")

def m_mapping(missing=False):
    rows = "".join(f'<div style="padding:12px 0;border-bottom:1px solid var(--b-line)"><div style="font-size:13px;color:var(--b-muted)">{c}</div><div style="display:flex;justify-content:space-between;margin-top:4px;padding:10px 12px;border:1px solid {"var(--b-flag)" if (s=="check" or (missing and t.startswith("Part"))) else "var(--b-line)"}">{"Choose a column" if missing and t.startswith("Part") else t}<span>▾</span></div></div>' for c, t, s in COLS[:6])
    top = note("bad", "Pick the part-number column.", "") if missing else '<p style="color:var(--b-muted)">5 of 7 matched. One to check.</p>'
    return mshell(1, f'{h("Check the columns.", 32)}{top}{rows}', "Fetch offers")

def m_fetching():
    return mshell(2, f'{h("Asking six vendors.", 32)}' + "".join(f'<div style="display:flex;justify-content:space-between;padding:12px 0;border-bottom:1px solid var(--b-line)"><span>{v}</span><span style="color:{"var(--b-flag)" if "again" in s else "var(--b-muted)"}">{s}</span></div>' for v,s in [("DigiKey","done"),("Mouser","done"),("LCSC","6 of 8"),("Element14","4 of 8"),("Robu.in","3 of 8"),("Evelta","trying again")]), "Cancel")

def m_compare(extra=""):
    total = sum(p["offers"][0]["ext"] for p in O.values())
    cards = "".join(f'<div style="padding:16px 0;border-bottom:1px solid var(--b-line)"><div style="display:flex;justify-content:space-between"><b style="font-weight:500">{p["mpn"][:22]}</b><span>{inr(p["offers"][0]["ext"])}</span></div><div style="font-size:13px;color:var(--b-muted)">{p["ref"]} · × {p["qty"]:,} · <span style="color:var(--b-accent)">{p["offers"][0]["vendor"]}</span>, {p["offers"][0]["lead"]}</div></div>' for p in list(O.values())[:6])
    return mshell(3, f'<div style="{LBL}">Landed total</div><div style="font-family:var(--b-display);font-size:44px;font-weight:300">{inr(total)}</div><div style="color:var(--b-muted);margin-bottom:16px">Arrives Dec 9 · 8 of 8 lines</div>{extra}<div style="display:flex;gap:8px;font-size:13px;margin:12px 0"><span style="padding:6px 12px;background:var(--b-accent);color:var(--b-on-accent)">Cheapest</span><span style="padding:6px 12px;border:1px solid var(--b-line)">Fastest</span><span style="padding:6px 12px;border:1px solid var(--b-line)">By Dec 18</span></div>{cards}', "Review order")

def m_compare_empty():
    return mshell(3, f'{h("Nothing lands by Dec 3.", 32)}<p style="color:var(--b-muted)">The earliest complete set arrives Dec 6.</p>{btn("Clear filters")}', "Use Dec 6")

def m_detail():
    p = O["TPS62160DGKR"]
    rows = "".join(f'<div style="padding:14px 0;border-bottom:1px solid var(--b-line)"><div style="display:flex;justify-content:space-between"><span>{"●" if j==0 else "○"} {o["vendor"]}</span><b style="font-weight:500">{inr(o["landed"])}</b></div><div style="font-size:13px;color:{"var(--b-muted)" if o["instock"] else "var(--b-flag)"}">{o["stock"]:,} in stock · {o["lead"]} · MOQ {o["moq"]}</div></div>' for j, o in enumerate(p["offers"]))
    return mshell(3, f'<div style="{LBL}">U2 · need 250</div>{h(p["mpn"], 30)}<p style="color:var(--b-muted)">{p["desc"]}</p>{rows}', "Keep " + p["offers"][0]["vendor"])

def m_deep():
    return mshell(3, f'<div style="{LBL}">Y1 · no offer</div>{h("ABM8-40.000MHZ-B2-T", 26)}<div style="height:14px"></div>{note("bad","Deep search, about 2 min","")}<div style="padding:12px 0;color:var(--b-accent)">✓ Mouser: reel version, ₹41.20</div><div style="color:var(--b-muted)">○ LCSC: searching…</div>', "Use the Mouser reel")

def m_summary(saved=False):
    by = {}
    for p in O.values():
        b = p["offers"][0]; by[b["vendor"]] = by.get(b["vendor"], 0) + b["ext"]
    total = sum(by.values()) + 3500
    sv = note("ok", "Saved. Link copied.", "") + '<div style="height:12px"></div>' if saved else ""
    return mshell(4, f'{h("Four orders.", 34)}<p style="color:var(--b-muted)">{inr(total)} landed · by Dec 9</p>{sv}' + "".join(f'<div style="display:flex;justify-content:space-between;padding:14px 0;border-bottom:1px solid var(--b-line)"><span style="font-family:var(--b-display);font-size:20px;font-weight:300">{v}</span><span>{inr(s)}</span></div>' for v,s in by.items()) + f'<div style="display:flex;flex-direction:column;gap:10px;margin-top:20px">{btn("CSV for vendor carts")}{btn("PDF for approval")}</div>', "Export Excel")

SCREENS = [
    ("01 Upload", upload, m_upload), ("02 Upload · reading file", upload_reading, m_reading), ("03 Upload · error", upload_error, lambda: m_upload(True)),
    ("04 Map columns", mapping, m_mapping), ("05 Map columns · missing MPN", lambda: mapping(True), lambda: m_mapping(True)),
    ("06 Fetching offers", fetching, m_fetching), ("07 Compare", compare, m_compare),
    ("08 Compare · vendor down + no offer", compare_partial, lambda: m_compare(note("warn", "Evelta: prices from Nov 29", "") + '<div style="height:8px"></div>' + note("bad", "2 lines have no offer", ""))),
    ("09 Compare · filters empty", compare_empty, m_compare_empty), ("10 Part detail", detail, m_detail), ("11 Part detail · deep search", detail_deep, m_deep),
    ("12 Summary & export", summary, m_summary), ("13 Saved & shared", lambda: summary(True), lambda: m_summary(True)),
]
