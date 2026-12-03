// node shot.mjs <url> <out.png> [w=1440] [h=900] [full=0] [scheme=dark]
import { chromium } from 'playwright-core';
import { readdirSync } from 'node:fs';
const [url, out, w = 1440, h = 900, full = '0'] = process.argv.slice(2);
const dir = `${process.env.HOME}/.cache/ms-playwright`;
const cr = readdirSync(dir).filter(d => d.startsWith('chromium-')).sort().pop();
const b = await chromium.launch({ executablePath: `${dir}/${cr}/chrome-linux64/chrome` });
const p = await b.newPage({ viewport: { width: +w, height: +h }, colorScheme: 'dark' });
await p.goto(url, { waitUntil: 'networkidle' }).catch(() => {});
await p.waitForTimeout(1500);
await p.screenshot({ path: out, fullPage: full === '1' });
await b.close();
