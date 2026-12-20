#!/usr/bin/env bash
# Preflight for staging-preview.yml (job preflight). Uses no secrets and runs
# no code from the branch: it only reads the branch's git objects.
#
# Passes (exit 0) only when the branch can get a front-end-only preview:
#   - the name matches ^(hdesk|shared)/[a-z0-9._-]+$ and is a valid git
#     branch name;
#   - the branch exists on <remote>;
#   - the branch changes nothing under supabase/ since it left master (its
#     merge base with master). A branch with migrations or Edge Function
#     changes uses Staging test branch instead.
# Unlike Staging test branch, the branch need not contain the latest master:
# a preview never touches the database, and an autopilot part stacked on an
# open pull request's branch must be previewable too.
#
# Usage: bin/ci/check-branch-for-preview.sh <remote> <branch>
#
# On success it appends to $GITHUB_OUTPUT (when set):
#   sha=<the branch's full commit SHA, the one deployed>
#   preview=<the preview folder: the branch name with / changed to ->
set -euo pipefail

remote="${1:?usage: check-branch-for-preview.sh <remote> <branch>}"
branch="${2:?usage: check-branch-for-preview.sh <remote> <branch>}"
output="${GITHUB_OUTPUT:-/dev/null}"
summary="${GITHUB_STEP_SUMMARY:-/dev/null}"
export LC_ALL=C

fail() {
  echo "::error::$1 Nothing was deployed."
  {
    echo "### Staging preview: preflight FAILED"
    echo "$1"
  } >> "$summary"
  exit 1
}

# The name is checked before git ever sees it.
if ! [[ "$branch" =~ ^(hdesk|shared)/[a-z0-9._-]+$ ]] \
   || ! git check-ref-format "refs/heads/$branch"; then
  fail "The branch name must look like hdesk/<words> or shared/<words> (lowercase letters, digits, . _ -). Put just the branch name in the ref box."
fi

sha="$(git ls-remote "$remote" "refs/heads/$branch" | cut -f1)"
[ -n "$sha" ] || fail "Branch $branch does not exist on GitHub. Push it first."
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || fail "Could not read a full commit SHA for $branch."

git fetch --no-tags --quiet "$remote" \
  "+refs/heads/master:refs/remotes/$remote/master" \
  "+refs/heads/$branch:refs/remotes/$remote/staging-preview-branch"
master_sha="$(git rev-parse --verify "refs/remotes/$remote/master^{commit}")"
fetched="$(git rev-parse --verify "refs/remotes/$remote/staging-preview-branch^{commit}")"
if [ "$fetched" != "$sha" ]; then
  fail "Branch $branch moved while it was being checked (${sha:0:12} -> ${fetched:0:12}). Run this workflow again."
fi

base="$(git merge-base "$master_sha" "$sha")" || fail "Branch $branch shares no history with master."
changed="$(git diff --no-renames --name-only "$base" "$sha" -- supabase/)"
if [ -n "$changed" ]; then
  fail "Branch $branch changes files under supabase/ (${changed//$'\n'/, }). A preview shares the staging database, so use Staging test branch for this branch."
fi

preview="${branch/\//-}"
{
  echo "sha=$sha"
  echo "preview=$preview"
} >> "$output"
behind="$(git rev-list --count "$sha..$master_sha")"
if [ "$behind" -gt 0 ]; then
  echo "::warning::Branch $branch is $behind commits behind master, so its preview runs older front-end code against the current staging database. Merge master first unless it is stacked on an open pull request."
fi
{
  echo "### Staging preview: \`$branch\`"
  echo "- Commit: \`$sha\` ($behind commits behind master \`${master_sha:0:12}\`)"
  echo "- No changes under \`supabase/\` since it left master."
  echo "- Preview folder: \`preview/$preview/\`"
} >> "$summary"
echo "Preflight passed for $branch at ${sha:0:12}: preview/$preview/."
