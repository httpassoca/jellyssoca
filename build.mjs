// Bundle the shell: dssoca tokens + vanilla components + our layout → dist/shell/jellyssoca.css,
// src/app.js (+ dssoca/vanilla.js) → dist/shell/jellyssoca.js.
import { build } from 'esbuild'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const dssoca = (f) => readFileSync(require.resolve(`dssoca/${f}`), 'utf8')
mkdirSync('dist/shell', { recursive: true })
await build({ entryPoints: ['src/app.js'], bundle: true, format: 'iife', minify: true, target: 'chrome90', outfile: 'dist/shell/jellyssoca.js', legalComments: 'none' })
const css = ['/* dssoca tokens */', dssoca('tokens.css'), '/* dssoca components */', dssoca('vanilla.css'), '/* jellyssoca layout */', readFileSync('src/app.css', 'utf8')].join('\n')
writeFileSync('dist/shell/jellyssoca.css', css)
console.log('built dist/shell:', readFileSync('dist/shell/jellyssoca.js').length, 'B js,', css.length, 'B css')
