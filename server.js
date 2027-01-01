// A tiny local web server. Browsers refuse to load JavaScript modules straight
// from disk, so the app needs one. It only answers requests from this computer
// and never uses the internet.

import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { exec } from 'node:child_process';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PORT = Number(process.env.PORT ?? 4820); // progress is stored per port, so keep it fixed
const URL_TEXT = `http://localhost:${PORT}`;
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
};
const PUBLIC = /^(index\.html|src[\\/].+|styles[\\/].+|assets[\\/].+)$/;

const openBrowser = () => {
  if (!process.argv.includes('--no-open') && process.platform === 'win32') exec(`start "" "${URL_TEXT}"`);
};

const server = createServer(async (request, response) => {
  try {
    const path = decodeURIComponent(new URL(request.url, URL_TEXT).pathname);
    const file = normalize(path === '/' ? 'index.html' : path.slice(1));
    if (file.startsWith('..') || file.includes(`..${sep}`) || !PUBLIC.test(file)) throw new Error('not found');
    const body = await readFile(join(ROOT, file));
    response.writeHead(200, {
      'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache',
    });
    response.end(body);
  } catch {
    response.writeHead(404, { 'Content-Type': 'text/plain' });
    response.end('Not found');
  }
});

server.on('error', (error) => {
  if (error.code !== 'EADDRINUSE') throw error;
  console.log(`Port ${PORT} is already in use. The trainer is probably running: ${URL_TEXT}`);
  openBrowser();
});
server.listen(PORT, 'localhost', () => {
  console.log(`Ouk Chaktrang Trainer is running at ${URL_TEXT}`);
  console.log('Close this window to stop it.');
  openBrowser();
});
