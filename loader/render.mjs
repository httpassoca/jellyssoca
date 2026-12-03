// node render.mjs <outdir> <width> <every-nth-frame>  -> transparent PNG frames of dark.json
import { chromium } from 'playwright-core';
import { readdirSync, readFileSync, mkdirSync } from 'node:fs';
const [out = 'frames', W = '320', step = '1'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const anim = JSON.parse(readFileSync('dark.json', 'utf8'));
const H = Math.round(+W * anim.h / anim.w);
const lottie = readFileSync('../node_modules/lottie-web/build/player/lottie_svg.min.js', 'utf8');
const d = `${process.env.HOME}/.cache/ms-playwright`; const cr = readdirSync(d).filter(x => x.startsWith('chromium-')).sort().pop();
const b = await chromium.launch({ executablePath: `${d}/${cr}/chrome-linux64/chrome` });
const p = await b.newPage({ viewport: { width: +W, height: H }, deviceScaleFactor: 1 });
await p.setContent(`<html><body style="margin:0;background:transparent"><div id="a" style="width:${W}px;height:${H}px"></div><script>${lottie}</script></body></html>`);
await p.evaluate((data) => { window.A = lottie.loadAnimation({ container: document.getElementById('a'), renderer: 'svg', loop: false, autoplay: false, animationData: data }); }, anim);
const el = await p.$('#a');
let n = 0;
for (let f = anim.ip; f < anim.op; f += +step) {
  await p.evaluate((f) => window.A.goToAndStop(f, true), f);
  await el.screenshot({ path: `${out}/f${String(n++).padStart(3, '0')}.png`, omitBackground: true });
}
console.log(n, 'frames', W + 'x' + H);
await b.close();
