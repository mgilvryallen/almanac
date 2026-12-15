// Paints the almanac as an iPhone lock screen picture for each of the next 24 hours.
// Usage: node wallpaper/render.mjs OUTDIR   (run from the repo root; needs playwright-core and Google Chrome)
// Each picture is named for its hour on the Rogue Valley's clock (h00.jpg ... h23.jpg) and shows
// the sky at half past that hour, so a phone fetching h07.jpg at 7:00 gets the 7 o'clock sky.
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile, copyFile } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';
import { chromium } from 'playwright-core';

const OUT = resolve(process.argv[2] || 'out');
const ROOT = resolve('.');
const ZONE = 'America/Los_Angeles';
// 430 x 932 points at 3x is the largest iPhone screen (1290 x 2796); smaller ones share its shape
const VIEW = { width: 430, height: 932 }, SCALE = 3;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png',
    '.otf': 'font/otf', '.ttf': 'font/ttf', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = join(ROOT, path === '/' ? 'index.html' : path);
    if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    try {
        const body = await readFile(file);
        res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}/`;

const hourOf = d => new Intl.DateTimeFormat('en-US', { timeZone: ZONE, hour: '2-digit', hourCycle: 'h23' }).format(d).padStart(2, '0');

await mkdir(OUT, { recursive: true });
const browser = await chromium.launch({ channel: process.env.CHROME_PATH ? undefined : 'chrome', executablePath: process.env.CHROME_PATH });
const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: SCALE, timezoneId: ZONE, locale: 'en-US' });
const page = await context.newPage();

const start = new Date(); start.setUTCMinutes(0, 0, 0);
const made = [];
for (let k = 0; k < 24; k++) {
    const at = new Date(start.valueOf() + k * 3600000 + 30 * 60000);
    const name = 'h' + hourOf(at) + '.jpg';
    await page.goto(base + '?wall&t=' + at.toISOString(), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    await page.screenshot({ path: join(OUT, name), type: 'jpeg', quality: 88 });
    made.push({ file: name, at: at.toISOString() });
    if (k === 0) await copyFile(join(OUT, name), join(OUT, 'now.jpg'));
}
await writeFile(join(OUT, 'index.json'), JSON.stringify({ made: new Date().toISOString(), zone: ZONE, pictures: made }, null, 1));
await writeFile(join(OUT, 'README.md'), 'Lock screen pictures for the next 24 hours, made by `.github/workflows/wallpaper.yml` on `main`. This branch is replaced on every run.\n');
await browser.close();
server.close();
console.log('made', made.length, 'pictures in', OUT);
