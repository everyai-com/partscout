"""Direction C — Pick: decision-first. Every line arrives with a recommended vendor and the reason; you only review exceptions."""
from data import BOM, VENDORS, BOARDS, offers, inr

O = offers()
FONTS = '<meta charset="utf-8"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap"><style>*{box-sizing:border-box}</style>'
BASE = "margin:0;background:var(--c-ground);color:var(--c-ink);font-family:var(--c-font);font-size:14px;line-height:1.45"
NUM = "font-family:var(--c-mono)"

def btn(t, kind="ghost"):
    st = {"ink": "background:var(--c-ink);color:#fff", "pick": "background:var(--c-pick);color:var(--c-ink)", "ghost": "border:1.5px solid var(--c-ink)"}[kind]
    return f'<span style="display:inline-flex;align-items:center;gap:6px;height:38px;padding:0 16px;border-radius:999px;font-weight:600;{st}">{t}</span>'

def tag(t, kind="pick"):
    st = {"pick": "background:var(--c-pick)", "warn": "background:#FFE4D5;color:var(--c-warn)", "good": "background:#DDF3E5;color:var(--c-good)", "plain": "background:var(--c-ground)"}[kind]
    return f'<span style="display:inline-block;padding:2px 9px;border-radius:999px;font-size:12px;font-weight:600;{st}">{t}</span>'

def card(inner, pad=20, extra=""):
    return f'<div style="background:var(--c-surface);border:1px solid var(--c-line);border-radius:16px;padding:{pad}px;{extra}">{inner}</div>'

def alert(kind, title, text, action=""):
    return card(f'<div style="display:flex;align-items:center;gap:14px">{tag("!" if kind!="ok" else "✓", "warn" if kind!="ok" else "good")}<div><b>{title}</b> <span style="color:var(--c-muted)">{text}</span></div><span style="margin-left:auto">{action}</span></div>', 14)

def shell(body, right=""):
    return f'''<!doctype html><html><head>{FONTS}</head><body style="{BASE}">
<header style="display:flex;align-items:center;gap:16px;padding:16px 40px"><span style="font-weight:700;font-size:18px;letter-spacing:-.02em">partscout<span style="background:var(--c-pick);padding:0 4px;margin-left:2px;border-radius:4px">.</span></span><span style="color:var(--c-muted)">sensor-node-rev-c · 250 boards · need by Dec 18</span><span style="margin-left:auto;display:flex;gap:10px">{right}</span></header>
<main style="padding:8px 40px 48px">{body}</main></body></html>'''

REASON = {0: "Cheapest in stock", 1: "Only one with 250 today", 2: "Cheapest, ships with LCSC order", 3: "Saves ₹7k vs DigiKey", 4: "Ships with LCSC order", 5: "Ships with LCSC order", 6: "Local, 2 days", 7: "Only stock before Dec 18"}

def date_for(o):
    return {"US": "Dec 6", "CN": "Dec 9", "IN": "Dec 3"}[o["region"]] if o["instock"] else "Jan 12"

def pick_row(i, p, risk=False, nooffer=False):
    b = p["offers"][0]
    alts = "".join(f'<div style="display:flex;justify-content:space-between;gap:10px;padding:5px 0;font-size:13px"><span>{o["vendor"]}</span><span style="{NUM};color:var(--c-muted)">{"+" if o["ext"]>=b["ext"] else "−"}{inr(abs(o["ext"]-b["ext"]),0)} · {date_for(o)}</span></div>' for o in p["offers"][1:3])
    if nooffer:
        mid = f'<div>{tag("No offer", "warn")}<div style="font-size:20px;font-weight:600;margin-top:6px">Not listed anywhere</div><div style="color:var(--c-muted)">Deep search reads vendor sites, about 2 min</div></div>'
        right = btn("Deep search", "ink")
    else:
        mid = f'<div>{tag(REASON[i] if not risk else "Only DigiKey has 250", "pick" if not risk else "warn")}<div style="display:flex;align-items:baseline;gap:10px;margin-top:6px"><span style="font-size:22px;font-weight:700;letter-spacing:-.01em">{b["vendor"]}</span><span style="{NUM};font-size:15px">{inr(b["landed"])}/u</span></div><div style="color:var(--c-muted)">{b["stock"]:,} in stock · arrives {date_for(b)} · MOQ {b["moq"]}</div></div>'
        right = f'<div style="min-width:220px"><div style="font-size:12px;color:var(--c-muted);font-weight:500">OR</div>{alts}</div>'
    return card(f'''<div style="display:grid;grid-template-columns:28px 1.1fr 1.3fr 1fr 110px;gap:20px;align-items:center"><span style="{NUM};color:var(--c-muted)">{i+1:02d}</span><div><div style="{NUM};font-weight:500">{p["mpn"]}</div><div style="color:var(--c-muted);font-size:13px">{p["ref"]} · {p["desc"][:32]} · ×{p["qty"]:,}</div></div>{mid}{right}<div style="text-align:right"><div style="{NUM};font-weight:500;font-size:15px">{"—" if nooffer else inr(b["ext"])}</div><div style="font-size:12px;color:var(--c-muted)">{"" if nooffer else "line total"}</div></div></div>''', 16, "border-color:var(--c-warn)" if (risk or nooffer) else "")

