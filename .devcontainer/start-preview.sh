#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
# Serialize start/attach hooks; release this lock before the server runs.
exec 9>/tmp/myrights-preview-start.lock
flock -w 30 9
if [ "${MYRIGHTS_PREVIEW_SKIP_SYNC:-0}" != 1 ] && [ "$(git branch --show-current)" = platform ] && [ -z "$(git status --porcelain)" ]; then
  git pull --ff-only origin platform || echo "Preview: sync unavailable; using current checkout."
fi
healthy() {
  curl --noproxy '*' --fail --silent --max-time 2 http://127.0.0.1:8000/index.html | cmp -s index.html -
}
if healthy; then
  echo "Preview is already healthy on port 8000."
  exit 0
fi
if python3 -c 'import socket; s=socket.socket(); s.settimeout(1); exit(s.connect_ex(("127.0.0.1",8000)) != 0)'; then
  echo "Port 8000 is occupied by a different or unhealthy service; no process was stopped." >&2
  exit 1
fi
# Use a new session with no attached terminal and no inherited lock.
setsid -f python3 -u .devcontainer/preview-server.py >/tmp/myrights-preview.log 2>&1 </dev/null 9>&-
for attempt in $(seq 1 20); do
  if healthy; then
    echo "Preview verified at http://localhost:8000 (keep forwarded port Private)."
    exit 0
  fi
  sleep 1
done
echo "Preview failed its HTTP readiness check." >&2
tail -n 20 /tmp/myrights-preview.log >&2
exit 1
