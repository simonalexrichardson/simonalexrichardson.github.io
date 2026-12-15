import { chromium } from 'playwright';
import { readFileSync } from 'fs';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(__dirname, '../public/images');

const html = `
<!doctype html>
<html>
<head>
<style>
  @import url('https://fonts.googleapis.com/css2?family=Inter+Tight:wght@600&family=JetBrains+Mono:wght@400;500&display=swap');
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    width: 1200px;
    height: 630px;
    background: #f4f3ef;
    color: #0c0c0b;
    padding: 64px 80px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }
  .top, .bottom {
    display: flex;
    justify-content: space-between;
    font-family: 'JetBrains Mono', monospace;
    font-size: 20px;
    text-transform: uppercase;
    color: #5c5b56;
    padding-block: 16px;
  }
  .top { border-block: 1px solid #d9d7d0; }
  .bottom { border-top: 1px solid #0c0c0b; color: #0c0c0b; }
  .dot { display: inline-block; width: 11px; height: 11px; border-radius: 50%; background: #18a550; margin-right: 12px; }
  h1 {
    font-family: 'Inter Tight', sans-serif;
    font-weight: 600;
    font-size: 84px;
    letter-spacing: -0.045em;
    line-height: 0.98;
    max-width: 1000px;
  }
  h1 span { color: #8a8983; }
</style>
</head>
<body>
  <div class="top"><span>Hitchin, Hertfordshire</span><span><span class="dot"></span>Taking on new projects</span></div>
  <h1>I build websites that bring local businesses work. <span>Built and looked after from Hitchin.</span></h1>
  <div class="bottom"><span>Simon Richardson</span><span>simonrichardson.dev</span></div>
</body>
</html>
`;

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(html, { waitUntil: 'networkidle' });
await page.waitForTimeout(500);
await page.screenshot({
  path: `${outDir}/og-image.png`,
  clip: { x: 0, y: 0, width: 1200, height: 630 },
});
console.log('og-image.png');
await browser.close();
