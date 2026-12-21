#!/usr/bin/env node
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import handler from '../api/review.js';
import workHandler from '../api/work.js';
import directivesHandler from '../api/directives.js';

const root = new URL('../public', import.meta.url).pathname;
const port = Number(process.env.PORT || 4173);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };

function bodyAdapter(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (chunk) => { data += chunk; });
    req.on('end', () => resolve(data));
  });
}

createServer(async (req, res) => {
  if ((req.url === '/api/review' || req.url === '/api/work') && (req.method === 'POST' || req.method === 'OPTIONS')) {
    req.body = await bodyAdapter(req);
    return (req.url === '/api/work' ? workHandler : handler)(req, res);
  }
  if (req.url?.startsWith('/api/directives') && (req.method === 'GET' || req.method === 'OPTIONS')) {
    return directivesHandler(req, res);
  }
  const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const requested = normalize(join(root, pathname === '/' ? 'index.html' : pathname));
  if (!requested.startsWith(root) || !existsSync(requested) || !statSync(requested).isFile()) {
    res.writeHead(404); return res.end('Not found');
  }
  res.writeHead(200, { 'content-type': types[extname(requested)] || 'text/plain' });
  res.end(readFileSync(requested));
}).listen(port, () => console.log(`TRUE dev server: http://localhost:${port}/demo.html`));
