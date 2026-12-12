import { copyFileSync, cpSync, mkdirSync } from 'node:fs';
import { build } from 'esbuild';
import { readAssets } from './assets.mjs';

const files = Object.fromEntries(Object.entries(readAssets()).map(([path, { type, body }]) => [path, { type, base64: body.toString('base64') }]));
const contents = `import { createApp } from './src/worker.js';
const assets = ${JSON.stringify(files)};
export default createApp((path) => {
  const file = Object.hasOwn(assets, path) && assets[path];
  return file ? { type: file.type, body: Uint8Array.from(atob(file.base64), (char) => char.charCodeAt(0)) } : null;
});`;

await build({
  stdin: { contents, resolveDir: process.cwd(), sourcefile: 'worker-entry.js' },
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2024',
  outfile: 'dist/server/index.js',
  legalComments: 'none',
});

mkdirSync('dist/.openai', { recursive: true });
copyFileSync('.openai/hosting.json', 'dist/.openai/hosting.json');
cpSync('drizzle', 'dist/drizzle', { recursive: true });
const { default: app } = await import('../dist/server/index.js');
const response = await app.fetch(new Request('https://campus.example/'), {});
if (response.status !== 200 || !(await response.text()).includes('Quản lý Sinh viên')) throw new Error('Generated Worker failed its HTML smoke check.');
console.log('Worker bundle validated');
