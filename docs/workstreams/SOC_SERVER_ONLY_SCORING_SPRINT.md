# Sprint tracker: SOC Prove It scores come from the database

Updated 1 January 2027. Owner: Alex (SOC). Issue: #282.
Branch: `shared/soc-server-only-scoring`, stacked on #396.

Use the [release checklist](SOC_SERVER_ONLY_SCORING_RELEASE.md) to finish QA and merge #398.

## Goal

A student's browser submits the work for a SOC Prove It or the capstone. The
database scores it as a staff-only recommendation. The instructor's approval is
the grade of record. Quizzes, knowledge checks and coached labs keep instant
feedback.

## Working rule: commit and push as you go

Set by Alex on 31 December 2026, for this project, until it is done.

1. Finish one piece, run `bash bin/ci-check.sh`, then commit and push it to
   `shared/soc-server-only-scoring`. Don't wait to be asked.
2. Update the tracker below in the same commit. Go straight on to the next piece.
3. Never push a failing check, a secret, an answer key or student data. Read the
   staged diff first. Keep public wording neutral; detail stays in the private plan.
4. The repo rules still hold: no push to `master` or `staging`, no force-push and no
   merge. A person pushes hosted migrations, loads hosted keys and applies production changes.
5. Stop and ask only for a decision that is the owner's, or a step in rule 4.

## Supabase work stays local

Set by Alex on 31 December 2026 for this project.

Build and test migrations on a fresh local stack. Run the SQL suite, check
student and instructor access with synthetic users, and preview the pending
migrations with `supabase db push --local --dry-run`. Record the migration order,
test results and any remaining steps here. Leave hosted changes to Alex.
Keep private keys outside the repository.

## Decisions (Alex, 31 December 2026)

| # | Decision |
|---|---|
| D1 | The instructor's approval releases the score. Only then does the student see it |
| D2 | The instructor's approval decides that the capstone is passed |
| D3 | Approval below the pass mark stands, with a warning first. The next module stays locked. A critical error blocks the capstone pass |
| D4 | Older submissions stay unchanged, labelled "calculated in the student's browser" |

## Out of scope

Help Desk scoring and Megan's CODEOWNERS files, M360, and rewriting cases.

## Tracker

