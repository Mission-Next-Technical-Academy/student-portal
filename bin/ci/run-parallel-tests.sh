#!/usr/bin/env bash
# Runs Node test files in parallel and fails if any one fails.
#
# Usage: bin/ci/run-parallel-tests.sh <test.js> [<test.js> ...]
#
# Runs `node <file>` for each file, as many at a time as the machine has CPUs.
# Every test runs to the end, even after one fails. Each passing test prints
# one "pass" line; at the end each failing test prints its name, exit code and
# full output. Exit 0 only when every file ran and passed. Exit 1 when any
# failed, a file is listed twice, or a result is missing (a test that did not
# run must never look like a pass).
#
# Works on macOS's bash 3.2 and Linux: no `wait -n`, no mapfile, no GNU-only
# flags. `xargs -P` exists in both BSD and GNU xargs.
set -euo pipefail

if [ "${1:-}" = "--one" ]; then
  # Worker: run one test, keep its output and exit code. Always exit 0 so
  # xargs keeps going; the parent reads the .rc file.
  # Results are named by list position, so no two files can share one.
  dir="$2"; key="$3"; file="$4"
  set +e
  node "$file" > "$dir/$key.log" 2>&1
  printf '%s\n' "$?" > "$dir/$key.rc"
  exit 0
fi

if [ "$#" -eq 0 ]; then
  echo "run-parallel-tests: no test files given" >&2
  exit 1
fi

dupes="$(printf '%s\n' "$@" | sort | uniq -d)"
if [ -n "$dupes" ]; then
  echo "run-parallel-tests: listed more than once: $dupes" >&2
  exit 1
fi
for file in "$@"; do
  case "$file" in
    *[[:space:]]*) echo "run-parallel-tests: no spaces allowed in a test path: $file" >&2; exit 1 ;;
  esac
done

jobs="$(nproc 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 4)"
work="$(mktemp -d "${TMPDIR:-/tmp}/ci-tests.XXXXXX")"
trap 'rm -rf "${work:?}"' EXIT

echo "Running $# test files, $jobs at a time"
i=0
for file in "$@"; do
  i=$((i + 1))
  printf '%s %s\n' "$i" "$file"
done | xargs -n 2 -P "$jobs" bash "$0" --one "$work"

passed=0
failed=""
i=0
for file in "$@"; do
  i=$((i + 1))
  key="$i"
  rc="$(cat "$work/$key.rc" 2>/dev/null || echo missing)"
  if [ "$rc" = "0" ]; then
    passed=$((passed + 1))
    echo "pass  $file"
  else
    failed="$failed $i:$file"
  fi
done

count_failed=$(( $# - passed ))
echo "== Tests: $# run, $passed passed, $count_failed failed =="
if [ "$count_failed" -eq 0 ]; then
  exit 0
fi

names=""
for entry in $failed; do
  key="${entry%%:*}"; file="${entry#*:}"
  names="$names $file"
  rc="$(cat "$work/$key.rc" 2>/dev/null || echo missing)"
  echo
  echo "---- FAIL $file (exit $rc) ----"
  cat "$work/$key.log" 2>/dev/null || echo "(no output: the test did not run)"
done
echo
echo "FAIL: $count_failed test file(s) failed:$names" >&2
exit 1