def strip(total, extra=""):
    return f'''<div style="display:grid;grid-template-columns:1.4fr 1fr 1fr 1fr;gap:12px;margin:8px 0 20px">
{card(f'<div style="color:var(--c-muted)">You pay, landed</div><div style="font-size:44px;font-weight:700;letter-spacing:-.03em;{NUM}">{inr(total)}</div><div style="color:var(--c-muted)">{inr(total/BOARDS)} per board · GST + customs + shipping in</div>', 20, "background:var(--c-ink);color:#fff;border-color:var(--c-ink)")}
{card(f'<div style="color:var(--c-muted)">Everything arrives</div><div style="font-size:30px;font-weight:700">Dec 9</div><div>{tag("9 days spare","good")}</div>')}
{card(f'<div style="color:var(--c-muted)">Orders to place</div><div style="font-size:30px;font-weight:700">4</div><div style="color:var(--c-muted)">LCSC · DigiKey · Element14 · Robu.in</div>')}
{card(f'<div style="color:var(--c-muted)">Needs you</div><div style="font-size:30px;font-weight:700">{extra or "0"}</div><div style="color:var(--c-muted)">{"lines to check" if extra else "all lines decided"}</div>')}</div>'''

def optimise(sel=0):
    return '<div style="display:inline-flex;background:var(--c-surface);border:1px solid var(--c-line);border-radius:999px;padding:4px">' + "".join(f'<span style="padding:7px 16px;border-radius:999px;font-weight:600;{"background:var(--c-ink);color:#fff" if i==sel else "color:var(--c-muted)"}">{t}</span>' for i, t in enumerate(["Cheapest", "Fastest", "Fewest orders", "By deadline"])) + "</div>"

def compare(banner="", needs="", rows=None):
    total = sum(p["offers"][0]["ext"] for p in O.values()) + 3500
    ps = list(O.values())
    rows = rows if rows is not None else "".join(pick_row(i, p, risk=(i == 1)) for i, p in enumerate(ps))
    return shell(f'''<div style="display:flex;align-items:end;gap:16px;margin-top:8px"><h1 style="font-size:34px;letter-spacing:-.03em;margin:0">We picked a vendor for every line.</h1></div>
<div style="color:var(--c-muted);margin:4px 0 8px">Change the goal and every pick re-solves. Click any line to override.</div>
{strip(total, needs)}{banner}
<div style="display:flex;align-items:center;gap:12px;margin:0 0 12px"><span style="font-weight:600">Optimise for</span>{optimise()}<span style="margin-left:auto;display:flex;gap:8px">{tag("In stock only","plain")}{tag("6 vendors","plain")}{tag("Max ₹ any","plain")}</span></div>
<div style="display:flex;flex-direction:column;gap:8px">{rows}</div>''', btn("Order sheet →", "ink"))

