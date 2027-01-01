#!/usr/bin/env bash
# Start or reuse a local replica, deploy Otherland, then bootstrap E2E identities.
# Fast mode: E2E_REUSE=1 skips deploy when the frontend already answers.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

export DO_NOT_TRACK=1
export PATH="${HOME}/.local/bin:${PATH}"

need() {
  if ! command -v "$1" >/dev/null 2>&1; then
    echo "$1 is required for the E2E suite." >&2
    exit 1
  fi
}

need icp
need ic-wasm
need mops
need node
need npm

replica_up() {
  curl -sf "http://127.0.0.1:8000/api/v2/status" >/dev/null 2>&1
}

frontend_up() {
  local url="${E2E_BASE_URL:-http://otherland_client.local.localhost:8000/}"
  curl -sf "$url" >/dev/null 2>&1
}

if ! replica_up; then
  echo "Starting local ICP network..."
  started=0
  for attempt in 1 2 3 4; do
    if npm run network:start; then
      started=1
      break
    fi
    echo "Local ICP network start failed (attempt ${attempt}/4); retrying..."
    sleep $((attempt * 8))
  done
  if [[ "$started" != "1" ]]; then
    echo "Local ICP network failed to start" >&2
    exit 1
  fi
  for _ in $(seq 1 40); do
    replica_up && break
    sleep 1
  done
fi

if ! replica_up; then
  echo "Local replica did not start on 127.0.0.1:8000" >&2
  exit 1
fi

if [[ "${E2E_REUSE:-}" == "1" ]] && frontend_up && [[ -f "$ROOT/.icp/cache/mappings/local.ids.json" ]]; then
  echo "Reusing the running replica and existing deployment."
else
  echo "Deploying administrator, user_node, and otherland_client..."
  npm run deploy
fi

echo "Topping up Administrator cycles for node provisioning..."
icp canister top-up administrator --amount 50T >/dev/null || true

echo "Bootstrapping E2E admin, Wasm, and directory nodes..."
node "$ROOT/scripts/e2e-bootstrap.mjs"

echo "E2E deploy ready: ${E2E_BASE_URL:-http://otherland_client.local.localhost:8000/}"