| Sprint | Status | Notes |
|---|---|---|
| 1. Modules 1-11 submit work only | On staging, 1 January 2027 | `portal/soc-prove-work.js`, `tests/soc-prove-no-client-score.test.js` |
| 2. Instructor sheets use the server result | On staging, 1 January 2027 | `tests/soc-prove-server-sheets.test.js`: 66 attempts across 12 modules match the older sheets. Redraw checked in Chrome with made-up data |
| 3. Release rules and capstone | On staging, 1 January 2027 | `*_soc_prove_release_and_capstone.sql`, `supabase/tests/soc_prove_release_and_capstone.sql` (also passes on top of #397), Module 12 submits work only. |
| 4. Clean older drafts | On staging, 1 January 2027 | `*_soc_prove_clean_drafts.sql`, `supabase/tests/soc_prove_clean_drafts.sql`. Same result as the portal on drafts from all 12 modules; a second run changes nothing. |
| 5. Retire the old scorer files | On staging, 1 January 2027 | `tests/soc-public-scoring-files.test.js`. Verify both private loads before release. |

Sprints 1-4 ship as one PR. Don't merge Sprint 1 alone.

## Local verification (31 December 2026)

- Replayed all migrations on two clean local databases. On the first, the dry
  run from master listed only `20261231081127` and `20261231081600`.
  Applied them locally in that order. Cleaning an existing draft twice kept
  its work, state and activity date.
- Used local student and instructor sessions in Chromium. Ran all 15 labs
  across 12 modules on #398 alone and again with #286 and #397. Checked a low
  submission, the warning and return, a passing resubmission and approval.
  The student saw no pending score. Also checked below-pass approval and the
  capstone record with synthetic cases.
- Code checks passed on #398 (191/191) and the combined checkout (193/193).
  Keep both new tests in `bin/ci-check.sh` when combining #286 and #397.
- SQL files passed on fresh databases: 25/25 on master, 26/27 on #398 and
  26/29 with #286 and #397. Tested revised fixtures in separate copies.
  Those runs passed 27/27 and 29/29 respectively. The changes still need
  their owners. Hosted verification remains open.

## Sprint 5 (1 January 2027)

- The SOC scorer, rubric and instructor sheet files are no longer in `portal/`.
  Modules 4 and 9 keep instant practice feedback in `soc-m04-practice-feedback.js`
  and `soc-m09-practice-feedback.js`.
- `portal/admin-sheets/soc-review.js` loads the instructor sheets after sign-in from
  `instructor_guides`, which only admins and assigned SOC instructors can read. It
  accepts only the release whose digest it holds. Without it, staff still see the
  submitted work and the server's recommendation, but not the section checks.
- The traceability map moved to `bin/lib/`, so the site no longer serves it.
- Module 12 saves the records matched by a rule or generated alert. The database
  checks those records, not the browser's label.
- Comparison tests for the retired scorers run in the private project.
- Shared files changed: `portal/app.js` (loads the review sheets with the grading
  queue), `portal/data.js`, `portal/index.html`, `portal/admin-submission-sheet.js`
  (a comment) and `bin/ci-check.sh`.

**Release order, by a person, staging first:** load the private scoring update, load
the private review package, then deploy the portal. Changing the review package
means updating the digest in `soc-review.js` in the same release.

**Checks:** code checks 193/193. Loader checked in Chromium with the network blocked.
Scoring update and guide access checked on the local database, rolled back.
**Open:** the remaining signed-in staging checks below, and the Help Desk submission check.
**Limit:** the retired files stay readable in Git history.

## Staging checks (1 January 2027)

The root staging portal reported release `1.938-staging.64ec8dd`. Combined
commit `64ec8dd3` includes #398 at `5601c74c`, #286 and #397. Verified the
release and staging project in Playwright. Deployment covers all five sprints.
The checks below cover only the paths exercised.

For staging checks, use only the synthetic staging accounts in the local
`~/Documents/FakeLogins.txt` file the owner identified on 1 January 2027.
Confirm the staging project and use separate Playwright contexts for each role.
Keep credentials out of chat, logs and git.
Use the verified SOC test instructor entries under STAGING. The owner also
authorized read-only attempt review with the staging admin on 1 January 2027.

- Module 1 Prove It failed twice. The attempt insert returned HTTP 400
  (`P0001`). The completion guard counted 12 completed modules and only two
  distinct passing attempts. The student saw a retry message and no score.
  The draft remained available. No new attempt appeared in staff review.
- Module 9 saved a workflow. It was still there after a reload.
- The student's Module 12 was already approved and locked. Both the admin
  and an assigned SOC instructor opened the existing capstone and saw its
  server recommendation. Both synthetic SOC instructor logins worked.
- The admin opened a pending Module 1 attempt from another test account.
  The sheet identified the older browser score. None of the three SOC test
  students had a Module 3 attempt in Lab Attempts. Student Progress showed
  0 of 12 modules complete for both other accounts. No review action was taken.
- Repeat with a synthetic student with consistent progress and an open
  capstone. Submit one Prove It, save and schedule a capstone rule,
  submit Module 12 and verify both pending scores stay hidden after reload.
  Open the new attempt, an older browser-scored Module 3 attempt and the new
  capstone recommendation as admin or instructor. Leave the reviews untouched.

## Approval warning (1 January 2027)

The approval dialog now checks the current recommendation in case another
reviewer rescored the work. A failed read warns that the score could not be
verified. The synthetic server sheet test covers a cached 88% that became
55%, a read failure and a confirmed missing score.

### Signed-in recheck (1 January 2027)

- Used `bin/dev.sh` with `target=STAGING` on combined staging `64ec8dd3`
  plus #398 at `0cdba860`. Hosted staging still served `64ec8dd3`.
- The instructor opened the approved capstone and saw its recommendation.
  The warning function refreshed a stale browser value from staging. Playwright
  simulated a lower recommendation, a missing row and a failed read in the
  browser. Each produced the expected warning. No decision was submitted.
- The instructor opened the older Module 1 sheet. A synthetic Module 3 row
  rendered with the browser-score label and original score in the same session.
  A historical Module 3 row in the staging queue is still needed.
- Module 9 still showed the saved workflow in a separate student session.
  The blocked student had 11 admin completion overrides. The completion guard
  counts those modules against passing attempts. Check new submissions on a
  student whose submitting module has no override.

### Browser purge and hard refresh (1 January 2027)

**Partial.** On hosted staging `64ec8dd3`, Playwright used separate student
and SOC instructor contexts. Before clearing the browser, the student saw
all 46 Module 1 records opened, the saved ticket fields and notes, the
Module 9 workflow and the approved Module 12 capstone. The instructor opened
the same capstone and saw the server recommendation.

Cleared staging site data, cookies and browser cache for both roles. Opened
fresh contexts and reloaded with the cache disabled. Staging reported
"Maximum active sessions reached" on sign-in. Both roles remained on the
login page. Persistence after the purge is unverified.

The login cap is two open sessions for students and instructors. Clearing the
browser leaves those sessions open on the server. In the migrations, a job runs
every 5 minutes and closes sessions idle for more than 60 minutes. Wait at least
65 minutes after the last activity, and sign out normally between runs.
Sign-in was not retried in the 22:40 CET session on 1 January 2027, because
the purge was too recent.

1. Once the sessions expire, sign in again and hard-refresh both pages.
   Compare the Module 1 evidence count, ticket fields and notes, Module 9
   workflow and Module 12 status with the saved state. Check the instructor
   recommendation again. Record each result here.
2. Repeat after the new submissions above. Wait for save confirmation,
   sign out normally, clear site data and cache, sign back in and hard-refresh.
   Check the scheduled rule and both pending submissions. Verify the student
   sees no pending scores and staff can reopen the recommendations.
3. Use normal student progression. Leave overrides and review decisions alone.

## Merge checks (1 January 2027)

- Reconcile `portal/app.js` and `bin/ci-check.sh` across #286, #397 and #398.
  Keep #397's read routing in `portal/index.html`. Combined staging includes
  the concurrency, read routing, server sheet and public scoring file tests.
- The three SQL fixture changes below are in `ecf4ec78` on the combined
  staging branch only. Have the owners land them in the release branches
  and rerun the SQL suite together. Get #398 reviewed after staging passes.

### Trial merge (1 January 2027)

Combined `master` at `0c47eeab`, #286 at `d5f3317f`, #397 at `415e251d` and
#398 at `f3bde821` in a throwaway local clone. Nothing from it was pushed.

- The only conflict was in `bin/ci-check.sh`, between #286 and #397. Each adds
  a test at the same place. Keep both lines. `portal/app.js` and
  `portal/index.html` merged without conflicts.
- Code checks passed 195/195 on the combined tree. The concurrency, read routing,
  server sheet and public scoring file tests each appear once in the gate.
- The four new migrations sort after the newest one on `master`:
  `20261231051640`, `20261231053220`, `20261231081127`, `20261231081600`.
- The SQL suite was not run on this tree. It lacks the fixture changes in
  `ecf4ec78`, which are still on combined staging only.
- #286, #397 and #398 are still drafts and behind `master`.

## Needs another owner (31 December 2026)

- `supabase/tests/hdesk_its12_prove.sql` ends with a check that a SOC student can
  still write their own `capstone_submissions` row. Sprint 3 stops that, so the
  check now fails. The file belongs to `mcorreira` (CODEOWNERS), so it is not
  edited here. The last block should expect the insert to be refused. Every other
  check in that file passes. GitHub CI does not run the SQL tests, so it will not
  show this failure.
- With #397, `hdesk_faculty_gate.sql` needs the pending learner read through
  `lab_attempts_readable` and a separate check of the stored row. The insert
  cannot use `returning id` for a pending row.
- With #398, the redaction test in #397 needs to seed both historical
  capstone rows as the fixture owner. Run all learner reads as the learner.