def upload(err=""):
    return shell(f'''<div style="max-width:880px;margin:48px auto 0;text-align:center"><h1 style="font-size:56px;letter-spacing:-.04em;line-height:1;margin:0">Drop a BOM.<br><span style="background:var(--c-pick);padding:0 8px">Get the order.</span></h1>
<p style="color:var(--c-muted);font-size:17px;margin:18px 0 28px">PartScout picks the vendor for every line by landed cost and arrival date, across DigiKey, Mouser, LCSC, Element14, Robu.in and Evelta.</p>{err}
{card(f'<div style="padding:40px"><div style="font-size:22px;font-weight:600">Drop .xlsx, .xls or .csv</div><div style="color:var(--c-muted);margin:6px 0 20px">Any column order. We figure it out.</div>{btn("Choose file","ink")} {btn("Try a sample BOM")}</div>', 0, "border:2px dashed var(--c-line)")}
<div style="display:flex;justify-content:center;gap:10px;margin-top:20px">{"".join(f'<span style="padding:8px 14px;background:var(--c-surface);border:1px solid var(--c-line);border-radius:999px">{k} <b>{v}</b></span>' for k,v in [("Boards","250"),("Need by","Dec 18"),("Deliver to","Hyderabad"),("Goal","Cheapest")])}</div></div>''')

def upload_reading():
    return shell(f'''<div style="max-width:640px;margin:80px auto 0">{card(f'<div style="{NUM}">sensor-node-rev-c.xlsx</div><div style="height:8px;border-radius:99px;background:var(--c-ground);margin:14px 0"><div style="width:62%;height:8px;border-radius:99px;background:var(--c-pick)"></div></div>' + "".join(f'<div style="padding:6px 0;color:{c}">{t}</div>' for t,c in [("✓ Opened workbook, 3 sheets","var(--c-ink)"),("✓ Using sheet “BOM”","var(--c-ink)"),("… Finding part numbers","var(--c-muted)")]), 24)}</div>''')

COLS = [("Designator", "Reference", 99), ("Manufacturer Part #", "MPN", 99), ("Mfr", "Manufacturer", 96), ("Description", "Description", 92), ("Qty", "Qty / board", 98), ("Supplier PN", "LCSC part #", 71), ("Footprint", "Skip", 0)]

def mapping(missing=False):
    chips = ""
    for c, t, p in COLS:
        bad = missing and t == "MPN"
        k = "warn" if (bad or 0 < p < 80) else "good" if p else "plain"
        chips += card(f'<div style="color:var(--c-muted);font-size:12px">{c}</div><div style="font-size:17px;font-weight:600;margin:2px 0 8px">{"?" if bad else t}</div>{tag("Pick a column" if bad else f"{p}% sure" if p else "skipped", k)}', 14, "border-color:var(--c-warn)" if bad else "")
    prev = "".join(f'<tr style="border-top:1px solid var(--c-line)"><td style="padding:8px 12px;{NUM}">{r}</td><td style="{NUM}">{m}</td><td>{f}</td><td style="color:var(--c-muted)">{d[:34]}</td><td style="text-align:right;padding-right:12px;{NUM}">{q}</td></tr>' for r, m, f, d, q, _ in BOM)
    top = alert("bad", "Which column has the part numbers?", "Without it we search by description: slower, less exact.") if missing else alert("ok", "6 of 7 columns understood.", "Check “Supplier PN”: we think it’s LCSC part numbers.")
    return shell(f'''<h1 style="font-size:34px;letter-spacing:-.03em;margin:8px 0 4px">Here’s how we read your file.</h1><div style="color:var(--c-muted);margin-bottom:16px">Sheet “BOM” · header row 3 · 8 lines</div>{top}
<div style="display:grid;grid-template-columns:repeat(7,1fr);gap:8px;margin:16px 0">{chips}</div>
{card(f'<table style="width:100%;border-collapse:collapse"><thead style="color:var(--c-muted);font-size:12px;text-align:left"><tr><th style="padding:8px 12px;font-weight:500">Reference</th><th style="font-weight:500">MPN</th><th style="font-weight:500">Manufacturer</th><th style="font-weight:500">Description</th><th style="text-align:right;padding-right:12px;font-weight:500">Qty</th></tr></thead>{prev}</table>', 0, "overflow:hidden")}''', btn("Pick vendors →", "ink") if not missing else '<span style="display:inline-flex;align-items:center;height:38px;padding:0 16px;border-radius:999px;background:var(--c-line);color:var(--c-muted);font-weight:600">Pick vendors →</span>')

