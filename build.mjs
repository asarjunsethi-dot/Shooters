// Bundles the game into one self contained page: dist/index.html
import { build } from 'esbuild';
import fs from 'node:fs';
const out = await build({ entryPoints: ['src/main.ts'], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, legalComments: 'none' });
const js = out.outputFiles[0].text.replaceAll('</script', '<\\/script');
const page = fs.readFileSync('web/index.html', 'utf8');
if (!page.includes('/*GAME*/')) throw Error('placeholder missing');
fs.mkdirSync('dist', { recursive: true });
fs.writeFileSync('dist/index.html', page.replace('/*GAME*/', () => js));
console.log('dist/index.html', fs.statSync('dist/index.html').size, 'bytes');
