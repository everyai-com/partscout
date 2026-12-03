// Deep search via Cloudflare Browser Rendering (plain headless Chrome, no AI).
// Per click, cache-first (24h), capped per day across all users.
import puppeteer from '@cloudflare/puppeteer';
import { parseRobu, parseOctopart, norm } from './vendors.js';

export const BROWSER_SITES = {
  robu: { url: (m) => `https://robu.in/?s=${encodeURIComponent(m)}&post_type=product`, parse: parseRobu },
  octopart: { url: (m) => `https://octopart.com/search?q=${encodeURIComponent(m)}`, parse: parseOctopart },
};

export async function browserDeep(env, mpn) {
  const browser = await puppeteer.launch(env.BROWSER);
  try {
    return await Promise.all(Object.entries(BROWSER_SITES).map(async ([vendor, s]) => {
      const page = await browser.newPage();
      try {
        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36');
        await page.goto(s.url(mpn), { waitUntil: 'networkidle2', timeout: 25000 });
        for (let i = 0; i < 4; i++) { const t = await page.title(); if (!/just a moment|attention required/i.test(t)) break; await new Promise((r) => setTimeout(r, 2500)); }
        const text = await page.evaluate(() => document.body.innerText);
        const offers = s.parse(text, mpn).map((o) => ({ ...o, via: 'browser' }));
        return { vendor, status: offers.length ? 'ok' : 'none', offers, via: 'browser', note: offers.length ? '' : `${(await page.title()).slice(0, 60)} | ${text.length} chars` };
      } catch (e) {
        return { vendor, status: 'error', offers: [], via: 'browser', note: String(e.message || e).slice(0, 120) };
      } finally { await page.close().catch(() => {}); }
    }));
  } finally { await browser.close().catch(() => {}); }
}
export { norm };
