#!/usr/bin/env bash
set -eu
cd "$(git rev-parse --show-toplevel)"
if [ "$(git branch --show-current)" = platform ] && [ -z "$(git status --porcelain)" ]; then
  git pull --ff-only origin platform || echo "Preview: sync unavailable; using current checkout."
fi
if ! python3 -c 'import socket; s=socket.socket(); s.settimeout(1); exit(s.connect_ex(("127.0.0.1",8000)) != 0)'; then
  nohup python3 -m http.server 8000 --bind 0.0.0.0 >/tmp/myrights-preview.log 2>&1 </dev/null &
fi
echo "Preview available at http://localhost:8000 (keep forwarded port Private)."
