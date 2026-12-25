// Tek dosyalık index.html üretir.
// Kullanım: node build.mjs <node_modules klasörü> [--dev] [--out <dosya>] [--giris <js>]
//   Gerekenler: three 0.188 ve esbuild. Yazı tipleri (Titan One, Baloo 2) bu klasördedir.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
const here = dirname(fileURLToPath(import.meta.url)), nm = resolve(process.argv[2] || join(here, 'node_modules')), dev = process.argv.includes('--dev'), arg = n => { const i = process.argv.indexOf(n); return i > 0 ? resolve(process.argv[i + 1]) : null; };
const hedef = arg('--out') || join(here, '..', 'index.html'), esbuild = createRequire(pathToFileURL(join(nm, 'x.js')))('esbuild'), r = f => readFileSync(join(here, f), 'utf8'), b64 = f => readFileSync(join(here, f)).toString('base64');
const out = await esbuild.build({ entryPoints: [arg('--giris') || join(here, 'main.js')], bundle: true, format: 'iife', minify: !dev, write: false, target: 'es2020', legalComments: 'none', alias: { K: here, three: join(nm, 'three/build/three.module.js') }, logLevel: 'warning', charset: 'utf8' });
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--'), css = existsSync(join(here, 'style.css')) ? (await esbuild.transform(r('style.css'), { loader: 'css', minify: !dev })).code : '';
const TR = 'U+0100-02FF,U+1E00-1EFF', fonts = [['SWTitle', 'titan.woff2', 400], ['SWTitle', 'titan-tr.woff2', 400, 'U+011E-011F,U+0131,U+015E-015F'], ['SWTitle', 'titan-inokta.woff', 400, 'U+0130'], ['SWBody', 'baloo-700.woff2', 700], ['SWBody', 'baloo-700-tr.woff2', 700, TR], ['SWBody', 'baloo-800.woff2', 800], ['SWBody', 'baloo-800-tr.woff2', 800, TR]].map(([n, f, w, ext]) => `@font-face{font-family:${n};font-weight:${w};font-display:block;src:url(data:font/${f.split('.').pop()};base64,${b64(f)}) format('${f.split('.').pop()}')${ext ? ';unicode-range:' + ext : ''}}`).join('\n');
const lic = `Sledwake GP\nCode, models, shaders, sounds and music were made for this game.\n\n=== three.js (MIT) ===\n${readFileSync(join(nm, 'three/LICENSE'), 'utf8')}\n=== Titan One (SIL OFL 1.1) ===\nThe dotted capital I (titan-inokta.woff) was made from the I and the full stop of this font and is under the same licence.\n${r('OFL-titan-one.txt')}\n=== Baloo 2 (SIL OFL 1.1) ===\n${r('OFL-baloo-2.txt')}`.replace(/--+/g, m => '='.repeat(m.length));
const html = `<!doctype html>
<html lang="en" translate="no"><head><meta charset="utf-8"><meta name="google" content="notranslate"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no"><title>Sledwake GP</title><meta name="description" content="Rocket sleds, snowballs and an ice track above the clouds. Three laps. Finish first."><meta name="theme-color" content="#4aa9f0"><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='7' fill='%234aa9f0'/%3E%3Cpath d='M4 23h19q5 0 5-5' fill='none' stroke='%232a2140' stroke-width='3.500' stroke-linecap='round'/%3E%3Cpath d='M5 12h15l5 8H7z' fill='%23e8232f' stroke='%232a2140' stroke-width='2' stroke-linejoin='round'/%3E%3Ccircle cx='13' cy='8' r='4.500' fill='%23fff' stroke='%232a2140' stroke-width='2'/%3E%3C/svg%3E">
<!--
${lic}
-->
<style>${fonts}
${css}</style></head>
<body><canvas id="gl"></canvas><div id="boot"><b>SLEDWAKE GP</b><i><u></u></i></div><noscript>This game needs JavaScript.</noscript><script>${js}</script></body></html>
`;
writeFileSync(hedef, html); console.log(hedef, (html.length / 1024).toFixed(0) + ' KB', /https?:\/\/(?!www\.w3\.org|scripts\.sil\.org|openfontlicense|github\.com)[^"'\s)]+/.exec(html.replace(/<!--[\s\S]*?-->/, ''))?.[0] || 'dış adres yok');
