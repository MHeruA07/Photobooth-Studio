#!/usr/bin/env node
/**
 * Server lokal tanpa dependensi untuk menjalankan Photobooth secara OFFLINE.
 * Akses kamera di browser hanya diizinkan pada http://localhost atau HTTPS,
 * sehingga aplikasi dijalankan lewat server ini (bukan dibuka langsung sebagai file).
 *
 * Pemakaian:  node server.js [--port 8080] [--host 127.0.0.1] [--open]
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const args = process.argv.slice(2);
const arg = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : def;
};
const PORT = Number(arg('port', process.env.PORT || 8080));
const HOST = arg('host', '127.0.0.1');
const OPEN = args.includes('--open');
const ROOT = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.md': 'text/markdown; charset=utf-8',
  '.woff2': 'font/woff2',
};

const BLOCKED = ['server.js', 'package.json', '.git', 'node_modules'];

const server = http.createServer((req, res) => {
  try {
    let urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (urlPath.endsWith('/')) urlPath += 'index.html';
    const filePath = path.normalize(path.join(ROOT, urlPath));
    const rel = path.relative(ROOT, filePath);

    if (rel.startsWith('..') || BLOCKED.some((b) => rel === b || rel.startsWith(b + path.sep))) {
      res.writeHead(403).end('Forbidden');
      return;
    }

    fs.stat(filePath, (err, stat) => {
      if (err || !stat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404 — tidak ditemukan');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Content-Length': stat.size,
        'Cache-Control': 'no-cache',
        'X-Content-Type-Options': 'nosniff',
        // Izinkan kamera hanya untuk origin ini
        'Permissions-Policy': 'camera=(self)',
      });
      fs.createReadStream(filePath).pipe(res);
    });
  } catch {
    res.writeHead(400).end('Bad request');
  }
});

server.on('error', (e) => {
  if (e.code === 'EADDRINUSE') {
    console.error(`\n  Port ${PORT} sudah dipakai. Kemungkinan server sudah berjalan, atau jalankan: node server.js --port 8081\n`);
  } else console.error(e);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  const url = `http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`;
  console.log('\n  ┌──────────────────────────────────────────────┐');
  console.log('  │  PHOTOBOOTH STUDIO — server lokal aktif       │');
  console.log('  └──────────────────────────────────────────────┘');
  console.log(`   Booth       : ${url}/index.html`);
  console.log(`   Panel admin : ${url}/admin.html   (PIN bawaan 1234)`);
  console.log('   Tekan Ctrl+C untuk berhenti.\n');
  if (OPEN) {
    const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
    exec(cmd);
  }
});
