#!/usr/bin/env bash
# Deterministic, read-only gate for pull requests and deployments.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo '== No file under portal/ or ui/ names the production project (except portal/supabase-config.js) =='
# shellcheck source=lib/targets.sh
. "$ROOT/bin/lib/targets.sh"
# shellcheck source=lib/production-scan.sh
. "$ROOT/bin/lib/production-scan.sh"
production_hits="$(production_ref_hits "$ROOT" "$PRODUCTION_REF")"
if [ -n "$production_hits" ]; then
  echo "$production_hits" >&2
  echo "FAIL: the files above hard-code the production project. Only portal/supabase-config.js may." >&2
  exit 1
fi
echo 'pass: no hard-coded production project outside portal/supabase-config.js'
bash tests/production-scan.test.sh

echo '== JavaScript syntax =='
find portal ui -type f -name '*.js' -print0 | xargs -0 -n1 node --check

echo '== Portal module render =='
node bin/portal-check.js

echo '== Help Desk curriculum minutes =='
node bin/its-curriculum-check.js

echo '== Simulator route render and navigation =='
node bin/render_all.js

echo '== SOC entity identity lint (strict, read-only) =='
node scripts/soc-entity-identity-lint.js --strict --no-write

echo "== New migrations are dated after master's newest =="
bash bin/ci/check-migration-order.sh

echo '== Every public table and view has a grant or a revoke all =='
bash bin/ci/check-table-grants.sh

echo '== Every .claude/rules file is in the CLAUDE.md rules index =='
bash bin/ci/check-rules-index.sh

echo '== Diff whitespace =='
git diff --check

echo '== IAM SSH access review =='
node portal/imported-labs/mission-next-labs/scripts/iam-review-check.mjs

echo '== Parallel test runner self-test =='
bash tests/run-parallel-tests.test.sh