def fetching():
    vs = "".join(card(f'<div style="display:flex;justify-content:space-between"><b>{v}</b>{tag(s, k)}</div><div style="height:6px;border-radius:99px;background:var(--c-ground);margin-top:12px"><div style="width:{p}%;height:6px;border-radius:99px;background:{"var(--c-warn)" if k=="warn" else "var(--c-ink)"}"></div></div>', 16) for v, p, s, k in [("DigiKey", 100, "31 offers", "good"), ("Mouser", 100, "27 offers", "good"), ("LCSC", 75, "6 / 8", "plain"), ("Element14", 50, "4 / 8", "plain"), ("Robu.in", 38, "3 / 8", "plain"), ("Evelta", 20, "retrying", "warn")])
    sk = "".join(card('<div style="display:grid;grid-template-columns:28px 1.1fr 1.3fr 1fr 110px;gap:20px">' + "".join(f'<span style="height:14px;border-radius:6px;background:var(--c-ground)"></span>' for _ in range(5)) + '</div>', 20) for _ in range(4))
    return shell(f'''<h1 style="font-size:34px;letter-spacing:-.03em;margin:8px 0 4px">Asking 6 vendors about 8 parts…</h1><div style="color:var(--c-muted);margin-bottom:16px">~20 s. Picks appear line by line as offers arrive.</div>
<div style="display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin-bottom:16px">{vs}</div><div style="display:flex;flex-direction:column;gap:8px">{pick_row(0, list(O.values())[0])}{pick_row(1, list(O.values())[1], risk=True)}{sk}</div>''', btn("Cancel"))

def compare_partial():
    ps = list(O.values())
    rows = "".join(pick_row(i, p, risk=(i == 1), nooffer=(i == 7)) for i, p in enumerate(ps))
    return compare(alert("bad", "Evelta isn’t answering.", "Using its Nov 29 prices; no picks go to it.", btn("Retry")) + '<div style="height:8px"></div>', "2", rows)

def compare_empty():
    return compare("", "8", card(f'<div style="text-align:center;padding:48px"><div style="font-size:26px;font-weight:700">No full set arrives by Dec 3.</div><div style="color:var(--c-muted);margin:6px 0 18px">Fastest possible: everything by Dec 6 for {inr(152400)} (+3%).</div>{btn("Take Dec 6","pick")} {btn("Clear deadline")}</div>'))

