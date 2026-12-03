// Drive the Jellyfin debug app's WebView on the TCL TV over CDP (adb forward tcp:9471 → webview devtools).
//   node tvcdp.mjs login                 sign in to the dev server and switch to the TV layout
//   node tvcdp.mjs css                   (re)inject theme.css live into the TV page
//   node tvcdp.mjs go <hash-route>       navigate, e.g. /home
//   node tvcdp.mjs eval <file.js>        run JS in the page and print the JSON result
// Screenshots come from the TV itself (tv.sh shot), so they show real pixels.
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';

const [cmd, arg] = process.argv.slice(2);
const b = await chromium.connectOverCDP('http://127.0.0.1:9471');
const page = b.contexts()[0].pages().find((p) => p.url().includes(':8097')) || b.contexts()[0].pages()[0];

if (cmd === 'login') {
  const pw = readFileSync(process.env.DEVPW, 'utf8').trim();
  if (page.url().includes('login')) {
    await page.fill('#txtManualName', process.env.JF_USER || 'dev');
    await page.fill('#txtManualPassword', pw);
    await page.click('.manualLoginForm button[type=submit]');
    await page.waitForTimeout(4000);
  }
  const uid = await page.evaluate(() => JSON.parse(localStorage.getItem('jellyfin_credentials') || '{}').Servers?.[0]?.UserId);
  await page.evaluate(() => localStorage.setItem('layout', 'tv'));
  await page.evaluate(() => { location.hash = '#/home'; location.reload(); });
  await page.waitForTimeout(6000);
  console.log('logged in as', uid, '→', page.url());
} else if (cmd === 'css') {
  const css = readFileSync(new URL('./theme.css', import.meta.url), 'utf8');
  await page.evaluate((css) => {
    // drop the server-provided copy so only the live one applies
    document.querySelectorAll('link[href*="Branding/Css"], style#cssBranding').forEach((n) => n.remove());
    document.querySelectorAll('style:not(#jellyssoca-live)').forEach((n) => { if (n.textContent.includes('jellyssoca')) n.remove(); });
    let s = document.getElementById('jellyssoca-live');
    if (!s) { s = document.createElement('style'); s.id = 'jellyssoca-live'; }
    document.head.appendChild(s); // always last, so it wins
    s.textContent = css;
  }, css);
  await page.waitForTimeout(1200);
  console.log('css injected', css.length);
} else if (cmd === 'go') {
  await page.evaluate((r) => { location.hash = '#' + r; }, arg);
  await page.waitForTimeout(4500);
  console.log(page.url());
} else if (cmd === 'eval') {
  console.log(JSON.stringify(await page.evaluate(readFileSync(arg, 'utf8')), null, 1));
}
await b.close().catch(() => {});
