# SOC QA — agent handoff

Updated 2026-12-19 (10:20 CET: added the "Sent for grading" task). Coordinate existing work before opening new PRs.

## #277 — SOC Learn It and answer recovery

- [x] Reconcile with master. Merge commit `53716c6` on `shared/soc-pablo-qa-2026-12-16`. Only conflict: `?v=` cache tags in `portal/index.html`. `app.js`, `orientation.js` and `module-labs.css` changed on both sides, so each got a new `20261219-pr277-sync` tag. `bash bin/ci-check.sh` on the merge: 157 run, 157 passed, 0 failed.
- [ ] On staging, verify Learn It readings, formative retry/reset (modules 1–12), Practice It and Prove It tasks, scoring, instructor review and progression are unchanged, and that passed work and drafts survive retry. Blocked: needs synthetic staging accounts and a signed-in session.
- [x] Code review of the roster migration `20261216223000_soc_instructor_roster_cohort_filter.sql`. It keeps the existing `can_manage_course_messages()` assignment scope, appends cohort metadata columns to `faculty_course_student_progress` (column order kept, so `create or replace view` is valid), and the new `cohorts` policy exposes cohort metadata only, with no membership or student rows.
- [x] Merged 2026-12-19 as `b492d06` (master `3ec0428` merged in first as `5726a4f`, CI 157/157). Staging sync on `b492d06` succeeded at 07:40 UTC, so the migration is on staging through the normal path and Staging sync is unblocked.
- [ ] Test authorized and unauthorized roster access on staging with synthetic accounts. Not yet run.
- [ ] Run `bin/db-security-check.sh` on local Supabase. Not run: the agent workspace has no Docker.

## #254 — theme fonts on the portal shell only

- [x] Code review and CI. It merges cleanly with master at `56395c4`. `bash bin/ci-check.sh` on the merge: 137 run, 137 passed, 0 failed. Fonts now apply only under `body.mn-portal`, and `:where()` keeps module code fonts winning. No migration.
- [ ] Verify portal fonts and range/imported lab rendering on staging. Blocked: needs a staging session. Low-risk note: M360 pages still load `theme.css` with the old `?v=` tag, so browsers holding a cached copy may keep the old global fonts until the cache expires.

## HIGH PRIORITY: students see only "Sent for grading" until an instructor decides

Added 2026-12-19 by Alex (owner). All scoring and pass/fail logic belongs to the instructor page. Until an instructor approves or returns an attempt, the student sees only that it was sent for grading. No score, result, pass mark or below-pass outcome may reach the student's browser, on screen or in any network response. Same root cause as #282; build it as part of that fix.

Evidence on master `56395c4` (read from code, not yet tested on staging):

- `portal/app.js:363` fetches `score, pass_threshold` with the student's attempts at sign-in; `:3529` fetches whole rows (`select('*')`).
- `portal/app.js:413` computes `belowPass` from the browser-side score whether or not the attempt was reviewed.
- `portal/app.js:829` appears to show a lab as "returned" to the student when `belowPass` is true on labs without an official grade, so a machine score, not an instructor, decides what the student sees. Confirm on staging.

- [ ] Inventory every student-side read and display of `score`, `result`, `pass_threshold`, `belowPass` and derived states across SOC, Help Desk (`it-support-*`) and M360, including capstone and portfolio JSON.
- [ ] Database: a student read returns no score, result or pass mark for an unreviewed attempt (RLS or a server-side read function, per the #282 design). Staff reads are unchanged.
- [ ] Student UI: one state before review, "Sent for grading". Approved, returned and resubmit states come only from the instructor's decision.
- [ ] Instructor page: keeps the score, pass mark, below-pass note and recommendations, unchanged.
- [ ] Staging acceptance with synthetic accounts: as a student, submit a below-pass and an above-pass attempt and confirm both show only "Sent for grading", with no score in network responses (DevTools). As an instructor, see the scores, then approve one and return one, and confirm the student sees each decision.

## Pending grades (#282)

- [x] Locate the existing fix. There is none: #282 is an open **issue** (ISSUE-077, withhold unreviewed scores from students), not a PR, and has no code. On master `56395c4`, `lab_attempts_own_read` (`20261005120000_…:46`) still returns the full row to the student, with no `reviewed_at` condition.
- [ ] Design and build the fix. Owner per #282: Alex (shared migration and SOC reads), Megan (Help Desk reads), Randy (M360 and capstone), Pablo (staging QA). Randy's review (2026-12-18) says a `security_invoker` view cannot work after a column revoke, and prefers an authorized server-side read function. It also adds `student_verified_module_progress`, `fetchStudentProgressBundle()`, capstone scorecards and nested portfolio JSON to the scope. Decide the design on #282 before opening a PR.

## Migrations

- [x] Repository history check (master, all 825 commits). One migration was removed: `20260909100000_query_performance_telemetry.sql` (`f5a925b`), recorded as never applied anywhere, and no code references its objects. One was renamed: `20261021120000_…` became `20261121230614_approved_below_pass_allows_resubmit.sql` (`2ffba7a`, #134). It only runs `create or replace function`, so it is safe to re-run.
- [ ] Compare with staging migration history and schema. Blocked: the agent has no database access. A person can run `supabase migration list --linked` against staging `xbblgtrfwgeiyttdlbue`.

## Release

- [ ] Run focused regression tests and `bash bin/ci-check.sh` on each final head; verify hosted checks and signed-in staging acceptance. Earlier PR test reports are not proof for a new head.
- [ ] Prefer existing PRs; avoid duplicate changes. Coordinate releases with maintainers; no production deployment is authorized by this handoff.

## Agent coordination

Read existing repository instructions and handoffs first. Record owner, branch, commit, test evidence, blockers and next action as each item progresses. Do not mark an item complete without evidence. This is a technical checklist, not a record of private correspondence.
