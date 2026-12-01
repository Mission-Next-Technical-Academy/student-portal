#!/usr/bin/env bash
# The production-reference scan (bin/lib/production-scan.sh) must fail when a
# portal or ui file other than portal/supabase-config.js names the production
# project, and must pass on the real tree. The planted cases use a made-up ref
# in a throwaway folder; nothing is written into the real portal/ or ui/.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=../bin/lib/targets.sh
. "$ROOT/bin/lib/targets.sh"
# shellcheck source=../bin/lib/production-scan.sh
. "$ROOT/bin/lib/production-scan.sh"

FAKE_REF='fakefakefakefakefake'
TMP="$(mktemp -d "${TMPDIR:-/tmp}/prod-scan-test.XXXXXX")"
cleanup() {
  case "$(basename "${TMP:?}")" in
    prod-scan-test.*) rm -rf "${TMP:?}" ;;
  esac
}
trap cleanup EXIT

failures=0
check() {
  # check <description> <expected> <actual>
  if [ "$2" = "$3" ]; then
    echo "  ok: $1"
  else
    echo "  FAIL: $1 (expected '$2', got '$3')" >&2
    failures=$((failures + 1))
  fi
}

# 1. The real tree is clean.
check "real tree names production only in portal/supabase-config.js" "" \
  "$(production_ref_hits "$ROOT" "$PRODUCTION_REF")"

# 2. A temp tree whose only mention is the allowed config file is clean.
mkdir -p "$TMP/portal" "$TMP/ui"
echo "const url = 'https://$FAKE_REF.supabase.co';" > "$TMP/portal/supabase-config.js"
echo "console.log('hello');" > "$TMP/portal/app.js"
echo "console.log('hello');" > "$TMP/ui/coach.js"
check "supabase-config.js alone is allowed" "" \
  "$(production_ref_hits "$TMP" "$FAKE_REF")"

# 3. A planted ref in a portal file is found, and only that file.
echo "const url = '$FAKE_REF';" > "$TMP/portal/planted.js"
check "planted ref in portal/ is reported" "$TMP/portal/planted.js" \
  "$(production_ref_hits "$TMP" "$FAKE_REF")"

# 4. A planted ref in a ui file is found too.
rm -f "${TMP:?}/portal/planted.js"
echo "const url = '$FAKE_REF';" > "$TMP/ui/planted.js"
check "planted ref in ui/ is reported" "$TMP/ui/planted.js" \
  "$(production_ref_hits "$TMP" "$FAKE_REF")"

# 5. The allowed path is matched literally: a look-alike name (dot replaced by
#    another character) is reported, while the real config file stays allowed.
rm -f "${TMP:?}/ui/planted.js"
echo "const url = '$FAKE_REF';" > "$TMP/portal/supabase-configXjs"
check "look-alike supabase-configXjs is reported, supabase-config.js stays allowed" \
  "$TMP/portal/supabase-configXjs" \
  "$(production_ref_hits "$TMP" "$FAKE_REF")"

if [ "$failures" -ne 0 ]; then
  echo "production-scan: $failures check(s) failed" >&2
  exit 1
fi
echo "production-scan: all checks passed"
