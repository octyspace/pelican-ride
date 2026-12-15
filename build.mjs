import { build } from 'esbuild';
import { readFile, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';

const root = import.meta.dirname;

const { outputFiles } = await build({
  entryPoints: [path.join(root, 'src/main.js')],
  bundle: true,
  minify: true,
  legalComments: 'none',
  format: 'iife',
  target: 'es2020',
  write: false,
  logLevel: 'info',
});

const banner = '/*! PELICAN//RIDER 2077 — includes Three.js r187 (MIT, https://threejs.org) */\n';
const js = (banner + outputFiles[0].text).replace(/<\/script/gi, '<\\/script');
const template = await readFile(path.join(root, 'src/template.html'), 'utf8');
if (!template.includes('/*__INLINE_JS__*/')) throw new Error('template placeholder missing');

const outFile = path.join(root, 'index.html');
await writeFile(outFile, template.replace('/*__INLINE_JS__*/', () => js), 'utf8');
const info = await stat(outFile);
console.log(`built index.html (${(info.size / 1024).toFixed(0)} KB)`);
