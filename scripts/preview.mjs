import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { Readable } from 'node:stream';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { createD1 } from './local-d1.mjs';
import { readAssets } from './assets.mjs';
import { createApp } from '../src/worker.js';

const args = parseArgs({ options: { host: { type: 'string' }, port: { type: 'string' } }, strict: false }).values;
const host = args.host || '127.0.0.1';
const port = Number(args.port || process.env.PORT || 3000);
const sqliteDir = new URL('../.local/', import.meta.url);
mkdirSync(sqliteDir, { recursive: true });
const env = { DB: createD1(fileURLToPath(new URL('../drizzle/', import.meta.url)), fileURLToPath(new URL('campus.sqlite', sqliteDir))) };
const assets = readAssets();
const app = createApp((path) => Object.hasOwn(assets, path) ? assets[path] : null);

createServer(async (incoming, outgoing) => {
  try {
    const method = incoming.method || 'GET';
    const origin = 'http://' + (incoming.headers.host || `localhost:${port}`);
    const body = method === 'GET' || method === 'HEAD' ? undefined : Readable.toWeb(incoming);
    const request = new Request(new URL(incoming.url, origin), { method, headers: incoming.headers, body, duplex: 'half' });
    const response = await app.fetch(request, env);
    const headers = Object.fromEntries(response.headers);
    const cookies = response.headers.getSetCookie();
    if (cookies.length) headers['set-cookie'] = cookies;
    outgoing.writeHead(response.status, headers);
    if (response.body) Readable.fromWeb(response.body).pipe(outgoing);
    else outgoing.end();
  } catch (error) {
    console.error(error);
    if (!outgoing.headersSent) outgoing.writeHead(500);
    outgoing.end();
  }
}).listen(port, host, () => console.log(`Campus Cloud on http://${host}:${port}`));
