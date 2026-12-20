#!/bin/sh
set -eu
cd "$(dirname "$0")"
node_ready() {
  command -v npm >/dev/null 2>&1 &&
  command -v node >/dev/null 2>&1 &&
  node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 24 ? 0 : 1)'
}
if [ -n "${NODE_BIN_DIR:-}" ]; then
  export PATH="$NODE_BIN_DIR:$PATH"
fi
if ! node_ready; then
  export PATH="$HOME/.local/share/grid-jobs/node/bin:$PATH"
fi
if ! node_ready; then
  printf '%s\n' 'Node.js 24+ and npm are required.' >&2
  exit 1
fi
npm ci
npm run build
exec node --env-file-if-exists=../.env --env-file-if-exists=.env backend/local/server.ts
