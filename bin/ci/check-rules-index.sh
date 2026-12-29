#!/usr/bin/env bash
# Fails when a file in .claude/rules/ is not named in a table row of the
# CLAUDE.md "Domain rules index". Claude Code loads each rules file by its
# `paths:` front matter, but Codex reads only CLAUDE.md, so a file with no
# row is a rule Codex never opens. Only file names are compared: the rows
# describe their paths in prose. Read-only.
#
# Usage: bin/ci/check-rules-index.sh [<repository root>]
# Exit 0: every rules file has a row. Exit 1: one has not, or CLAUDE.md or
# the rules files are missing (nothing to compare must never look like a pass).
set -euo pipefail

root="${1:-$(cd "$(dirname "$0")/../.." && pwd)}"

cannot_check() {
  echo "Rules index could not be checked: $1" >&2
  exit 1
}

[ -f "$root/CLAUDE.md" ] || cannot_check "no CLAUDE.md in $root."
# Table rows only: a name that appears just in prose does not count.
rows="$(grep -E '^[[:space:]]*\|' "$root/CLAUDE.md" || true)"

count=0
failed=0
for file in "$root"/.claude/rules/*.md; do
  [ -f "$file" ] || continue
  count=$((count + 1))
  name=".claude/rules/${file##*/}"
  if ! grep -Fq -- "$name" <<< "$rows"; then
    echo "$name is not named in the rules index table in CLAUDE.md. Add a row: | <paths it covers> | \`$name\` |"
    failed=1
  fi
done

[ "$count" -gt 0 ] || cannot_check "no .claude/rules/*.md file in $root."
[ "$failed" -eq 0 ] || exit 1
echo "Rules index OK: $count rules files, each named in the CLAUDE.md index table."
