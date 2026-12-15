import { chromium } from 'playwright';
import { resolve } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const __dirname = dirname(fileURLToPath(import.meta.url));
// The homepage reads its screenshots from src/assets/work. SHOTS_DIR overrides it (to check new shots first).
const outDir = process.env.SHOTS_DIR ?? resolve(__dirname, '../src/assets/work');

const only = process.argv.slice(2);
const allSites = [
  { name: 'reaperdrones', url: 'https://www.reaperdrones.com' },
  { name: 'guildraven',   url: 'https://www.guildraven.com' },
  { name: 'family-productivity-app', url: 'https://www.quietloon.com' },
  { name: 'altitude',     url: 'https://altitudedronesurveying.vercel.app' },
  { name: 'nonstarters',  url: 'https://www.thenonstarters.com' },
  { name: 'shabbyroads',  url: 'https://www.shabbyroadband.co.uk' },
  { name: 'hannahshomemade', url: 'https://hannahshomemade.co.uk' },
  { name: 'bandhamster',  url: 'https://bandhamster.com' },
  { name: 'voltline',     url: 'https://voltline-electrical.vercel.app' },
  { name: 'hartley',      url: 'https://wildmoor-gardens.vercel.app' },
  { name: 'northbridge',  url: 'https://northbridge-plumbing.vercel.app' },
  { name: 'beechwood',    url: 'https://beechwood-care.vercel.app' },
  { name: 'tideway',      url: 'https://tideway-swim-academy.vercel.app' },
  { name: 'cobalt',       url: 'https://aero-mandate-radar.vercel.app' },
];
// Pass names to retake just those, e.g. `node scripts/screenshot.mjs altitude bandhamster`.
const sites = only.length ? allSites.filter((s) => only.includes(s.name)) : allSites;

// Vercel Firewall fingerprints headless Chromium beyond UA. Use real Chrome +
// stealth tweaks (drop the automation flag, hide navigator.webdriver) to bypass.
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--disable-blink-features=AutomationControlled'],
});
const context = await browser.newContext({
  ignoreHTTPSErrors: true,
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  locale: 'en-GB',
  viewport: { width: 1280, height: 800 },
});
await context.addInitScript(() => {
  Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const site of sites) {
  let captured = false;
  for (let attempt = 1; attempt <= 4 && !captured; attempt++) {
    const page = await context.newPage();
    let response = null;
    try {
      response = await page.goto(site.url, { waitUntil: 'networkidle', timeout: 20000 });
    } catch {
      // networkidle timed out — page probably loaded, just has open connections
    }
    const status = response?.status();
    if (status === 403 || status === 429) {
      await page.close();
      const wait = 4000 * attempt;
      console.log(`…  ${site.name} got ${status} on attempt ${attempt}, retrying in ${wait}ms`);
      await sleep(wait);
      continue;
    }
    await page.waitForTimeout(1500);
    // Close any cookie banner so it isn't in the shot (Reject first, so nothing gets tracked).
    for (const label of [/^reject( all)?$/i, /^decline$/i, /^accept( all)?$/i, /^got it$/i]) {
      const button = page.getByRole('button', { name: label }).first();
      if (await button.isVisible().catch(() => false)) {
        await button.click().catch(() => {});
        await page.waitForTimeout(600);
        break;
      }
    }
    await page.screenshot({
      path: `${outDir}/${site.name}.jpg`,
      type: 'jpeg',
      quality: 82,
      clip: { x: 0, y: 0, width: 1280, height: 800 },
    });
    console.log(`✓  ${site.name}`);
    await page.close();
    captured = true;
  }
  if (!captured) {
    console.log(`✗  ${site.name} — gave up after retries`);
  }
  await sleep(1500);
}

await browser.close();
console.log('Done.');
