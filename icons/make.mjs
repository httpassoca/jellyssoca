// Renders the passoca mark into every icon Jellyfin ships. node make.mjs
import { chromium } from 'playwright-core'; import { readdirSync, readFileSync, mkdirSync } from 'node:fs';
const svg = readFileSync('mark.svg', 'utf8'); mkdirSync('out', { recursive: true });
const d = `${process.env.HOME}/.cache/ms-playwright`; const cr = readdirSync(d).filter(x => x.startsWith('chromium-')).sort().pop();
const b = await chromium.launch({ executablePath: `${d}/${cr}/chrome-linux64/chrome` });
// name, width, height, background (null = transparent), mark size as share of the shorter side
const jobs = [
  ['fav16', 16, 16, null, 1], ['fav32', 32, 32, null, 1], ['fav48', 48, 48, null, 1], ['fav64', 64, 64, null, 1],
  ['touch180', 180, 180, '#100f10', .58], ['touch72', 72, 72, '#100f10', .58], ['touch114', 114, 114, '#100f10', .58],
  ['touch144', 144, 144, '#100f10', .58], ['touch512', 512, 512, '#100f10', .58],
  ['icon-transparent', 536, 536, null, .8], ['notificationicon', 440, 440, null, .8],
];
const p = await b.newPage();
for (const [name, w, h, bg, k] of jobs) {
  await p.setViewportSize({ width: w, height: h });
  const s = Math.min(w, h) * k;
  await p.setContent(`<html><body style="margin:0;width:${w}px;height:${h}px;display:grid;place-items:center;background:${bg || 'transparent'}"><div style="width:${s}px;height:${s * 89 / 103}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body></html>`);
  await p.screenshot({ path: `out/${name}.png`, omitBackground: !bg });
}
// banners: mark + wordmark, light text for dark backgrounds and dark text for light ones
await p.setViewportSize({ width: 1302, height: 378 });
for (const [name, ink, mark] of [['banner-light', '#e6ebe6', '#66ef73'], ['banner-dark', '#100f10', '#2b7c34']]) {
  await p.setContent(`<html><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Electrolize&display=swap"></head>
    <body style="margin:0;width:1302px;height:378px;display:flex;align-items:center;justify-content:center;gap:56px;background:transparent">
    <div style="width:250px;height:216px">${svg.replace('<svg ', '<svg width="100%" height="100%" ').replace('#66ef73', mark)}</div>
    <div style="font:400 190px/1 Electrolize;color:${ink};letter-spacing:.02em">Passoca</div></body></html>`, { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: `out/${name}.png`, omitBackground: true });
}
await b.close(); console.log('icons rendered');
