#!/usr/bin/env bash
# Run from the repository root against a disposable, initialized PostgreSQL database.
set -euo pipefail
: "${TEST_DATABASE_URL:?Set TEST_DATABASE_URL to a disposable PostgreSQL database}"
tmp=$(mktemp -d)
pids=()
cleanup() {
  for pid in "${pids[@]}"; do kill "$pid" 2>/dev/null || true; done
  wait || true
  rm -f "$tmp/key.pem" "$tmp/cert.pem"
  rmdir "$tmp"
}
trap cleanup EXIT
export TEST_KEY="$tmp/key.pem" TEST_CERT="$tmp/cert.pem"
openssl req -x509 -newkey rsa:2048 -nodes -days 1 -subj '/CN=localhost' \
  -addext 'subjectAltName=IP:127.0.0.1' -keyout "$TEST_KEY" -out "$TEST_CERT" 2>/dev/null

export WRANGLER_SEND_METRICS=false
wrangler="$PWD/examples/postgres-todo/node_modules/.bin/wrangler"
start_worker() {
  local example="$1" port="$2"
  (
    cd "examples/$example"
    if [[ "$example" == postgres-todo ]]; then
      export CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_DB="$TEST_DATABASE_URL"
    fi
    exec "$wrangler" dev --local --ip 127.0.0.1 --port "$port" \
      --inspector-port "$((port + 1))" --show-interactive-dev-session=false
  ) &
  pids+=("$!")
}
start_worker object-storage 18988
start_worker postgres-todo 18990
for port in 18988 18990; do
  curl --fail --silent --show-error --retry 30 --retry-delay 1 --retry-connrefused \
    "http://127.0.0.1:$port/" --output /dev/null
done
node --test tests/ingress.test.mjs
