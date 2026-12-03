// Screenshot the dev Jellyfin with the theme injected.
// node jf.mjs <hash-route> <out.png> [--w 1440] [--h 900] [--layout desktop|tv|mobile] [--css theme.css] [--full] [--focus "selector"] [--keys "ArrowRight,ArrowDown"] [--dom out.html]
import { chromium } from 'playwright-core';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const argv = process.argv.slice(2);
const [route, out] = argv;
const opt = (k, d) => { const i = argv.indexOf(`--${k}`); return i < 0 ? d : argv[i + 1]; };
const flag = (k) => argv.includes(`--${k}`);
const W = +opt('w', 1440), H = +opt('h', 900);
const layout = opt('layout', 'desktop');
const css = opt('css', 'theme.css');
const auth = JSON.parse(readFileSync(process.env.JF_AUTH, 'utf8'));
const J = process.env.JF_URL || 'http://localhost:8097'; // the throwaway dev Jellyfin

const dir = `${process.env.HOME}/.cache/ms-playwright`;
const cr = readdirSync(dir).filter((d) => d.startsWith('chromium-')).sort().pop();
const browser = await chromium.launch({ executablePath: `${dir}/${cr}/chrome-linux64/chrome` });
const page = await browser.newPage({
  viewport: { width: W, height: H },
  deviceScaleFactor: +opt('dpr', 1),
  isMobile: layout === 'mobile',
  hasTouch: layout === 'mobile',
});
page.on('pageerror', (e) => console.error('pageerror:', e.message));

await page.addInitScript(({ auth, J, layout }) => {
  const creds = { Servers: [{ ManualAddress: J, LocalAddress: J, LastConnectionMode: 2, Name: 'Passoca', Id: auth.server, DateLastAccessed: Date.now(), AccessToken: auth.token, UserId: auth.user }] };
  localStorage.setItem('jellyfin_credentials', JSON.stringify(creds));
  localStorage.setItem('layout', layout);
  localStorage.setItem('enableBackdrops-' + auth.user, 'true');
}, { auth, J, layout });

if (css !== 'none') {
  const text = readFileSync(css, 'utf8');
  await page.addInitScript((text) => {
    const add = () => { if (document.getElementById('jellyssoca-dev')) return; const s = document.createElement('style'); s.id = 'jellyssoca-dev'; s.textContent = text; (document.head || document.documentElement).appendChild(s); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
  }, text);
}

await page.goto(`${J}/web/#${route}`, { waitUntil: 'networkidle' }).catch(() => {});
await page.waitForTimeout(+opt('wait', 2500));
if (flag('tvfocus')) { await page.evaluate(() => document.querySelectorAll('.card.show-animation').forEach(c => c.classList.remove('show-animation'))); }
const focus = opt('focus');
if (focus) { await page.focus(focus).catch((e) => console.error('focus fail', e.message)); await page.waitForTimeout(400); }
const keys = opt('keys');
if (keys) for (const k of keys.split(',')) { await page.keyboard.press(k); await page.waitForTimeout(350); }
const click = opt('click');
if (click) { await page.click(click).catch((e) => console.error('click fail', e.message)); await page.waitForTimeout(1200); }
const mv = opt('mousewait');
if (mv) { await page.waitForTimeout(+mv); await page.mouse.move(600, 600); await page.mouse.move(700, 650, { steps: 5 }); await page.waitForTimeout(800); }
const ev = opt('eval');
if (ev) console.log(JSON.stringify(await page.evaluate(readFileSync(ev,'utf8')), null, 1));
const dom = opt('dom');
if (dom) writeFileSync(dom, await page.content());
await page.screenshot({ path: out, fullPage: flag('full') });
await browser.close();
