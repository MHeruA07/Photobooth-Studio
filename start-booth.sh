#!/usr/bin/env bash
# Photobooth Studio — jalankan server lokal (Linux / macOS)
cd "$(dirname "$0")"
if command -v node >/dev/null 2>&1; then
  node server.js --port 8080 --open
elif command -v python3 >/dev/null 2>&1; then
  echo "Node.js tidak ditemukan, memakai Python http.server di http://localhost:8080"
  python3 -m http.server 8080 --bind 127.0.0.1
else
  echo "Pasang Node.js (https://nodejs.org) atau Python 3 terlebih dahulu."
  exit 1
fi