def detail(deep=False):
    p = O["ABM8-40.000MHZ-B2-T" if deep else "TPS62160DGKR"]
    if deep:
        inner = alert("bad", "No vendor API lists this part.", "Deep search is reading the vendors’ sites.") + '<div style="height:12px"></div>' + "".join(card(f'<div style="display:flex;justify-content:space-between;align-items:center"><div><b>{a}</b><div style="color:var(--c-muted)">{b}</div></div>{c}</div>', 16, "margin-bottom:8px") for a, b, c in [("Mouser · ABM8-40.000MHZ-B2-T-T", "Same part, tape & reel · 1,800 in stock · ₹41.20", btn("Use this", "pick")), ("LCSC · X322540MSB4SI", "40MHz 10pF 3225, different maker · ₹6.80", btn("Use this")), ("Element14, Robu.in, Evelta", "searching…", tag("~1 min", "plain"))])
    else:
        b = p["offers"][0]
        bars = ""
        mx = max(o["landed"] for o in p["offers"])
        for j, o in enumerate(p["offers"]):
            bars += f'<div style="display:grid;grid-template-columns:110px 1fr 90px 80px 90px;gap:14px;align-items:center;padding:8px 0;border-top:1px solid var(--c-line)"><b>{o["vendor"]}</b><div style="height:22px;border-radius:6px;width:{o["landed"]/mx*100:.0f}%;background:{"var(--c-pick)" if j==0 else "var(--c-ground)"};{"" if o["instock"] else "background:repeating-linear-gradient(45deg,#eee,#eee 4px,#fff 4px,#fff 8px)"}"></div><span style="{NUM};text-align:right">{inr(o["landed"])}</span><span style="color:{"var(--c-good)" if o["instock"] else "var(--c-warn)"}">{date_for(o)}</span><span style="color:var(--c-muted);text-align:right">{o["stock"]:,}</span></div>'
        brk = "".join(f'<div style="flex:1;text-align:center;padding:10px;border-radius:10px;{"background:var(--c-pick)" if q==100 else "background:var(--c-ground)"}"><div style="color:var(--c-muted);font-size:12px">{q}+</div><div style="{NUM}">{inr(x)}</div></div>' for q, x in b["breaks"])
        inner = card(f'<div style="display:flex;justify-content:space-between"><b>Landed price per unit, all offers</b><span style="color:var(--c-muted)">hatched = not enough stock</span></div><div style="margin-top:10px">{bars}</div>', 20) + '<div style="height:12px"></div>' + card(f'<b>{b["vendor"]} price breaks</b> <span style="color:var(--c-muted)">you need 250, so the 100+ break applies</span><div style="display:flex;gap:8px;margin-top:10px">{brk}</div>', 20)
    return shell(f'''<div style="display:grid;grid-template-columns:340px 1fr;gap:24px;margin-top:8px"><div>{card(f'<div style="color:var(--c-muted)">{p["ref"]} · line {"8" if deep else "2"} of 8</div><div style="{NUM};font-size:20px;font-weight:500;margin:6px 0">{p["mpn"]}</div><div style="color:var(--c-muted)">{p["mfr"]}<br>{p["desc"]}</div><div style="margin-top:16px;padding-top:16px;border-top:1px solid var(--c-line)">Need <b>{p["qty"]:,}</b></div>' + ("" if deep else f'<div style="margin-top:16px">{tag("Picked: " + p["offers"][0]["vendor"])}<div style="margin-top:8px;color:var(--c-muted)">Only vendor with 250 in stock today. LCSC is cheaper but ships in January.</div></div>'), 20)}</div><div>{inner}</div></div>''', btn("← All lines") + btn("Keep pick", "ink"))

def summary(saved=False):
    by = {}
    for p in O.values():
        b = p["offers"][0]; by.setdefault(b["vendor"], []).append((p, b))
    total = sum(b["ext"] for v in by.values() for _, b in v) + 3500
    cols = "".join(card(f'<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:18px">{v}</b>{tag(dict((x[0],x[2]) for x in VENDORS)[v], "plain")}</div><div style="{NUM};font-size:26px;font-weight:500;margin:6px 0 10px">{inr(sum(b["ext"] for _,b in it))}</div>' + "".join(f'<div style="display:flex;justify-content:space-between;font-size:13px;padding:4px 0;border-top:1px solid var(--c-line)"><span style="{NUM}">{p["mpn"][:18]}</span><span style="{NUM};color:var(--c-muted)">×{p["qty"]:,}</span></div>' for p, b in it) + f'<div style="margin-top:12px">{btn("Cart CSV ↓")}</div>', 18) for v, it in by.items())
    sv = alert("ok", "Saved, link copied.", "partscout.tfc/r/8kq2 · prices frozen Dec 1, 00:14") + '<div style="height:12px"></div>' if saved else ""
    return shell(f'''<h1 style="font-size:34px;letter-spacing:-.03em;margin:8px 0 16px">Your order: 4 carts, {inr(total)}, all by Dec 9.</h1>{sv}
<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:12px">{cols}</div>
<div style="display:flex;gap:10px;margin-top:20px;align-items:center">{btn("Export Excel","ink")}{btn("PDF for approval")}{btn("Save & share link")}<span style="margin-left:auto;color:var(--c-muted)">Goods {inr(total/1.2)} · GST {inr(total*.15)} · customs {inr(total*.03)} · shipping ₹3,500</span></div>''', btn("← Back to picks"))

# mobile
def mshell(body, cta, kind="ink"):
    return f'''<!doctype html><html><head>{FONTS}</head><body style="{BASE}"><header style="display:flex;align-items:center;padding:14px 16px"><span style="font-weight:700;font-size:17px">partscout<span style="background:var(--c-pick);padding:0 3px;border-radius:3px">.</span></span><span style="margin-left:auto;color:var(--c-muted);font-size:12px">250 boards · Dec 18</span></header><main style="padding:4px 16px 20px;display:flex;flex-direction:column;gap:8px">{body}</main><div style="position:sticky;bottom:0;padding:12px 16px;background:var(--c-ground)"><span style="display:flex;justify-content:center;align-items:center;height:50px;border-radius:999px;font-weight:600;{"background:var(--c-ink);color:#fff" if kind=="ink" else "background:var(--c-pick)"}">{cta}</span></div></body></html>'''

