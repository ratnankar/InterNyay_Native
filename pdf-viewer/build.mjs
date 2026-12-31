import { readFileSync, writeFileSync } from 'node:fs'
import { build } from 'esbuild'

const out = await build({ entryPoints: ['viewer.js'], bundle: true, minify: true, write: false, format: 'iife', target: 'es2020', define: { 'import.meta.url': '"https://internyay.local/"' }, logLevel: 'error' })
const css = readFileSync('node_modules/pdfjs-dist/web/pdf_viewer.css', 'utf8').match(/\.annotationLayer\{[\s\S]*?(?=\n\.(?:annotationEditorLayer|hiddenCanvasElement|xfaLayer)\b)/)?.[0] || ''
const page = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,minimum-scale=1,maximum-scale=5,user-scalable=yes"><style>
html{background:#e6ebf3;-webkit-text-size-adjust:100%}html[data-dark=true]{background:#0a1020}body{margin:0;font-family:sans-serif}
#pages{display:flex;flex-direction:column;gap:10px;padding:10px 8px 40px;max-width:900px;margin:0 auto}
.page{position:relative;background:#fff;box-shadow:0 2px 10px rgba(10,22,40,.16);overflow:hidden}.page canvas{width:100%;height:100%;display:block}
#message{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;color:#566176;font-size:16px}#message[hidden]{display:none}
${css}
.annotationLayer{position:absolute;inset:0}
</style></head><body><div id="message">Loading PDF…</div><div id="pages"></div><script>${out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')}</script></body></html>`
writeFileSync('../assets/pdf-viewer.html', page)
console.log(Math.round(page.length / 1024), 'KB', css.length, 'css')
