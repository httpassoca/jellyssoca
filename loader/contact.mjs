import { chromium } from 'playwright-core'; import { readdirSync, readFileSync } from 'node:fs';
const dir = process.argv[2]; const files = readdirSync(dir).filter(f => f.endsWith('.png')).sort();
const imgs = files.map(f => `<figure><img src="data:image/png;base64,${readFileSync(dir + '/' + f).toString('base64')}"><figcaption>${f}</figcaption></figure>`).join('');
const d = `${process.env.HOME}/.cache/ms-playwright`; const cr = readdirSync(d).filter(x => x.startsWith('chromium-')).sort().pop();
const b = await chromium.launch({ executablePath: `${d}/${cr}/chrome-linux64/chrome` }); const p = await b.newPage({ viewport: { width: 1340, height: 700 } });
await p.setContent(`<body style="margin:0;background:#100f10;color:#859085;font:12px monospace;display:flex;flex-wrap:wrap;gap:12px;padding:12px">${imgs}<style>figure{margin:0}img{width:320px;border:1px solid #333}</style></body>`);
await p.screenshot({ path: process.argv[3], fullPage: true }); await b.close();
