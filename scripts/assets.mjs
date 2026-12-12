import { readFileSync, readdirSync } from 'node:fs';
import { extname } from 'node:path';

const types = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const clientFiles = [
  'app.js', 'icons.js', 'dashboard.js', 'records.js', 'admin.js',
  'style.css', 'records.css', 'admin.css',
];

export function readAssets() {
  const folder = new URL('../src/', import.meta.url);
  const files = [
    ['/index.html', 'index.html'],
    ...clientFiles.map((name) => ['/assets/' + name, name]),
    ...readdirSync(new URL('assets/', folder)).map((name) => ['/assets/' + name, 'assets/' + name]),
  ];
  return Object.fromEntries(files.map(([url, name]) => [url, {
    body: readFileSync(new URL(name, folder)),
    type: types[extname(name)],
  }]));
}
