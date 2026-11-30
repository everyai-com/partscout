# PartScout
BOM sourcing: upload Excel/CSV, compare vendors on landed cost (price at volume + GST/customs + shipping), stock and lead time, pick a vendor per line, export.

Cloudflare Worker + D1. `npm i && npx wrangler d1 migrations apply partscout --local && npx wrangler dev`. Tests: `npm test`.

Vendors: LCSC (public JLCPCB/LCSC endpoints), Evelta + Robu (TinyFish fetch), DigiKey / Mouser / element14 (official APIs, enabled when keys are set as secrets — see wrangler.toml).
