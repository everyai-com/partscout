"""Render every direction's screens to design/out/<dir>/<NN name>-<w>.html.
Frames use only var(--a-*/--b-*/--c-*) tokens; --preview adds :root values for local screenshots."""
import os, sys, importlib
sys.path.insert(0, os.path.dirname(__file__))
from tokens import root_css

PREVIEW = "--preview" in sys.argv
OUT = os.path.join(os.path.dirname(__file__), "out")

for d in ["dir_a", "dir_b", "dir_c"]:
    m = importlib.import_module(d)
    od = os.path.join(OUT, d)
    os.makedirs(od, exist_ok=True)
    for name, desk, mob in m.SCREENS:
        for w, fn in ((1280, desk), (390, mob)):
            if fn is None:
                continue
            html = fn()
            if PREVIEW:
                html = html.replace("<head>", f"<head><style>{root_css()}</style>", 1)
            open(os.path.join(od, f"{name}-{w}.html"), "w").write(html)
    print(d, len(m.SCREENS))
