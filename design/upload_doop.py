"""Run on the Mac: push generated frames into the PartScout doop canvas. Usage: python3 upload_doop.py <step>"""
import json, os, sys, glob, base64
sys.path.insert(0, '/tmp'); sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import doopcall as d
from tokens import TOKENS
CID = "XDjw1yV9TH"
PAGES = {"index": "XDjw1yV9TH:page1", "today": "4qlfG6rx2U", "refs": "AIz5zbDV14", "dir_a": "z9JZstg-qN", "dir_b": "u_H47oPzRj", "dir_c": "isEWRRMh8l", "expl": "IL4r0KS_tW"}
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "out")
def T(n, a):
    a.setdefault("agent_name", "PartScout designer")
    r = d.call("tools/call", {"name": n, "arguments": a}); r = r.get("result", r)
    t = "".join(c.get("text", "") for c in r.get("content", []))
    try: return json.loads(t)
    except Exception: return t
def existing():
    return {(f["pageId"], f["name"]): f["id"] for f in T("get_canvas", {"canvas_id": CID})["frames"]}
step = sys.argv[1]
if step == "tokens":
    print(T("create_tokens", {"canvas_id": CID, "tokens": [dict(name=n, type=t, value=v, description=ds) for n, t, v, ds in TOKENS]}))
if step in ("dir_a", "dir_b", "dir_c"):
    have = existing()
    files = sorted(glob.glob(f"{OUT}/{step}/*.html"))
    names = sorted({os.path.basename(f).rsplit("-", 1)[0] for f in files})
    for i, n in enumerate(names):
        for w, y in ((1280, 0), (390, 3200)):
            fn = f"{OUT}/{step}/{n}-{w}.html"
            html = open(fn).read(); name = f"{n} · {'desktop' if w == 1280 else 'mobile'}"
            fid = have.get((PAGES[step], name))
            if fid:
                print("upd", name, T("set_frame_html", {"frame_id": fid, "html": html, "fit_to_content": "height"}) and "ok"); continue
            r = T("create_frame", {"canvas_id": CID, "pageId": PAGES[step], "name": name, "html": html, "x": i * 1400 if w == 1280 else i * 1400, "y": y, "width": w, "height": 900, "fit_to_content": "height"})
            print(name, r.get("id") if isinstance(r, dict) else str(r)[:200], flush=True)
if step == "today":
    have = existing()
    lbl = {"1-empty": "Upload (empty)", "2-mapping": "Columns detected (sample BOM)", "3-fetching": "Fetching offers", "4-results": "Compare & pick + order summary", "5-offers-open": "Offers expanded"}
    for i, (k, v) in enumerate(lbl.items()):
        for w, x0 in ((1280, 0), (390, 0)):
            f = f"{OUT}/today/{k}-{w}.png"
            name = f"Today · {v} · {'desktop' if w == 1280 else 'mobile'}"
            if (PAGES['today'], name) in have: continue
            a = T("upload_asset", {"canvas_id": CID, "data": "data:image/png;base64," + base64.b64encode(open(f, 'rb').read()).decode()})
            url = a.get("url") if isinstance(a, dict) else None
            if not url: print("FAIL", a); continue
            url = url if url.startswith("http") else "https://doop.design" + url
            html = f'<!doctype html><html><body style="margin:0"><img src="{url}" style="display:block;width:100%"><p style="margin:0;padding:6px 10px;font:11px system-ui;color:#555">partscout.everyai-com.workers.dev (v1) · captured Dec 1, 2026 · {v}</p></body></html>'
            r = T("create_frame", {"canvas_id": CID, "pageId": PAGES["today"], "name": name, "html": html, "x": i * 1800 + (0 if w == 1280 else 1340), "y": 0, "width": w, "height": 900, "fit_to_content": "height"})
            print(name, r.get("id") if isinstance(r, dict) else str(r)[:200], flush=True)
if step == "docs":
    have = existing()
    for key, name, fn, w in (("index", "Index", "index.html", 1280), ("expl", "Explanations", "explanations.html", 1280)):
        html = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), fn)).read()
        fid = have.get((PAGES[key], name))
        if fid: print(T("set_frame_html", {"frame_id": fid, "html": html, "fit_to_content": "height"})); continue
        print(T("create_frame", {"canvas_id": CID, "pageId": PAGES[key], "name": name, "html": html, "x": 0, "y": 0, "width": w, "height": 900, "fit_to_content": "height"}))
if step == "shot":
    for fid in sys.argv[2:]:
        print(fid, T("export_frame", {"frame_id": fid, "scale": 1}))
