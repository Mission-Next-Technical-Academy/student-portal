# SOC QA — agent handoff

Updated 2026-12-21. Check the latest PR head before using earlier validation results.

## Review against master `680f1b3` · 2026-12-21

GitHub reported no merge conflicts on these eight branches after sync. Alex owns the follow-up. Keep drafts in review until their dependencies and acceptance checks are complete.

- [x] #280 `64601f2` and #281 `28cd4c3`. GitHub CI passed 160/160 and 159/159. The navigation test now runs in CI. The simulator rendered 172/172 views with zero dead routes and no load errors locally. Check keyboard focus and layout in a browser.
- [ ] #241 `bc598fe`. All 10 diploma tests and account reset checks passed locally. Verify the watermarked preview on a synthetic test account.
- [ ] #284 `09ebe55`. The module card test passed. Only 24 SOC snapshot entries changed. Check M07 and M08 partial submissions and required lab mappings on staging.
- [ ] #287 `a871c2f`. The SOC-only wording and placement test passed. The separate `node bin/curriculum-check.js` crashes in `allocationsCell` on both master and this branch. It expects 17 SOC labs but processes 71 catalogue records across programs. Reconcile SOC lab metadata, missing allocations and the validator’s scope with the curriculum owner. Keep instructional minutes and validation requirements intact.
- [ ] #285 `fe672b3`. Local tests passed for conflicting drafts, corrupted records, reset, save results and reload recovery. Confirm identity through the authenticated portal before resuming under a different ID in #300. Do not rely on a URL parameter alone. Verify Help Desk compatibility and test the combined migration with two synthetic accounts before rollout.
- [ ] #286. Migration `20261217120000` sorts before master’s `20261219065625`. Check the staging and production migration histories before changing its timestamp. Never rename an applied migration. Run the migration order and database tests before release.

## #277 — SOC Learn It and answer recovery

- [x] Reconcile with master. Merge commit `53716c6` on `shared/soc-pablo-qa-2026-12-16`. Only conflict: `?v=` cache tags in `portal/index.html`. `app.js`, `orientation.js` and `module-labs.css` changed on both sides, so each got a new `20261219-pr277-sync` tag. `bash bin/ci-check.sh` on the merge: 157 run, 157 passed, 0 failed.
- [ ] On staging, verify Learn It readings, formative retry/reset (modules 1–12), Practice It and Prove It tasks, scoring, instructor review and progression are unchanged, and that passed work and drafts survive retry. Blocked: needs synthetic staging accounts and a signed-in session.
- [x] Code review of the roster migration `20261216223000_soc_instructor_roster_cohort_filter.sql`. It keeps the existing `can_manage_course_messages()` assignment scope, appends cohort metadata columns to `faculty_course_student_progress` (column order kept, so `create or replace view` is valid), and the new `cohorts` policy exposes cohort metadata only, with no membership or student rows.
- [x] Merged 2026-12-19 as `b492d06` (master `3ec0428` merged in first as `5726a4f`, CI 157/157). Staging sync on `b492d06` succeeded at 07:40 UTC, so the migration is on staging through the normal path and Staging sync is unblocked.
- [ ] Test authorized and unauthorized roster access on staging with synthetic accounts. Not yet run.
- [ ] Run `bin/db-security-check.sh` on local Supabase. Not run: the agent workspace has no Docker.

## #254 — local lab fonts and portal heading styles

- [x] `174c71e` loads local fonts on 11 SOC lab pages. Checked stylesheet links on 12 pages including the portal. The imported lab package passed `npm run check`.
- [ ] Request fresh review. Verify portal headings and lab code blocks at 1280 and 1512 px on staging.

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

## Cross-team follow-ups — 2026-12-20

Status is based on GitHub records and PR descriptions on 2026-12-20; staging claims below are reported by the PR authors, not independently re-tested here. This public document contains no private email or student information.

### Launch and acceptance

