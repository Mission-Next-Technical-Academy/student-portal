# SOC QA — agent handoff

Updated 2026-12-19. Coordinate existing work before opening new PRs.

- [ ] #277 (open, not mergeable): reconcile with master; preserve Learn It readings and formative retry/reset across modules 1–12. Preserve existing Practice It and Prove It tasks, scoring, instructor review and progression rules. Verify passed work and drafts survive retry.
- [ ] #277: verify instructor roster course/cohort filtering, assignment scope and access isolation. Reconcile database dependencies with staging schema before deploying.
- [ ] #254 (open, mergeable): verify portal font scoping and range/imported lab rendering on staging; no migration expected.
- [ ] Locate existing pending-grade fix before opening another PR. Previously referenced #282 was not found. Verify pending grades are not exposed prematurely and approved/returned states behave correctly.
- [ ] Compare repository migrations with staging migration history and schema; confirm any removed migration and dependent code before deciding on a forward migration or compatibility fix. Database access has not been verified.
- [ ] Preserve RLS and instructor assignment boundaries; test authorized and unauthorized roster access with synthetic accounts.
- [ ] Run focused regression tests and `bash bin/ci-check.sh` on final head; verify hosted checks and signed-in staging acceptance. Earlier PR test reports are not proof for a new head.
- [ ] Prefer existing PRs; avoid duplicate changes. Coordinate releases with maintainers; no production deployment authorized by this handoff.

## Agent coordination
Read existing repository instructions and handoffs first. Record owner, branch, commit, test evidence, blockers and next action as each item progresses. Do not mark an item complete without evidence. This is a technical checklist, not a record of private correspondence.