echo '== Node tests (in parallel; every file runs, any failure fails the gate) =='
# Add each new test file here as `node tests/<name>.test.js`, under the heading
# it belongs to. Many tests check that their own line is here in that form.
# bin/ci/run-parallel-tests.sh runs them all at once, prints every failing
# test's output at the end and exits non-zero if any test fails.
node_test_list="$(cat <<'NODE_TESTS'
# Test-account progress reset (admin RPC calls, browser-state clearing)
node tests/test-account-reset.test.js
# E2E private answers folder (git-ignored, main checkout)
node tests/e2e-private-dir.test.js
# Module card states
node tests/module-card-state.test.js
node tests/module-nav-lock.test.js
# Version tags: the deploy writes them; source pages say ?v=auto
node tests/stamp-asset-tags.test.js
# Shared header and module top bar menu
node tests/shared-header-menu.test.js
# SOC Instructor Guide tab (no guide content shipped; SOC staff only)
node tests/soc-instructor-guide.test.js
# Help Desk module order (display numbers and weeks)
node tests/hdesk-module-order.test.js
# Help Desk returned-lab resubmit
node tests/hdesk-returned-lab-resubmit.test.js
node tests/hdesk-module-page-states.test.js
node tests/hdesk-capstone-review.test.js
node tests/hdesk-capstone-records.test.js
# Help Desk readings: Mark as done (helper, every page, SOC unchanged)
node tests/hdesk-readings-done.test.js
node tests/hdesk-customer-notes-first-mention.test.js
# Help Desk capstone gate (Module 12 card, list, seed against the pages)
node tests/hdesk-capstone-gate.test.js
# Generate Diploma: test accounts get a watermarked TEST PREVIEW
node tests/diploma-test-preview.test.js
# Generic Assessment Lab box saves honestly and locks while waiting
node tests/module-assessment-submit.test.js
# Coach labs survive reload and relaunch (Help Desk + SOC Module 1)
node tests/coach-reload-resume.test.js
node tests/coach-step-advance-race.test.js
# Help Desk coach panel keeps Windows wording; SOC stays neutral
node tests/neutral-terminology-coach-panel.test.js
# Help Desk HD-2101 scenario (regression test; kept for Module 8)
node tests/hdesk-m01-practice.test.js
# Help Desk console features: off by default, each one on per ticket
node tests/hdesk-console-features.test.js
node tests/hdesk-m02-console-features.test.js
# Module 2: the Assets screen and request tools
node tests/hdesk-m02-console-assets.test.js
node tests/hdesk-m03-console-features.test.js
node tests/hdesk-m04-console-features.test.js
node tests/hdesk-m05-console-a.test.js
node tests/hdesk-m05-console-b.test.js
node tests/hdesk-m05-settings-screens.test.js
node tests/hdesk-m05-admin-tools.test.js
node tests/hdesk-m05-sim.test.js
node tests/hdesk-m06-console-a.test.js
node tests/hdesk-m06-console-b.test.js
node tests/hdesk-m06-guided-lab.test.js
node tests/hdesk-m06-practice-tickets.test.js
node tests/hdesk-m06-screens-b.test.js
node tests/hdesk-m06-page.test.js
node tests/hdesk-m06-player.test.js
node tests/hdesk-m06-prove.test.js
node tests/hdesk-m06-screens-a.test.js
node tests/hdesk-m07-console-a.test.js
node tests/hdesk-m07-console-b.test.js
node tests/hdesk-m07-screens-a.test.js
node tests/hdesk-m07-screens-b.test.js
node tests/hdesk-m08-console-a.test.js
node tests/hdesk-m09-console-a.test.js
node tests/hdesk-m09-console-b.test.js
node tests/hdesk-m09-network-screens.test.js
node tests/hdesk-m09-guided-lab.test.js
node tests/hdesk-m09-training-router.test.js
node tests/hdesk-m09-content.test.js
node tests/hdesk-m09-practice-tickets.test.js
node tests/hdesk-m08-console-b.test.js
node tests/hdesk-m08-console-c.test.js
node tests/hdesk-m08-guided-lab.test.js
node tests/hdesk-m08-practice-tickets.test.js
node tests/hdesk-m08-page.test.js
node tests/hdesk-m08-player.test.js
node tests/hdesk-m08-console-d.test.js
node tests/hdesk-m09-page.test.js
node tests/hdesk-m09-player.test.js
node tests/hdesk-m10-page.test.js
node tests/hdesk-m10-player.test.js
node tests/hdesk-m11-page.test.js
node tests/hdesk-m11-player.test.js
node tests/hdesk-m12-page.test.js
node tests/hdesk-m12-practice-exams.test.js
node tests/hdesk-m07-guided-lab.test.js
node tests/hdesk-m07-practice-tickets.test.js
node tests/hdesk-m07-content.test.js
node tests/hdesk-m07-page.test.js
node tests/hdesk-m07-player.test.js
node tests/hdesk-m07-prove.test.js
node tests/hdesk-m08-prove.test.js
node tests/hdesk-m09-prove.test.js
node tests/hdesk-m10-console-a.test.js
node tests/hdesk-m10-console-b.test.js
node tests/hdesk-m10-guided-lab.test.js
node tests/hdesk-m10-practice-tickets.test.js
node tests/hdesk-m10-prove.test.js
node tests/hdesk-m10-screens.test.js
node tests/hdesk-m11-prove.test.js
node tests/hdesk-m11-console-a.test.js
node tests/hdesk-m11-console-b.test.js
node tests/hdesk-m11-console-c.test.js
node tests/hdesk-m12-console.test.js
node tests/hdesk-m11-practice-tickets.test.js
node tests/hdesk-m11-guided-lab.test.js
node tests/hdesk-m05-guided-lab.test.js
node tests/hdesk-m05-practice-tickets.test.js
node tests/hdesk-m05-page.test.js
node tests/hdesk-m05-player.test.js
node tests/hdesk-m05-prove.test.js
node tests/hdesk-m04-vm-screen.test.js
node tests/hdesk-m04-guided-labs.test.js
node tests/hdesk-m04-practice-tickets.test.js
node tests/hdesk-m04-page.test.js
node tests/hdesk-m04-player.test.js
node tests/hdesk-m04-prove.test.js
node tests/hdesk-m03-guided-lab.test.js
node tests/hdesk-m03-sim.test.js
node tests/hdesk-m03-practice-tickets.test.js
node tests/hdesk-m03-page.test.js
node tests/hdesk-m03-player.test.js
node tests/hdesk-m02-guided-lab.test.js
node tests/hdesk-m02-practice-tickets.test.js
node tests/hdesk-m02-page.test.js
node tests/hdesk-m02-player.test.js
node tests/hdesk-learn-engine.test.js
node tests/hdesk-flashcards.test.js
node tests/hdesk-tasks-left-prove-lock.test.js
node tests/hdesk-m02-prove.test.js
node tests/hdesk-m03-prove.test.js
node tests/hdesk-m01-guided-lab.test.js
node tests/hdesk-m01-practice-tickets.test.js
node tests/hdesk-m01-ticket-1d.test.js
node tests/hdesk-note-invisible-chars.test.js
node tests/hdesk-sim-nav.test.js
node tests/hdesk-sim-only-areas.test.js
node tests/hdesk-m01-orientation.test.js
node tests/hdesk-m01-lessons.test.js
node tests/welcome-first-name.test.js
node tests/orientation-tour.test.js
node tests/modal-overlays.test.js
node tests/hdesk-m01-checks.test.js
node tests/hdesk-m01-practice-lab.test.js
node tests/case-state-save-result.test.js
# Help Desk Prove It mode: no coach, no answers, machine state
node tests/hdesk-prove-mode.test.js
node tests/hdesk-student-name-display.test.js
# Help Desk Prove It Submit: honest save, faculty review, no score
node tests/hdesk-prove-submit.test.js
node tests/hdesk-prove-resubmit-fresh-log.test.js
node tests/hdesk-faculty-grading.test.js
# Admin Student Detail: every enrolled student can be opened
node tests/admin-student-detail-list.test.js
node tests/transcript-module-hours.test.js
node tests/transcript-records-text.test.js
node tests/hdesk-prove-auto-score-sheet.test.js
# SOC Prove It: server recommendation on the Submission Sheet
node tests/soc-prove-server-recommendation.test.js
node tests/signout-prove-caches.test.js
# Sign Out warns about simulator drafts; simulator activity counts as activity
node tests/signout-simulator-work.test.js
# Sign-out saves simulator drafts to the account and sign-in restores them
node tests/signout-simulator-drafts.test.js
# Modules 3 and 4: their submit tests also check the soc-prove payload.
node tests/m03-incident-resolutions.test.js
node tests/soc-m04-assessment-submit.test.js
# M03 normalization lab re-wire
node tests/m03-normalization-lab-rewire.test.js
node tests/m03-incident-unlink.test.js
# Prove It below-pass save and submitted latch
node tests/below-pass-prove-it.test.js
# M01 UAT fixes
node tests/m01-uat-fixes.test.js
# Ticket missing-list live refresh
node tests/case-record-live-panel.test.js
# M02 Prove It title
node tests/m02-prove-it-title.test.js
# Reviewed below-pass Prove It
node tests/below-pass-review-state.test.js
# Live refresh
node tests/live-refresh.test.js
# Case-state unload recovery
node tests/case-state-unload-recovery.test.js
# Sign-out clears local student state
node tests/signout-clears-local-state.test.js
# Faculty roster
node tests/faculty-roster.test.js
# Grading badge counts only gradable Prove It
node tests/grading-badge.test.js
node tests/staff-lab-labels.test.js
# Approved below pass
node tests/approved-below-pass.test.js
# Suggested teacher notes need a tick; See all labs on every Lab Attempts row
node tests/admin-prefill-confirm.test.js
node tests/login-announcements.test.js
# Admin Submission Sheet
node tests/admin-submission-sheet.test.js
# Lab evidence files
node tests/hdesk-evidence-upload.test.js
node tests/lab-attempt-evidence-panel.test.js
node tests/soc-m12-capstone-risks.test.js
# Staging automation scripts and workflow boundaries (offline, throwaway git repos)
node tests/staging-sync-scripts.test.js
node tests/ci-scripts.test.js
# M360 Wave 6 navigation actions workflow
node tests/m360-wave6-navigation-actions-check.test.js
# SOC Pablo QA tests (PR #277)
node tests/instructor-help.test.js
node tests/soc-knowledge-check-retry.test.js
node tests/soc-formative-practice.test.js
node tests/soc-m02-knowledge-reset.test.js
node tests/soc-m03-knowledge-reset.test.js
node tests/soc-m04-lesson-reset.test.js
node tests/soc-m06-lesson-reset.test.js
node tests/soc-m08-lesson-reset.test.js
node tests/soc-m07-practice.test.js
node tests/soc-m09-practice.test.js
node tests/soc-m09-practice-runtime.test.js
node tests/soc-m10-learn-practice.test.js
node tests/soc-m11-formative-persistence.test.js
node tests/soc-m12-practice-runtime.test.js
node tests/soc-learn-practice-pending.test.js
node tests/m01-lesson-recheck.test.js
node tests/soc-m01-lesson-content.test.js
node tests/soc-m05-lesson-version.test.js
node tests/soc-m10-m11-lesson-reading.test.js
node tests/soc-m07-m09-lesson-content.test.js
# SOC guided steps, assessment consoles, instructor review and capstone coverage
node tests/capstone-traceability.test.js
node tests/guided-lab-console-guide.test.js
node tests/m03-alert-dispositions.test.js
node tests/soc-m04-assessment-console.test.js
node tests/soc-m04-intel-verdicts.test.js
node tests/soc-m05-assessment-console.test.js
node tests/soc-m05-assessment-submit.test.js
node tests/soc-m07-assessment-network-ui.test.js
node tests/soc-m11-alert-dispositions.test.js
node tests/soc-telemetry-sprint6.test.js
NODE_TESTS
)"
set --
while IFS= read -r line; do
  case "$line" in
    ''|'#'*) continue ;;
  esac
  file="${line#node }"
  if [ "node $file" != "$line" ] || [ "${file#tests/}" = "$file" ] || [ "${file%.test.js}" = "$file" ] || [ "${file#* }" != "$file" ]; then
    echo "FAIL: not a 'node tests/<name>.test.js' line in the test list: $line" >&2
    exit 1
  fi
  set -- "$@" "$file"
done <<EOF_LIST
$node_test_list
EOF_LIST
bash bin/ci/run-parallel-tests.sh "$@"
