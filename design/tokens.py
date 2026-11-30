TOKENS = [
    # Direction A — Ledger (dense, Linear/Notion-like)
    ("--a-ground", "color", "#FBFBFA", "A · app ground"),
    ("--a-surface", "color", "#FFFFFF", "A · tables, panels"),
    ("--a-well", "color", "#F2F2EF", "A · sidebar, header row"),
    ("--a-ink", "color", "#1B1B18", "A · primary text"),
    ("--a-muted", "color", "#6E6E68", "A · secondary text"),
    ("--a-line", "color", "#E6E5E0", "A · hairlines"),
    ("--a-accent", "color", "#4F46E5", "A · single accent: selection, focus, primary action"),
    ("--a-accent-soft", "color", "#EEF0FF", "A · selected cell fill"),
    ("--a-good", "color", "#15803D", "A · in stock / best"),
    ("--a-warn", "color", "#B45309", "A · long lead / short stock"),
    ("--a-bad", "color", "#B91C1C", "A · no stock"),
    ("--a-font", "fontFamily", "Inter, system-ui, sans-serif", "A · UI face"),
    ("--a-mono", "fontFamily", "'JetBrains Mono', ui-monospace, monospace", "A · MPNs and numbers"),
    # Direction B — Founding (calm TFC brand)
    ("--b-ground", "color", "#F6F1E7", "B · TFC paper"),
    ("--b-surface", "color", "#EFE8DA", "B · cards"),
    ("--b-ink", "color", "#14140F", "B · TFC ink"),
    ("--b-muted", "color", "#5E625C", "B · secondary"),
    ("--b-line", "color", "#DCD3C1", "B · rules"),
    ("--b-accent", "color", "#102F3C", "B · Charminar teal, single accent"),
    ("--b-on-accent", "color", "#F6F1E7", "B · text on teal"),
    ("--b-flag", "color", "#9A3412", "B · warnings, muted terracotta"),
    ("--b-display", "fontFamily", "'Ortica Linear', Georgia, serif", "B · display"),
    ("--b-sans", "fontFamily", "'Apfel Grotezk', Arial, sans-serif", "B · body"),
    # Direction C — Pick (decision-first)
    ("--c-ground", "color", "#F4F4F0", "C · ground"),
    ("--c-surface", "color", "#FFFFFF", "C · pick cards"),
    ("--c-ink", "color", "#0E0E0C", "C · ink, primary buttons"),
    ("--c-muted", "color", "#6B6B64", "C · secondary"),
    ("--c-line", "color", "#E2E1DA", "C · borders"),
    ("--c-pick", "color", "#D4FF3A", "C · the pick highlight (lime)"),
    ("--c-good", "color", "#0F7B3F", "C · in stock"),
    ("--c-warn", "color", "#C2410C", "C · risk"),
    ("--c-font", "fontFamily", "'Space Grotesk', system-ui, sans-serif", "C · UI + display"),
    ("--c-mono", "fontFamily", "'IBM Plex Mono', ui-monospace, monospace", "C · numbers"),
]

def root_css():
    return ":root{" + ";".join(f"{n}:{v}" for n, _, v, _ in TOKENS) + "}"
