# PartScout

**Upload a BOM, get the order.** PartScout reads your Excel/CSV bill of materials, asks every electronics distributor it knows about each part, prices every offer *landed* (price break at your quantity, MOQ, GST, customs duty, shipping), and picks a vendor for each line. You can optimise for cheapest, fastest, fewest orders or a deadline.

Built for hardware teams in India who get an order with a deadline and need to know, per part, where to buy, what it really costs, and when it arrives.

![BOM view](docs/screenshots/bom.png)

## What it does

- **BOM import:** drop `.xlsx`, `.xls` or `.csv` from KiCad, Altium, Eagle or a spreadsheet. Columns (MPN, quantity, reference, manufacturer, description, package) are auto-detected with a confidence score, and you can fix them before fetching.
- **Seven sources:** DigiKey, Mouser, element14 (official APIs), LCSC (public catalogue), Evelta and Robu (store search), and Octopart's franchised distributors (Arrow, Avnet, Newark, Future, Verical…). Unlisted parts can run **deep search**, a browser agent that reads vendor sites.
- **Landed cost:** each offer is priced at the break that applies to your order quantity (after MOQ and multiples), with GST for India-billed vendors, BCD + SWS + IGST for imports, and per-vendor shipping with free-shipping thresholds. USD→INR is fetched live.
- **Picking:** for every line it chooses a vendor and says why ("Cheapest, ships with LCSC order", "Only DigiKey has 250"), shows alternatives as ₹ deltas, and flags what needs attention. Goals: Cheapest, Fastest (earliest full set), Fewest orders, By deadline.
- **Review:** filters (in stock, vendors, max ₹/unit), a part drawer with every offer and the price-break ladder, manual overrides, and ⌘K search.
- **Order:** one cart per vendor with its own cart CSV, Excel export of the whole plan, and save & share links.

| Column mapping | Part detail | Order |
|---|---|---|
| ![Map columns](docs/screenshots/map-columns.png) | ![Part drawer](docs/screenshots/part-drawer.png) | ![Order](docs/screenshots/order.png) |

## Architecture

```
public/            Static single-page app (vanilla JS, no build step)
  app.js           UI: views, solver (vendor picking), drawer, ⌘K, exports
  cost.js          Column detection + landed-cost maths (shared with tests)
  style.css        Design tokens + components
src/
  index.js         Cloudflare Worker: /api/vendors, /api/quote, /api/deep, /api/boms
  vendors.js       One adapter per vendor → normalised offers
migrations/        D1 schema (offer cache, deep-search runs, saved BOMs)
test/              node:test unit tests
```

- **Runtime:** a single Cloudflare Worker serves the static app and the JSON API.
- **Storage:** Cloudflare D1 caches offers per vendor × part for 24 hours, tracks deep-search runs, and stores saved BOMs.
- **Offer shape:** every adapter returns `{ vendor, mpn, sku, url, stock, moq, mult, leadDays, currency, origin, priceBreaks[] }`, so adding a vendor means writing one function in `src/vendors.js`.
- **Solver:** runs in the browser. Changing the goal re-solves instantly with no new network calls. Cheapest is shipping-aware: a vendor's shipping only counts once per order.

## Self-host

You need Node 20+ and a Cloudflare account (the free plan works).

```bash
git clone https://github.com/everyai-com/partscout && cd partscout
npm install
npx wrangler login

# 1. Create your D1 database and put its id in wrangler.toml (database_id)
npx wrangler d1 create partscout
npx wrangler d1 migrations apply partscout --remote

# 2. Edit wrangler.toml: set account_id to yours, and remove the
#    [[secrets_store_secrets]] blocks (or point them at your own Secrets Store)

# 3. Add the vendor keys you have (all optional; see .dev.vars.example)
npx wrangler secret put TINYFISH_API_KEY
npx wrangler secret put DIGIKEY_CLIENT_ID
npx wrangler secret put DIGIKEY_CLIENT_SECRET
npx wrangler secret put MOUSER_API_KEY
npx wrangler secret put ELEMENT14_API_KEY

npx wrangler deploy
```

**Local development:**

```bash
cp .dev.vars.example .dev.vars   # fill in what you have
npx wrangler d1 migrations apply partscout --local
npm run dev                      # http://localhost:8787
npm test
```

**Where to get keys:** each is free to register.

| Source | Key | Notes |
|---|---|---|
| LCSC | none | Public JLCPCB/LCSC catalogue endpoints |
| DigiKey | [developer.digikey.com](https://developer.digikey.com): Product Information v4, client credentials | INR prices with `Locale-Site: IN` |
| Mouser | [Mouser Search API](https://www.mouser.com/api-hub/) | INR, customs paid for India |
| element14 | [partner.element14.com](https://partner.element14.com) | Uses the `in.element14.com` store |
| Evelta | none | Plain HTML search page |
| Robu, Octopart, deep search | [TinyFish](https://tinyfish.ai) | **Off by default.** Set `TINYFISH_API_KEY` and `TINYFISH_ENABLED=true`; deep search is per-line, cache-first, capped by `DEEP_DAILY_CAP` (default 20/day) |

The tax rules (GST 18%, BCD 10%, SWS, IGST) and shipping estimates assume delivery to India. They live in `public/cost.js` and `src/vendors.js` if you need other rules.

## Contributing

Issues and PRs are welcome, especially new vendor adapters, better BOM column detection, and tax/shipping rules for other countries. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © Every AI
