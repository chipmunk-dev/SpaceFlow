#!/bin/sh
set -eu
fingerprint="$(sha256sum package.json package-lock.json)"
if [ ! -x node_modules/.bin/vite ] || [ "$(cat node_modules/.spaceflow-deps 2>/dev/null || true)" != "$fingerprint" ]; then
    npm ci --no-fund --no-audit
    printf '%s' "$fingerprint" > node_modules/.spaceflow-deps
fi
exec npm run dev