- [ ] Work through the controlled student, instructor and admin acceptance scenarios in staging; record each result, evidence, owner and blocker in the team's launch tracker. Confirm enrollment, course work, attendance, grading, faculty approval, academic records, completion and reporting end to end. Prioritize unresolved access and credential issues. The 46-scenario request predates this update; current tracker status has not been verified here.
- [ ] Confirm instructor and backup coverage for both programs, including live teaching and grading. Owner: Pablo and Randy. Current readiness not verified here.
- [ ] Verify remaining acceptance for [#79](https://github.com/Mission-Next-Technical-Academy/student-portal/pull/79): it is merged, which does not by itself establish lifecycle UAT completion.
- [ ] Pablo's SOC feedback: independently test the merged [#277](https://github.com/Mission-Next-Technical-Academy/student-portal/pull/277) changes with synthetic staging accounts: incorrect-answer retry/reset; readings supporting knowledge checks; SOC-only instructor roster/course scope and cohort filter; and instructor tour/guidance. Check current and past enrollee behavior and instructor permissions. Preserve Practice It and Prove It tasks and instructor grading. See the #277 section above for existing test and migration evidence.

### Shared grading confidentiality — [#282](https://github.com/Mission-Next-Technical-Academy/student-portal/issues/282)

- [ ] Alex: inventory shared/SOC reads, progression and academic reporting dependencies; propose an authorized server-side read design and shared branch. Include attempts, capstone scorecards, nested portfolio data, indirect pass/fail signals, and resubmissions after earlier reviews. Determine whether confidentiality can ship ahead of SOC M05–M12 server-side scoring; document any actual dependency.
- [ ] Megan: review shared database design and Help Desk student reads. Randy: validate M360 boundaries, capstone/portfolio policies, academic reports and regression coverage. Pablo: independently test student and instructor workflows on staging. Preserve staff access, student-authored evidence, accepted artifacts and append-only history.
- [ ] Run database security, shared CI and M360 regression checks, then demonstrate that an unreviewed outcome cannot be read through API responses, payloads or derived states while instructor workflows and reviewed results still work. Production requires the team's release process.

### Megan's open review requests and decisions

- [ ] [#325](https://github.com/Mission-Next-Technical-Academy/student-portal/pull/325): resolve the Help Desk return-lock mismatch before merge. Proposed instructor text says only later modules lock, while current gate locks every other module. Megan must decide whether to restore accurate current wording or coordinate a separately reviewed gate change; do not describe the change as already shipped.
- [ ] [#324](https://github.com/Mission-Next-Technical-Academy/student-portal/pull/324): review the welcome-tour changes; determine how students find instructor replies. The PR reports the final revised help step was not viewed in a fresh signed-in tour, so verify when a suitable synthetic account is available.
- [ ] Review [#322](https://github.com/Mission-Next-Technical-Academy/student-portal/pull/322) simulator course isolation, [#323](https://github.com/Mission-Next-Technical-Academy/student-portal/pull/323) Help Desk module-home consistency, and [#326](https://github.com/Mission-Next-Technical-Academy/student-portal/pull/326) curriculum dashboard. Check current heads, CI and merge conflicts before action; #322 and #323 were reported non-mergeable at this check. Respect Help Desk ownership and existing PRs.

### SOC Prove It resubmissions

2026-12-21 · Owner Alex · [#283](https://github.com/Mission-Next-Technical-Academy/student-portal/pull/283) · `6a78eb0` passed 159/159 in CI and all 35 Help Desk submission checks locally. Signed-in acceptance remains open.

SOC Modules 1–12 use [the same save and reload checks](https://github.com/Mission-Next-Technical-Academy/student-portal/blob/5e03075827f14d8d051e3b22306ecfd5cfd92913/portal/app.js#L5080-L5130). A case can save its submitted flag before the new attempt reaches the server. If the tab closes before rollback, `proveItLatchIsStale()` sees the older row and can leave the draft locked. An instructor return already reopens work. For a below-pass review without a return, [students are asked to contact the instructor](https://github.com/Mission-Next-Technical-Academy/student-portal/blob/5e03075827f14d8d051e3b22306ecfd5cfd92913/portal/case-record.js#L182-L195). Preserve that rule.

Help Desk [checks the server before submission and again after a failed write](https://github.com/Mission-Next-Technical-Academy/student-portal/blob/5e03075827f14d8d051e3b22306ecfd5cfd92913/portal/it-support-shared.js#L1469-L1514). The [draft test](https://github.com/Mission-Next-Technical-Academy/student-portal/blob/ab319dceef7240b0e94490ccb75bd2b771e8c51d/tests/below-pass-prove-it.test.js#L93-L96) passes a Help Desk key to the SOC helper with a SOCAN user. It does not exercise Help Desk. Keep Help Desk as a regression check.

**Behavior to verify in #283**

- [ ] Keep the attempt ID [already fetched at sign-in](https://github.com/Mission-Next-Technical-Academy/student-portal/blob/5e03075827f14d8d051e3b22306ecfd5cfd92913/portal/app.js#L361-L367) in `latestLabAttemptByKey`. In `recordProveItAttempt()`, persist the previous ID per student, track and lab when an allowed retry starts, before replacing the local status. Skip keys already awaiting review. This adds no query to a normal save and needs no migration.
- [ ] On reload, keep the existing missing-row recovery. Match the [database rule](https://github.com/Mission-Next-Technical-Academy/student-portal/blob/5e03075827f14d8d051e3b22306ecfd5cfd92913/supabase/migrations/20261121230614_approved_below_pass_allows_resubmit.sql#L75-L92) for the latest active attempt (completed time, then ID, both descending). Reopen the draft only if a successful read still shows the recorded prior attempt, retry is allowed and this tab has no pending or confirmed save. A newer row, a pending review or a passing approval keeps its server status. Leave unmarked older records alone. Clear the retry marker once the save or recovery is confirmed.
- [ ] Fix the [duplicate response](https://github.com/Mission-Next-Technical-Academy/student-portal/blob/ab319dceef7240b0e94490ccb75bd2b771e8c51d/portal/app.js#L5066-L5070). The draft counts `one_pending_submission` as a new save even if the refresh fails. [Module 1 counts every successful save](https://github.com/Mission-Next-Technical-Academy/student-portal/blob/5e03075827f14d8d051e3b22306ecfd5cfd92913/portal/soc-analyst-module-01.js#L158-L178). Recheck only the affected lab using ID and review status, without fetching scores. Keep a confirmed pending attempt locked without counting another submit. If verification fails, preserve edits and offer a status recheck. Never resend automatically.

**Acceptance checks**

- [ ] Close the tab during an SOC retry before the save callback runs. If only the prior eligible attempt remains, reopen with edits intact. If the write landed but its reply was lost, show one pending attempt. Test a failed read, a pending write and two tabs. Confirm no false success or duplicate count.
- [ ] In SOC Modules 7 and 8, retry only the missing or returned lab keys after a partial save. Run `tests/below-pass-prove-it.test.js` and verify the Help Desk simulator separately with `tests/hdesk-prove-submit.test.js`.

### Existing work worth reconciling

- [ ] [#255](https://github.com/Mission-Next-Technical-Academy/student-portal/pull/255): review self-hosted SOC lab dependencies and staging behavior. Confirm each remains needed against current master.

## SOC Learn It and Prove It alignment

2026-12-20 · Codex · [#319](https://github.com/Mission-Next-Technical-Academy/student-portal/pull/319) · Reviewed [master at 8aed5ff](https://github.com/Mission-Next-Technical-Academy/student-portal/tree/8aed5ff2fefeb0ca251946a05392cb4db7f17bd0). Only this handoff changed. Suggested owners are the SOC curriculum lead for edits and QA for signed-in checks.

- [x] Render all 12 registered SOC routes with synthetic state in `tests/portal-vm.js`. Compare the readings and checks with the independent case tasks in M01–03 and the assessment rubrics in M04–12. All 21 focused lesson, practice, retry and persistence test files from #277 passed locally. [Master CI passed](https://github.com/Mission-Next-Technical-Academy/student-portal/actions/runs/50640088253). The local full suite stopped at a missing `bin/lib/targets.sh` in the partial checkout. Signed-in acceptance remains open.

### What students encounter

Count slide bodies and reading bodies separately, using whitespace-delimited words. Readings include lesson detail, theory or briefing text. M02 includes the access-decision reading and eight concept details. Exclude scenarios, reference panels, prompts and feedback from word counts. Checks count distinct radio groups in the initial Learn It markup, including collapsed panels. They measure available questions, not required work or instructional minutes. A plus sign separates lesson checks from the optional bank, or the two evidence-desk items from M07 practice.

| SOC | Slides / words | Reading words | Checks | Skill carried into Prove It |
| --- | ---: | ---: | ---: | --- |
| 01 | 10 / 228 | 1,756 | 40 | Triage, severity, disposition and escalation notes |
| 02 | 15 / 329 | 397 | 3 | Distinguish sign-in from permission and route an access finding |
| 03 | 6 / 140 | 777 | 12 + 20 | Correlate logs, scope a query and explain the handoff |
| 04 | 7 / 160 | 741 | 12 + 20 | Tune a detection, corroborate intelligence and identify approval limits |
| 05 | 12 / 257 | 574 | 10 + 20 | Trace process ancestry, preserve evidence and scope devices |
| 06 | 8 / 172 | 345 | 12 + 20 | Test a hypothesis, compare benign activity and justify ATT&CK mappings |
| 07 | 7 / 157 | 1,090 | 2 + 7 | Separate delivery from interaction and connect mail with network evidence |
| 08 | 7 / 154 | 408 | 12 + 20 | Validate findings, prioritize exposure and document risk decisions |
| 09 | 6 / 128 | 961 | 10 | Verify containment, recovery and residual risk |
| 10 | 7 / 147 | 1,211 | 10 | Preserve custody and distinguish timeline evidence from causation |
| 11 | 8 / 167 | 1,382 | 10 | Prioritize the queue, interpret metrics and write audience-specific reports |
| 12 | 6 / 105 | 424 | 10 | Integrate investigation, response, recovery and reporting in the capstone |

### Follow-up work in priority order

- [ ] **M08 — Clarify who can accept risk.** The [introduction](../../portal/soc-analyst-module-08.js#L1265) excludes risk acceptance while the [rubric](../../portal/soc-m08-assessment-rubric.js#L10) checks whether an analyst preserves an existing approval. Explain the difference between granting an exception and documenting one. Add a fictional example that contrasts a finding-specific approval with an unapproved request.
- [ ] **M09, M11 and M12 — Put the reading before its questions.** The first radio group precedes all five M09 readings, seven M11 readings and seven unlocked M12 briefings. Check [M09](../../portal/soc-analyst-module-09.js#L1564-L1567), [M11](../../portal/soc-analyst-module-11.js#L1531-L1534) and [M12](../../portal/soc-analyst-module-12.js#L435-L443). Follow [M10](../../portal/soc-analyst-module-10.js#L1439-L1441). Keep the reading easy to find. The locked capstone offers practice without the briefings. Keep that practice self-contained and keep case material behind the prerequisite gate.
- [ ] **M05 — Rewrite all ten generated scenarios and tasks.** [The template](../../portal/soc-analyst-module-05.js#L604-L630) inserts a lesson title into a sentence, producing phrases such as “the follow parent and child processes fact.” Ask for a specific observation and why it matters. The prompt says 20–80 characters, the field allows 500 and the save check requires at least 20 after trimming. Align the guidance with the existing validation and preserve drafts.
- [ ] **M02 — Focus the opening and cover the handoff.** Review the [six retained introductory cards](../../portal/learn-it-decks.js#L20-L28) with their author. Use the same SIEM expansion as M01, “Security Information and Event Management.” Add a short access-review example asking who should receive the finding and why. The [active route](../../portal/soc-analyst-module-02-environment.js#L908-L912) offers three questions on protocol, correlation and authorization. Count only what this route renders.
- [ ] **M03 and M06 — Teach the missing steps more explicitly.** In M03 introduce linking an alert and resolving child incidents separately before the coached walkthrough. In M06 show one short worked comparison from hypothesis to evidence, exclusion and remaining uncertainty. Review the four short readings against the 32 available questions before adding more questions.
- [ ] **Across modules — Make the labels and workload clear.** Use “Learn It” consistently on the section heading, including M03 and M04. Label required work, optional checks, saved progress and retry behavior accurately. Keep M01 foundations and M12 recap distinct. Preserve keys, minutes, saved work, Practice It, Prove It and grading rules.
- [ ] **Acceptance** — Test reading order and labels in the registered views, including both M12 states. With synthetic staging accounts check mobile and desktop, retry a wrong answer, reload and verify that passed work and drafts survive. Confirm each assessed decision has a teaching example without revealing case answers. Record build, results and any remaining gap.

**Related status on 2026-12-20.** [#283](https://github.com/Mission-Next-Technical-Academy/student-portal/pull/283) now contains the retry fix and [passing CI](https://github.com/Mission-Next-Technical-Academy/student-portal/actions/runs/50612836635) at `d86df8d`. Review that work and finish staging acceptance before duplicating it. [#282](https://github.com/Mission-Next-Technical-Academy/student-portal/issues/282) remains open separately. No database change is indicated for these lesson edits.
