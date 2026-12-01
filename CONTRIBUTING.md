# Contributing to PartScout

Thanks for helping. PartScout is small on purpose: a static app plus one Cloudflare Worker, no build step.

## Getting set up

```bash
npm install
cp .dev.vars.example .dev.vars      # add whichever vendor keys you have (all optional)
npx wrangler d1 migrations apply partscout --local
npm run dev                         # http://localhost:8787, try "Use sample BOM"
npm test
```

## Good first contributions

- **A new vendor adapter:** add a function in `src/vendors.js` that returns normalised offers (see the offer shape in the README). Register it in `VENDORS` and `ADAPTERS`, and add a parser test in `test/` with a captured response.
- **BOM column detection:** add synonyms or heuristics in `public/cost.js` (`detectColumns`), with a test using a real header row.
- **Landed cost for other countries:** tax and duty rules live in `public/cost.js` (`TAX`, `landed`).
- **UI:** `public/app.js` and `public/style.css`. Please check desktop (1440px) and mobile (390px).

## Pull requests

- Keep PRs focused: one adapter or fix per PR.
- Run `npm test` and click through the sample BOM locally.
- Describe what changed and how you tested it. Add screenshots for UI changes.
- **Never commit keys.** `.dev.vars` is git-ignored; use `.dev.vars.example` for new variables.

## Vendor terms

Respect each distributor's API terms and rate limits. Adapters must use official APIs or public pages, cache results (the Worker caches for 24h), and not hammer sites.

## Reporting bugs

Open an issue with the BOM line (MPN + quantity), what you expected, and what you saw. Screenshots help.
