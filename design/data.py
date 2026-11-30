"""Shared sample BOM and vendor offers for the PartScout design options."""
import random

VENDORS = [
    # name, region, ships, duty (customs) %, shipping INR per order
    ("DigiKey", "US", "3–5 days", 0.2, 2250),
    ("Mouser", "US", "3–6 days", 0.2, 2100),
    ("LCSC", "CN", "6–9 days", 0.2, 1350),
    ("Element14", "IN", "2–3 days", 0.0, 0),
    ("Robu.in", "IN", "1–2 days", 0.0, 99),
    ("Evelta", "IN", "1–3 days", 0.0, 120),
]

BOM = [
    # ref, mpn, mfr, description, qty per board, base INR unit price
    ("U1", "ESP32-S3-WROOM-1-N8R8", "Espressif", "Wi-Fi/BLE module, 8MB flash, 8MB PSRAM", 1, 298.0),
    ("U2", "TPS62160DGKR", "Texas Instruments", "3–17V 1A step-down converter, VSSOP-8", 1, 96.0),
    ("U3", "AMS1117-3.3", "Advanced Monolithic", "LDO 3.3V 1A, SOT-223", 1, 6.2),
    ("J1", "USB4105-GF-A", "GCT", "USB-C receptacle, 16-pin, SMT", 1, 58.0),
    ("D1", "B5819W", "Diodes Inc.", "Schottky 40V 1A, SOD-123", 2, 2.1),
    ("C1–C8", "CL10A106KP8NNNC", "Samsung", "10µF 10V X5R, 0603", 8, 0.9),
    ("R1–R12", "RC0603FR-0710KL", "Yageo", "10kΩ 1% 0.1W, 0603", 12, 0.25),
    ("Y1", "ABM8-40.000MHZ-B2-T", "Abracon", "Crystal 40MHz 10pF, 3.2×2.5mm", 1, 34.0),
]

BOARDS = 250

def offers():
    rnd = random.Random(7)
    out = {}
    mult = {"DigiKey": 1.18, "Mouser": 1.15, "LCSC": 0.78, "Element14": 1.22, "Robu.in": 1.05, "Evelta": 1.1}
    for ref, mpn, mfr, desc, per, base in BOM:
        qty = per * BOARDS
        rows = []
        for v, region, ships, duty, ship in VENDORS:
            if v == "Robu.in" and mpn.startswith(("TPS", "ABM")):
                continue
            if v == "Evelta" and mpn.startswith(("RC06", "CL10")):
                continue
            u = base * mult[v] * rnd.uniform(0.92, 1.08)
            breaks = [(1, u * 1.6), (10, u * 1.25), (100, u), (1000, u * 0.82)]
            unit = [p for b, p in breaks if b <= qty][-1]
            stock = rnd.choice([0, 120, 480, 1800, 6400, 24000, 98000])
            if v in ("Robu.in", "Evelta"):
                stock = rnd.choice([0, 40, 150, 600])
            moq = 1 if base > 5 else rnd.choice([10, 100])
            lead = ships if stock >= qty else rnd.choice(["4 wks", "8 wks", "12 wks"])
            gst = unit * qty * 0.18
            customs = unit * qty * duty
            landed = (unit * qty + gst + customs) / qty
            rows.append(dict(vendor=v, region=region, unit=unit, breaks=breaks, stock=stock,
                             moq=moq, lead=lead, instock=stock >= qty, landed=landed,
                             ext=landed * qty, duty=duty))
        rows.sort(key=lambda r: (not r["instock"], r["landed"]))
        out[mpn] = dict(ref=ref, mpn=mpn, mfr=mfr, desc=desc, qty=qty, offers=rows)
    return out

def inr(x, d=2):
    if x >= 1000:
        d = 0
    s = f"{x:,.{d}f}"
    return "₹" + s
