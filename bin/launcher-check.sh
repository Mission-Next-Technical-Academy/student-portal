#!/usr/bin/env bash
# Runs the same five checks, in the same order, as the "Local dev launcher"
# workflow (.github/workflows/local-dev-check.yml). Run it from anywhere:
#   bash bin/launcher-check.sh
# Serves files only; nothing here signs in or writes to a Supabase project.
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

steps=(
  "node tests/serve-override.test.js"
  "node tests/local-config.test.js"
  "node tests/supabase-target.test.js"
  "node tests/production-ref-consistency.test.js"
  "bash tests/dev-launcher.smoke.sh"
)

for cmd in "${steps[@]}"; do
  echo "== $cmd"
  if ! $cmd; then
    echo "LAUNCHER CHECK FAILED at: $cmd"
    exit 1
  fi
done

echo "LAUNCHER CHECK PASSED (${#steps[@]} of ${#steps[@]})"
