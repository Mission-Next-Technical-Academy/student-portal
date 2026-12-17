#!/usr/bin/env bash
# Self-test for bin/ci/run-parallel-tests.sh: the parallel test gate must
# fail when any test fails, show that test's name and output, and refuse a
# duplicate entry. Uses throwaway test files in a temp folder.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
RUN="$ROOT/bin/ci/run-parallel-tests.sh"
tmp="$(mktemp -d "${TMPDIR:-/tmp}/run-parallel-test.XXXXXX")"
trap 'rm -rf "${tmp:?}"' EXIT
cd "$tmp"

printf "console.log('fine');\n" > pass.test.js
printf "console.log('second');\n" > pass2.test.js
printf "console.log('BOOM-OUTPUT');\nprocess.exit(3);\n" > fail.test.js

fail() { echo "FAIL: $1" >&2; echo "$out" >&2; exit 1; }

# 1. All pass: exit 0 and a pass line for each.
out="$(bash "$RUN" pass.test.js pass2.test.js 2>&1)" || fail "all-pass run exited non-zero"
echo "$out" | grep -q '^pass  pass.test.js$' || fail "no pass line for pass.test.js"
echo "$out" | grep -q '2 run, 2 passed, 0 failed' || fail "wrong all-pass summary"

# 2. One fails among passes: non-zero exit, its name, exit code and output.
if out="$(bash "$RUN" pass.test.js fail.test.js pass2.test.js 2>&1)"; then fail "a failing test did not fail the run"; fi
echo "$out" | grep -q 'FAIL fail.test.js (exit 3)' || fail "failing test name or exit code missing"
echo "$out" | grep -q 'BOOM-OUTPUT' || fail "failing test output missing"
echo "$out" | grep -q '^pass  pass2.test.js$' || fail "tests after a failure did not run"

# 3. A missing file counts as a failure.
if out="$(bash "$RUN" pass.test.js missing.test.js 2>&1)"; then fail "a missing test file did not fail the run"; fi

# 4. A duplicate entry is refused.
if out="$(bash "$RUN" pass.test.js pass.test.js 2>&1)"; then fail "a duplicate entry was accepted"; fi

# 5. No files is refused.
if out="$(bash "$RUN" 2>&1)"; then fail "an empty list was accepted"; fi

echo "pass: parallel test runner fails on a failing, missing or duplicate test"
