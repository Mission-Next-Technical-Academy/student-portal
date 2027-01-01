# SOC server-only scoring: staging through release

Updated 1 January 2027 for [draft PR #398](https://github.com/Mission-Next-Technical-Academy/student-portal/pull/398).
[Five-sprint tracker and prior results](SOC_SERVER_ONLY_SCORING_SPRINT.md)

**Hold the merge.** GitHub reported that #398 targets `master` and can merge
cleanly. The staging review and SQL checks below are still open. Record the
date, tested commit, result and evidence for each check in the tracker.
Keep account details and student work out of git.

## 1. Prepare the combined release candidate

- [ ] **PR owners:** Check #396 first. Its head `c9f3ee20` is already in #398.
  Agree on the landing order and check the diff against current `master`
  after each squash. Keep the five scoring sprints together.
- [ ] **Owners of #286, #397 and #398:** Reconcile `portal/app.js` and
  `bin/ci-check.sh`. Keep #397's read routing in `portal/index.html`. Run
  the concurrency, read routing, server sheet and public scoring file tests.
- [ ] **SQL owners:** Compare `git show ecf4ec78 -- supabase/tests` with the
  release branches. Have the Help Desk owner update `hdesk_its12_prove.sql`
  to expect a refused student capstone insert and `hdesk_faculty_gate.sql`
  to read pending work through `lab_attempts_readable` without `returning id`.
  Check the stored row separately. Have #397's owner seed both historical
  capstones as the fixture owner in `withhold_unreviewed_scores.sql` and
  run learner reads as the learner.
- [ ] **QA:** Run `bash bin/ci-check.sh`, replay migrations on a fresh local
  stack, run the full SQL suite and preview with `supabase db push --local --dry-run`.
  Record the actual totals and pending migrations. Previous 29/29 SQL results
  used separate fixture copies. Repeat on the branches being released.
- [ ] **Staging owner:** Verify the combined build includes the approval
  refresh from `e7660964`. Hosted staging served `64ec8dd3` on 1 January.
  Check `release.js`, the deployed recommendation script and the staging
  database target before signing in. Verify both private loads are current.

## 2. Run signed-in QA through normal progression

- [ ] **Account owner:** Supply an enrolled synthetic SOC student with an
  open capstone and consistent passing attempts. The previous account has
  11 overrides, a locked capstone and a rejected insert (`P0001`). Preserve
  it for diagnosis. Use normal progression, leave overrides alone and keep
  all reviewed attempts. Locate a historical Module 3 attempt separately.
- [ ] **Student:** Use a fresh browser context. Submit one Prove It. Require
  a successful write and a pending record. If the write fails, verify the draft
  survives, capture the error code and report it before making a fix.
- [ ] **Student:** Save a Module 9 workflow. In Module 12 save a rule, enable
  it, schedule it and reload. Check its name, enabled state and scheduled
  time. Submit the capstone. Verify both pending submissions hide the score.
- [ ] **Instructor:** In a separate context, open the new attempt and
  capstone. Check the submitted work, section checks and server recommendation.
  Open the historical Module 3 attempt and verify its original score and
  browser label. A signed-in synthetic rendering passed. The live queue
  lacked that attempt. Leave approval and return controls untouched.
- [ ] **Instructor:** Verify the warning refreshes a stale recommendation.
  Check below-pass, missing-score and failed-read warnings with browser-only
  simulations. Record simulations separately from live reads.
- [ ] **Help Desk owner:** Submit Help Desk Module 12 on staging and check
  the server records the capstone and routes it to staff review.

## 3. Verify progress after clearing the browser

- [ ] Record the saved state for both roles. Wait for writes to finish.
  Sign out normally before clearing the isolated browser contexts. On
  1 January, clearing signed-in contexts left both roles at the session limit.
  Let those sessions expire before retrying.
- [ ] Clear cookies, site storage and cache. Open fresh contexts, sign back
  in and hard-refresh with cache disabled. Compare the Module 1 draft and
  evidence count, Module 9 workflow, capstone rule and review status with
  the baseline for each account. Verify submitted work stays locked, pending
  scores remain hidden and staff can reopen the same recommendations.
- [ ] Record each comparison as passed, failed or blocked. Keep #398 in draft
  until the live checks pass. Record the deployed SHA and attach the CI and
  SQL results to the review.

## 4. Release to master and verify the deployment

- [ ] **PR owner:** Request review from the affected owners. Resolve review
  feedback, rerun checks on the final head and confirm the merge order.
- [ ] **Alex, before merge:** Follow the [database release rules](../../.claude/rules/database.md).
  Reconcile the migration ledger with the other PRs. Run the SQL Editor
  rollback rehearsal, then apply the pending #398 migrations in order:
  `20261231081127_soc_prove_release_and_capstone.sql`, then
  `20261231081600_soc_prove_clean_drafts.sql`. Verify both versions.
  Load the private scoring update, then the private review package. Check
  its digest against `soc-review.js` before the portal deploys.
- [ ] **Human maintainer:** Mark #398 ready, verify required approvals and
  green checks, then squash-merge on GitHub into `master`. The merge starts
  the Pages deployment. Confirm the deployed commit and complete the
  controlled student and instructor acceptance checks in the
  [roadmap](../../ROADMAP.md#cicd-pipeline). Record the outcome before closing.