def H(t):
    return f'<h1 style="font-size:28px;letter-spacing:-.03em;line-height:1.05;margin:8px 0">{t}</h1>'

def m_upload(err=False):
    return mshell(H('Drop a BOM.<br><span style="background:var(--c-pick);padding:0 4px">Get the order.</span>') + (alert("bad", "Can’t read PDFs.", "Use .xlsx or .csv.") if err else "") + card('<div style="text-align:center;padding:24px"><b style="font-size:18px">Choose .xlsx or .csv</b><div style="color:var(--c-muted)">any column order</div></div>', 0, "border:2px dashed var(--c-line)") + '<div style="display:flex;flex-wrap:wrap;gap:6px">' + "".join(f'<span style="padding:6px 12px;background:var(--c-surface);border:1px solid var(--c-line);border-radius:999px">{k} <b>{v}</b></span>' for k, v in [("Boards", "250"), ("By", "Dec 18"), ("Goal", "Cheapest")]) + "</div>", "Try a sample BOM")

def m_reading():
    return mshell(H("Reading your file…") + card('<div style="height:8px;border-radius:99px;background:var(--c-ground)"><div style="width:62%;height:8px;border-radius:99px;background:var(--c-pick)"></div></div><div style="margin-top:10px">✓ 3 sheets · using “BOM”</div><div style="color:var(--c-muted)">… finding part numbers</div>'), "Cancel")

def m_mapping(missing=False):
    return mshell(H("How we read it") + (alert("bad", "Which column is the MPN?", "") if missing else "") + "".join(card(f'<div style="display:flex;justify-content:space-between;align-items:center"><div><div style="color:var(--c-muted);font-size:12px">{c}</div><b>{"?" if missing and t=="MPN" else t}</b></div>{tag("pick" if missing and t=="MPN" else f"{p}%" if p else "skip", "warn" if (missing and t=="MPN") or 0<p<80 else "good" if p else "plain")}</div>', 12) for c, t, p in COLS), "Pick vendors →")

def m_fetching():
    return mshell(H("Asking 6 vendors…") + "".join(card(f'<div style="display:flex;justify-content:space-between"><b>{v}</b>{tag(s,k)}</div>', 12) for v, s, k in [("DigiKey", "done", "good"), ("Mouser", "done", "good"), ("LCSC", "6/8", "plain"), ("Element14", "4/8", "plain"), ("Robu.in", "3/8", "plain"), ("Evelta", "retrying", "warn")]), "Cancel")

def m_pick(i, p, risk=False, nooffer=False):
    b = p["offers"][0]
    if nooffer:
        return card(f'<div style="{NUM};font-weight:500">{p["mpn"]}</div><div style="margin:6px 0">{tag("No offer","warn")}</div>{btn("Deep search","ink")}', 14, "border-color:var(--c-warn)")
    return card(f'<div style="display:flex;justify-content:space-between"><span style="{NUM};font-weight:500;font-size:13px">{p["mpn"][:22]}</span><span style="{NUM}">{inr(b["ext"])}</span></div><div style="display:flex;align-items:baseline;gap:8px;margin-top:6px"><b style="font-size:18px">{b["vendor"]}</b><span style="color:var(--c-muted)">arrives {date_for(b)}</span></div><div style="margin-top:6px">{tag("Only DigiKey has 250","warn") if risk else tag(REASON[i])}</div>', 14, "border-color:var(--c-warn)" if risk else "")

def m_compare(banner="", empty=False, partial=False):
    total = sum(p["offers"][0]["ext"] for p in O.values()) + 3500
    head = card(f'<div style="color:#aaa">You pay, landed</div><div style="{NUM};font-size:32px;font-weight:500">{inr(total)}</div><div style="color:#aaa">all by Dec 9 · 4 orders</div>', 16, "background:var(--c-ink);color:#fff;border-color:var(--c-ink)")
    opt = '<div style="display:flex;gap:6px;overflow:hidden">' + "".join(f'<span style="padding:6px 12px;border-radius:999px;font-weight:600;white-space:nowrap;{"background:var(--c-ink);color:#fff" if j==0 else "background:var(--c-surface);border:1px solid var(--c-line)"}">{t}</span>' for j, t in enumerate(["Cheapest", "Fastest", "Fewest orders"])) + "</div>"
    if empty:
        body = card(f'<div style="text-align:center;padding:24px"><b style="font-size:20px">No full set by Dec 3</b><div style="color:var(--c-muted)">Fastest: Dec 6, +3%</div></div>')
        return mshell(H("Picks") + opt + body, "Take Dec 6", "pick")
    ps = list(O.values())
    rows = "".join(m_pick(i, p, risk=(i == 1), nooffer=(partial and i == 7)) for i, p in enumerate(ps) if i < 5 or (partial and i == 7))
    return mshell(head + banner + opt + rows, "Order sheet →")

def m_detail(deep=False):
    if deep:
        return mshell(H("ABM8-40.000MHZ-B2-T") + alert("bad", "No API offer", "deep search ~2 min") + card('<b>Mouser · reel version</b><div style="color:var(--c-muted)">1,800 in stock · ₹41.20</div>', 14) + card('<span style="color:var(--c-muted)">LCSC, Element14… searching</span>', 14), "Use Mouser reel", "pick")
    p = O["TPS62160DGKR"]
    mx = max(o["landed"] for o in p["offers"])
    bars = "".join(f'<div style="padding:8px 0;border-top:1px solid var(--c-line)"><div style="display:flex;justify-content:space-between"><b>{o["vendor"]}</b><span style="{NUM}">{inr(o["landed"])}</span></div><div style="height:10px;border-radius:5px;margin-top:4px;width:{o["landed"]/mx*100:.0f}%;background:{"var(--c-pick)" if j==0 else "var(--c-line)"}"></div><div style="font-size:12px;color:{"var(--c-good)" if o["instock"] else "var(--c-warn)"}">{o["stock"]:,} · arrives {date_for(o)}</div></div>' for j, o in enumerate(p["offers"]))
    return mshell(card(f'<div style="color:var(--c-muted)">U2 · need 250</div><div style="{NUM};font-size:17px;font-weight:500">{p["mpn"]}</div><div style="margin-top:6px">{tag("Picked: " + p["offers"][0]["vendor"])}</div>', 14) + card(bars, 14), "Keep pick")

def m_summary(saved=False):
    by = {}
    for p in O.values():
        b = p["offers"][0]; by[b["vendor"]] = by.get(b["vendor"], 0) + b["ext"]
    return mshell(H("4 carts, all by Dec 9") + (alert("ok", "Saved, link copied", "") if saved else "") + "".join(card(f'<div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:17px">{v}</b><span style="{NUM}">{inr(s)}</span></div><div style="margin-top:8px">{tag("Cart CSV ↓","plain")}</div>', 14) for v, s in by.items()), "Export Excel")

SCREENS = [
    ("01 Upload", upload, m_upload), ("02 Upload · reading file", upload_reading, m_reading),
    ("03 Upload · error", lambda: upload(alert("bad", "That’s a PDF.", "Export the BOM as .xlsx or .csv from KiCad/Altium.") + '<div style="height:12px"></div>'), lambda: m_upload(True)),
    ("04 Map columns", mapping, m_mapping), ("05 Map columns · missing MPN", lambda: mapping(True), lambda: m_mapping(True)),
    ("06 Fetching offers", fetching, m_fetching), ("07 Compare", compare, m_compare),
    ("08 Compare · vendor down + no offer", compare_partial, lambda: m_compare(alert("bad", "Evelta down", "cached prices"), partial=True)),
    ("09 Compare · filters empty", compare_empty, lambda: m_compare(empty=True)),
    ("10 Part detail", detail, m_detail), ("11 Part detail · deep search", lambda: detail(True), lambda: m_detail(True)),
    ("12 Summary & export", summary, m_summary), ("13 Saved & shared", lambda: summary(True), lambda: m_summary(True)),
]
