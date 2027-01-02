**2027-01-02 (Megan; branch `shared/lab-attempts-button-and-clear-feedback`; shared `portal/app.js`, `portal/admin-submission-sheet.js` behavior, `bin/ci-check.sh` — please review):**
- **Lab Attempts:** each student row has "See all labs", which opens that student's record in Student Progress. It reaches graded labs older than the newest 500.
- **Suggested notes (SOC too):** Approve and Return now wait for a tick when a teacher note is still the suggested text. Rewriting the note also clears the wait.
- **Help Desk feedback:** suggested text is one sentence per line with repeats removed.
- **No migration.**

**2027-01-01 (Megan; branch `shared/see-all-labs-and-clear-feedback`, admin override fixes; shared `portal/app.js`, `supabase/`, `bin/ci-check.sh` — please review):**
Three admin bugs that affect both courses are fixed.
- **Completion guard:** a module can be marked complete only when its own approved work or a current override supports it. The old lab-count rule is gone.
- **Removing an override:** a module with no approved work reopens, hours added by the override are removed, and the course completion date is cleared.
- **Overriding:** the admin now chooses whether the module's hours are added.
- **Reasons:** setting or removing an override needs a reason of 10 characters or more. It is kept in the new admin-only table `module_override_events`; `admin_override_note` stays empty.
- **Later modules:** a module with its own submitted work stays open when an earlier override is removed.
- **Completed (updated 2027-01-02):** the admin list, transcript, cohort archive and annual report (Completion Date column and period counts) show no Completed or completion date while hours are owed.
- **Completion date and report:** they wait while an override without hours still owes its hours.
- **Student Detail:** every enrolled student is listed.
- **SOC:** `portal/soc-analyst-module-01.js` shows a database refusal instead of "check your connection".
- **Migration:** `20270102025329_admin_override_fixes.sql`. Apply it before merging.

**2027-01-01 (Megan; branch `shared/save-simulator-drafts-on-sign-out`, "Sign-out saves Help Desk simulator drafts to the account, and sign-in restores them"; shared `portal/app.js`, `bin/ci-check.sh` (one new test) — please review those):**
Signing out still deletes the Help Desk simulator's drafts from the browser. They are now saved to the student's account first, and come back at the next sign-in on any device.
- **`portal/app.js`:** `signOut()` saves the drafts before the purge, for up to 8 seconds. `requestSignOut()` saves first and opens the warning box only for work that could not be saved. `signIn()` and `buildUserFromSession()` both call the new `restoreSimulatorDrafts()`. `fetchUserDetails()` also returns `caseStateLoaded`.
- **New route `#/signout`:** runs `requestSignOut()`. M360's Sign Out links will use it in a later PR.
- **Where drafts are saved:** `module_progress.case_state[<module>]['hdesk-sim-drafts']`, Help Desk students only. A saved draft is 20,000 to 115,000 characters in most cases, so that module's row is larger until the student submits.
- **SOC:** no SOC work is saved or restored. Staff and non-Help-Desk accounts still get the warning box.
- **Megan's files:** `portal/it-support-shared.js` (collect, save, restore and clear the drafts), `tests/signout-simulator-drafts.test.js` (new), `tests/signout-simulator-work.test.js`.
- **No migration.**

**2027-01-01 (Megan; branch `shared/warn-before-losing-lab-work`, PR #402 "Sign Out warns about unfinished simulator work, and simulator activity keeps students signed in"; shared `portal/app.js`, `bin/ci-check.sh` (one new test) — please review those):**
Signing out deletes the Help Desk simulator's drafts from the browser. The Sign Out buttons now ask first when the student has some. Using the simulator now also counts as activity for the 60-minute idle sign-out.
- **`portal/app.js`:** the Sign Out buttons call the new `requestSignOut()`, which calls `signOut()` when there is nothing to lose or the student picks Sign Out Anyway. `signOut()` itself never asks, so the idle timer still signs out without a question.
- **Idle timer:** the simulator writes the time of the last action to `defender-lab.activity` in browser storage, at most once a minute. Every open portal tab then restarts its timer and updates `site_sessions.last_seen_at`.
- **SOC:** SOC work never triggers the warning. Activity in any screen of the `ui/` simulator counts, SOC screens included.
- **Megan's files:** `portal/it-support-shared.js` (finds the drafts), `ui/helpdesk.js` (writes the activity time), `tests/signout-simulator-work.test.js` (new).
- **If you add a Sign Out control:** call `requestSignOut(button)`, not `signOut()`.
- **No migration.**

**2026-12-30 (Megan; branch `shared/instructor-guidance-on-grading-page`, PR #391 "Grading page: show instructor guidance beside each section"; shared `portal/admin-submission-sheet.js`, `tests/admin-submission-sheet.test.js` — please review):**
Sections of a grading sheet that set `instructorPrompt` now show the "Instructor guidance" box. The box was never appearing, because `evaluateSection()` dropped the field.
- **SOC sheets:** no change. No SOC sheet sets `instructorPrompt`. If you add one, it shows to instructors beside that section.
- **Students:** the marked lab does not show guidance. Scoring, statuses, verdicts and prefilled notes do not change.
- **No migration.**

**2026-12-27 (Megan; branch `shared/automatic-version-tags`, PR #340 "The deploy writes the version tags, so pull requests stop conflicting on them"; shared `portal/index.html`, `ui/index.html`, `.github/workflows/pages.yml`, `bin/ci-check.sh`, `bin/stamp-asset-tags.py` (new), `tests/stamp-asset-tags.test.js` (new), `tests/modal-overlays.test.js` — please review those):**
Nobody edits `?v=` tags on the portal page or the simulator page by hand anymore. Both pages say `?v=auto`, and the deploy writes a hash of each file, so a tag changes only when its file does.
- **If your open PR conflicts on `portal/index.html` or `ui/index.html`:** merge `master` into your branch. In the conflict, keep `?v=auto` on every `.js` and `.css` tag, and keep any other line your PR changes. Then run `bash bin/ci-check.sh`.
- **If Git merges your PR without a conflict:** a hand-written tag can still slip in, for example on a new script line. `tests/stamp-asset-tags.test.js` catches it and says "Use ?v=auto. The deploy writes the real tag." Run the check after merging `master`, before you merge the PR. On `master`, that failure stops the deploy.
- **A new script or stylesheet:** give it `?v=auto`.
- **Not changed:** the `release.js` tag (the deploy already stamps it), favicons, M360 pages, imported labs, range tools, tags inside CSS files, and local testing.
- **No migration.**

**2026-12-27 (Megan; branch `shared/module-one-aplus-lessons-and-flashcards`, PR #339 "Help Desk Module 1: two new lessons, the A+ Check and flashcards"; shared `portal/app.js` (one line), `portal/index.html` (one new script tag and `?v=` bumps), `portal/data.js` (Help Desk Module 1 entries only), `bin/ci-check.sh` (one new test), `supabase/migrations/20261227191237_m01_aplus_hdesk_capstone_gate.sql`, `supabase/tests/hdesk_capstone_gate.sql` — please review those):**
Help Desk Module 1 gains Lessons 1.4 and 1.5, an A+ Check and optional flashcards. SOC pages and SOC records do not change.
- **Shared `portal/app.js`:** the module card shows "1 Flashcard Deck" when a Help Desk module has a deck. SOC cards never reach that line.
- **Migration:** adds three rows and corrects four values in `hdesk_capstone_gate_items`, the Help Desk capstone's list. No table, function or policy changes. It is on staging since 2026-12-27, so Staging sync fails on every merge to `master` until this PR merges.
- **Production order is reversed for this one:** Megan applies the migration after the merge and the site deploy, not before.
- **Verified by:** `bin/ci-check.sh` (164 of 164 passed), all 25 SQL tests on a local database, and the root staging site at 1,280 and 1,512 px (course pages also at 375 px) on 2026-12-27 with a Help Desk student and a Help Desk instructor. SOC cards were checked in `tests/module-card-state.test.js`, not on screen.

**2026-12-27 (Megan; branch `shared/prove-lock-server-check`, PR #338 "Help Desk: the database refuses a Prove It until that module's labs are submitted"; shared `portal/app.js`, `portal/index.html` and `ui/index.html` (`?v=` bumps), `supabase/migrations/20261227182503_hdesk_prove_labs_gate.sql`, `supabase/tests/`, `tests/below-pass-prove-it.test.js`, `tests/modal-overlays.test.js` — please review those):**
The database now refuses a Help Desk student's Prove It (Modules 1 to 11) until that module's practice labs are submitted. SOC attempts are not affected: the trigger returns at once when `track_code` is not `HDESK`.
- **Shared `portal/app.js`:** the red "submission did not reach your instructor" banner now updates its text when a second save fails. Before, the first message stayed. SOC's banner text is unchanged.
- **Save-failed event:** `mnt:lab-attempt-save-failed` carries one extra field, `refusal`, only when the database error has the hint `prove_labs_left`. SOC failures carry the same fields as before.
- **Migration:** `20261227182503_hdesk_prove_labs_gate.sql` creates the function `hdesk_prove_labs_guard()` and the before-insert trigger `aa_hdesk_prove_labs_guard` on `public.lab_attempts`. It changes no data. It is on staging since 2026-12-27, so Staging sync fails on every merge to `master` until this PR merges.
- **Verified by:** `bin/ci-check.sh` (163 of 163 passed), the new SQL test on a local database, and the root staging site at 1,280 and 1,512 px on 2026-12-27 with a Help Desk student and an admin. The SOC banner was checked in `tests/below-pass-prove-it.test.js`, not on screen.
**2026-12-23 · Codex for Alex · #283 · Shared `portal/app.js` (comments only), `tests/below-pass-prove-it.test.js`, `docs/handoffs/NEXT_SESSION.md`**
- Retry recovery over a previous attempt needs the marker in the same browser profile and origin. Another device or cleared storage can leave the draft locked. The separate missing-row check still works.
- Pending synthetic staging checks for #319: In SOC M07 and M08, confirm one lab is already pending on the server while another write fails. Verify edits survive, nothing resends automatically and the next submit sends only the failed key. Check the Help Desk simulator separately before merge.

**2026-12-20 (Megan; branch `shared/qa-leftovers-m360-wording-size`, PR #329 "Production QA leftovers"; shared `portal/app.js`, `portal/orientation.js`, `portal/index.html` (`?v=` bumps), `tests/fixtures/module-card-legacy-snapshot.json`, `tests/orientation-tour.test.js`; Help Desk `portal/data.js`, `portal/admin-sheets/hdesk.js`, `ui/helpdesk-data.js` — please review the shared ones):**
- **Message Instructor warning, every program:** both forms (dashboard panel and account-menu pane) now read “Don’t include personal information, like your phone number or home address, in your message. It’s against Academy policy.”
- **Tour step 2, both programs:** “My Programs” in the account menu (was “in the Menu”). Step ids and targets are unchanged.
- **Program page (shared template), SOC included:** body text that was still 12 to 14 px is 16 px: the technical parent titles in each card, the lab status panel's list and footer, the redo and awaiting-review notes (their titles are 14 px), the capstone note, the capstone “What's left” list and SOC's Security+ note. Labels, pills and meta lines stay 12 to 14 px. The “What's left” list is also 16 px on the admin capstone panel. The card snapshot changed for these classes only. SOC text did not change.
- **Verified by:** `bin/ci-check.sh` (160 of 160 passed), and the branch's staging preview on 2026-12-20 with a Help Desk student, a pool admin and the SOC student (curriculum page at 375 and 1,280 px; console at 375, 1,280 and 1,512 px).
- **No migration.**
- 2026-12-21: M360 course page change (F-11) dropped from this PR by Megan's decision; M360 page unchanged.

**2026-12-20 (Megan; branch `shared/qa-replies-panel-tour-step`, PR #328 "Instructor replies panel on the student dashboard, and tour step 4 says where replies appear"; shared `portal/app.js`, `portal/m360-entry.js`, `portal/orientation.js`, `portal/theme.css`, `portal/index.html` (`?v=` bumps), `tests/orientation-tour.test.js`, `docs/handoffs/NEXT_SESSION.md` — please review those):**
The student dashboard (My Programs, `#/portal`) now ends with the instructor messages panel for every program's students, SOC included. Staff dashboards don't show it.
- **Why it was missing:** `studentMessagesPanel()` was added to `app.js`'s `viewPortal()` on 2026-09-20, but `m360-entry.js` had already replaced `viewPortal()` on 2026-09-07, so students never saw it. The M360 dashboard now calls it under the program cards.
- **What students see:** "Message Instructor" (a send form with the same privacy note as the Message Instructor pane) and "Your Conversations" (each thread, the student's messages and instructor replies, newest thread first). Opening the dashboard marks instructor replies read, as the panel always did (existing `student_messages` policy).
- **Look:** brand tokens instead of Tailwind grays, Title Case headings and buttons, 24 px headings, 16 px body text. The Message Instructor pane's title (now 24 px) and button are Title Case too, and both privacy notes read “personally identifiable information (PII) … security and privacy”.
- **Night theme:** the `theme.css` night rules for Mist, Light Slate and (new) Ink now cover `#mnt-student-messages` as well as `[data-program-page]`. The Ink rule also lifts Ink text on the program page at night.
- **Tour step 4 ("Getting Help"), both programs:** now says to click Message Instructor in the account menu, and that replies appear in “Your Conversations” at the bottom of the dashboard. Step ids and targets are unchanged.
- **Verified by:** `bin/ci-check.sh` (159 of 159 passed), and the branch's staging preview at 375, 1,280 and 1,512 px on 2026-12-20, with a Help Desk student, a Help Desk instructor (reply round trip) and the SOC student. Step 4's text was checked in code and in `tests/orientation-tour.test.js`, not on screen.
- **No migration.**

**2026-12-20 (Megan; branch `shared/qa-curriculum-dashboard`, PR #326 "Curriculum Dashboard: cards match each Module Home, tagline, full program name and app type scale"; shared `portal/app.js`, `portal/data.js`, `portal/theme.css`, `portal/index.html` (`?v=` bumps), `tests/module-card-state.test.js`, `tests/fixtures/module-card-legacy-snapshot.json` — please review those):**
The program page (`viewProgram`, `moduleCard`) is the shared template, so the SOC curriculum page changes look too. SOC text and SOC course content did not change.
- **Type scale, both programs:** H1 32 px, H2 28 px, body text 16 px, nothing under 12 px. Card titles are 18 px.
- **Brand tokens, both programs:** Tailwind grays on the program page (status pills for Not Started, Locked and In Development; the card border; skill chips; lesson and lab rows; the expand button; muted text) now use `--mn-mist`, `--mn-light-slate`, `--mn-muted` and `--mn-ink`. A night-mode rule in `theme.css`, scoped to `[data-program-page]`, gives Mist and Light Slate the night surface and border.
- **Help Desk only:** each card shows its Module Home's own title, description and numbers ("N Lessons & Checks", "N Labs", hours), read from `HdeskLearn.homeFacts()` (Modules 1 to 11) and `its12HomeFacts()` (Module 12). SOC cards keep "Hours hands-on", "Curriculum Blocks" and "Performance Labs".
- **Snapshot:** the SOC, AI/ML and Electrical card fixture was updated for the class and size changes only. No SOC card text changed except the lab row label "Hands-on lab", which is now "Hands-On Lab".
- **Suggested SOC legend (not changed, Alex's call):** SOC's legend still reads "Green means the content was opened and every module lab was completed". A suggested line with the same meaning: "Green means you opened this module and completed every lab."
- **Phones (both programs):** below 640 px each card wraps: the number and completion dot sit on the first line, the text runs full width under them, and the buttons drop to their own line.
- **Verified by:** `bin/ci-check.sh` (158 of 158 passed), and the branch's staging preview at 375, 1,280 and 1,512 px on 2026-12-20, with a Help Desk student and the SOC student.
- **No migration.**

**2026-12-20 (Megan; branch `shared/qa-topbars-match-module`, PR #321 "One top bar everywhere: My Programs, curriculum and lock pages match the Help Desk module top bar, Downloads in the account menu"; shared `portal/app.js`, `portal/m360-entry.js`, `portal/it-support-learn-engine.css`, `portal/index.html` (`?v=` bumps), `tests/shared-header-menu.test.js`; Help Desk `portal/it-support-module-12.js` — please review those):**
`header()` now renders the same top bar as the Help Desk Module Home (new `academyTopbar()` in `app.js`): logo linking to My Programs (the M mark on phones), the stored name over the ID, a round initials button that opens the account menu, and Sign Out. This applies to every page built with `header()`, SOC's included: My Programs, the curriculum page, lock pages, admin and instructor pages. Checked on the branch's staging preview on 2026-12-20 with a SOC student (My Programs and `#/program/soc-analyst`) and a Help Desk student, admin and lock page.
- **Account menu:** My Programs and Message Instructor moved off the bar into the menu (students only). Staff get Admin or Course Dashboard. The curriculum page adds Curriculum Home and a Downloads group (Transcript, Evidence Report, Progress Data), which replaces the old Downloads dropdown. The bar's Your Progress widget is gone; the page body keeps its own.
- **Initials:** `accountInitials()` now uses the first letter of the stored name's first and last words. With no stored name it returns `''`, and the bars show a person icon. This also applies to the phone menu of the SOC module bar (`moduleTopbar()` default). The SOC module bar is otherwise unchanged.
- **Layout:** the bar is a sticky `<header class="hdv2-topbar">` about 76 px tall (68 px at 760 px wide and below), not a fixed 64 px nav. The `<main>` elements under `header()` lost `pt-16`. The curriculum page's sticky section bar uses `.mnt-below-topbar` instead of `top-16`. A new page built on `header()` needs no top padding.
- **Tour:** `portal/orientation.js` is unchanged. `header nav` and `header [data-menu-toggle]` still match.
- **No migration.**

**2026-12-18 (Megan; branch `shared/ci-grant-rules-and-migration-checks`, PR #309 "CI checks for table grants, the rules index and migration order"; shared `bin/ci-check.sh`, `.github/workflows/ci.yml`, `bin/ci/check-migration-order.sh`, new `bin/ci/check-table-grants.sh` and `bin/ci/check-rules-index.sh`, new `tests/ci-scripts.test.js` — please review those):**
`bin/ci-check.sh` has two new read-only checks, and the migration order check covers three more cases. All of them pass on master as of 2026-12-18.
- **Table grants:** a migration that creates a public table or view now fails CI unless some migration has `grant … on public.<name>` or `revoke all on public.<name>`. Supabase no longer exposes new tables and views to the API roles by itself, so a table with RLS and policies but no grant gives "permission denied" in the portal. For a private table, write `revoke all on public.<name> from public, anon, authenticated;`.
- **Rules index:** every `.claude/rules/*.md` file must be named in a table row of the `CLAUDE.md` rules index. Only file names are compared, not the path wording.
- **Migration order:** a push to master is now checked as one range (`github.event.before` to `github.sha`, in a new step in `ci.yml`), so a bad file in an earlier commit of the push fails too. Two new migrations with the same 14-digit timestamp fail. A local run with no arguments also checks staged and untracked migrations, so a scratch `.sql` file in `supabase/migrations/` can fail a local run.
- **No migration.**

**2026-12-17 (Megan; PR #288 "Per-branch staging previews for front-end-only branches" and student-portal-staging PR #2; shared `.github/workflows/staging-preview.yml` (new), `bin/ci/check-branch-for-preview.sh` (new), `tests/staging-sync-scripts.test.js`, `docs/operations/STAGING_AUTOMATION.md`, `.claude/rules/staging-deploy.md`, and student-portal-staging `deploy-staging.yml` — please review those):**
A branch that changes nothing under `supabase/` can now be published to its own staging preview at `https://mission-next-technical-academy.github.io/student-portal-staging/preview/<branch-with-dashes>/`, without waiting in the `staging-sync` queue. Every preview uses the staging database. Staging sync and Staging test branch work as before.
- **Start a preview:** `gh workflow run staging-preview.yml --ref master -f ref=<branch>`. It is live when that folder's `deploy-sha.txt` shows the branch's full SHA. A green run only means the deploy started.
- **Root deploys changed under the hood:** Deploy staging site now keeps built files on a `site` branch in student-portal-staging and uploads that whole branch. A root deploy replaces everything except `preview/`. Never edit the `site` branch by hand.
- **Imported labs:** the staging build now leaves out nested `.git` and `.github` folders, so `portal/imported-labs/mission-next-labs/.github/workflows/ci.yml` is no longer served on staging. Nothing in `portal/imported-labs/` changed. Production deploys are unchanged.
- **Clean-up:** a preview is removed when its branch is deleted, or when every PR for the branch is closed after the previewed commit. This runs on every root deploy and once an hour.
- **Agents:** `.claude/rules/staging-deploy.md` now tells agents to use a preview for front-end-only branches. Branches with migrations or Edge Function changes still use Staging test branch.
- **Shared origin:** previews and the root staging site share browser storage (one web address). Test each branch in its own browser profile.
- **Verified by:** `bin/ci-check.sh` with new preflight and workflow-boundary tests, and a local run of the staging repo's publish step against a throwaway remote. The live run on GitHub happens after both PRs merge (staging PR #2 first).
- **No migration.**

**2026-12-16 (Megan; PR #275 "Help Desk: shared Learn It engine, Module 2 first"; shared `portal/lab-runtime.js`, `portal/index.html` (`?v=` bumps), `bin/ci-check.sh`, `tests/case-state-unload-recovery.test.js` — FYI):**
`LabRuntime` gains two additions that change nothing for existing callers, and one fix that applies to every caller, SOC labs included.
- **`isCaseStateUnsynced(labId, user)`:** new, read-only. True while this browser's last case-state save for the lab has not been confirmed by the server.
- **`loadCaseState(labId, moduleKey, user, defaults, options)`:** new optional fifth argument. `options.onResult(ok)` hears the result when the load sends the cached copy to the server again; a load that sends nothing never calls it. No caller passed a fifth argument before, so SOC labs behave as before.
- **Fix (updated 2026-12-16):** `loadCaseState` no longer removes the unsynced marker when the profile copy it reads is this session's own unconfirmed save (waiting for its debounce, in flight, or failed). Before, any redraw in that window removed it (the profile copy has the same `savedAt`), so a reload before the write landed let the older server row win. A confirmed write clears the marker, as before, and a fresh page whose server copy holds that save clears it too. Found by CodeRabbit on PR #275.
- **Verified by:** `bin/ci-check.sh` with new unit cases in `tests/case-state-unload-recovery.test.js` (cases 9 and 10 run a Help Desk and a SOC lab ID); cases 1–8 are unchanged.
- **No migration.**

**2026-12-13 (Megan; PR #261 "Help Desk: open the next module when the Prove It is submitted"; shared `portal/app.js`, `portal/index.html` (`?v=` bump), `tests/`, `CLAUDE.md`, the lab standard and grading rule — please review those):**
Help Desk only: submitting a module’s Prove It now opens the next module. A returned Prove It locks every other Help Desk module until the student resubmits. Pablo’s decision.
- **`hasModuleAccess()`:** new Help Desk branch. SOC, AI/ML and Electrical behave as before. The capstone gate, completion and hours did not change.
- **Browser only:** the server does not check module order (except the capstone), so there is no migration.
- **Verified by:** `bin/ci-check.sh` with new tests. Hosted staging at 1,280 and 1,512 px: submit opens the next module, a return locks the others, resubmit reopens them. The SOC message was not checked there.

**2026-12-12 (Megan; PR #260 "Help Desk: redesign the Module 2 home page"; Help Desk `portal/it-support-module-10.js` and `.css`; shared `portal/app.js`, `portal/index.html` (`?v=` bumps), `tests/shared-header-menu.test.js` — please review those):**
Help Desk Module 2's home page is redesigned: a new top bar, breadcrumb, header card, step path, progress card and step groups replace the left rail on that page only. No other page changes its look.
- **`moduleTopbar()`:** new opt-in `options.variant: 'hdesk-v2'` (with `moduleNumber`), used only by Module 2. The default bar's HTML is unchanged.
- **Header menus:** a click outside now closes only the menu it is outside of. Before, it closed every open menu, so on a page with two menus the one just opened closed again. Pages with one menu behave as before.
- **Module 2 numbers:** students now see Reading 2.1 to 2.3, Lab 2.5 and Lab 2.6 (before: Reading 1 to 3, Lab 2.1 and 2.2). Display text only, in `portal/data.js`, `portal/admin-sheets/hdesk.js` and `ui/helpdesk-data.js`; lab keys and reading keys did not change. Older documents use the old numbers.
- **Verified by:** `bin/ci-check.sh`, and hosted staging checks of the home page before the renumbering. The Module 2 end-to-end journey was not run.
- **No migration.**

**2026-12-09 (Megan; PR #257 "Brand colors, buttons and fonts on M360"; M360 `portal/m360/**`, `portal/m360-preview.css`, `portal/m360-demo-refinements.css`, `portal/m360-entry.js`; shared `portal/index.html` (`?v=` bump for `m360-entry.js`) — please review):**
M360 pages, the My Programs page drawn by `portal/m360-entry.js` (every student sees that page) and its M360 card (only students on an eligible track with an active enrollment, per `ensureEntry()`) now use the Brand Book v4.1 colors and fonts. Colors, fonts and label sizes only: no M360 grading, saves, navigation, review states or portfolio records changed.
- **Buttons:** M360 primary buttons and the "Open M360 →" button are white on Mission Blue. Orange stays on bars, dots and borders. Labels under 12 px are now 12 px.
- **Fonts:** `portal/m360-preview.css` imports `portal/vendor/fonts.css`.
- **Wave 6 guard:** its scope step fails on this PR by design (the entry file changes together with other M360 files). The workflow was not changed.
- **No migration.**

**2026-12-09 (Megan; PR #256 "Help Desk brand colors and fonts"; shared `ui/styles.css`, `ui/index.html` and `portal/index.html` (`?v=` bumps), `tests/modal-overlays.test.js` (version pin) — please review those):**
Help Desk module pages and the IT Service Desk simulator now use the Brand Book v4.1 colors and fonts. No SOC file changed.
- **Files that are Help Desk only:** `portal/it-support-*.css`, `portal/it-support-shared.js`, `ui/helpdesk.js` (one color).
- **`ui/styles.css`:** it now imports `../vendor/fonts.css` (the published site serves the simulator from `/sim/`). Only `.wl-helpdesk` and `.hd-*` rules use the new fonts and colors; the other simulator portals' rules are unchanged. If the simulator is served some other way, the import fails quietly and the text falls back to Arial.
- **No migration.**

**2026-12-09 (Megan; PR #253 "Brand colors, buttons and fonts on the general pages"; shared `portal/app.js`, `portal/theme.css`, `portal/index.html`, `portal/module-labs.css`, `portal/module-frame.css`, `portal/orientation.css`, `portal/admin-submission-sheet.css`, `portal/lab-maximize.css`, `portal/prove-it-gate.css`, `ui/styles.css`, `ui/index.html` (`?v=` bump), `tests/fixtures/module-card-legacy-snapshot.json` — please review):**
Shared pages now use the Brand Book v4.1 colors and fonts. No SOC lab, lesson or curriculum file changed, but shared code that SOC pages also render did.
- **Tokens:** `portal/theme.css` has the `--mn-*` block (Brand Kit names). Primary buttons are white on Mission Blue (no orange-filled buttons with text); orange stays on bars, dots and progress. Muted gray text is darker; labels under 12 px are now 12 px.
- **Fonts:** Roboto Bold (headings), Open Sans (body) and JetBrains Mono (code) are self-hosted in `portal/vendor/` with license files. Every portal page, including SOC pages, now uses them.
- **SOC card snapshot:** the shared module card (`moduleCard` in `portal/app.js`) renders SOC, AI/ML and Electrical cards with the new color classes. I regenerated `tests/fixtures/module-card-legacy-snapshot.json` on purpose (only color classes differ). SOC's own module files were not edited; SOC colors in `soc-*` files follow in a later SOC-only PR.
- **M360 entry card:** `portal/m360-entry.js` is not in this PR. The M360 guard rejects a PR that changes it together with `portal/app.js`. Its "Open M360 →" button keeps the old navy until a separate PR moves it to the token.
- **No migration.**

**2026-12-09 (Megan; PR #251 "Dashboard program cards: Open button and Live Lesson line"; shared `portal/app.js` (`programCard`, dashboard click handler), `portal/data.js`, `portal/index.html` (`?v=` bumps) — please review those):**
Every published program card on the dashboard now ends in a full-width "Open <program> →" button (styled like M360's "Open M360") instead of the "Continue Program" text. The SOC card shows "Open SOC Analyst →". Nothing in SOC code, labs or curriculum changed.
- **Card behavior (`portal/app.js`):** a published card is no longer `role="button"` with `tabindex`; the Open button is the keyboard control. Mouse clicks on the card body still open the program. Built but unpublished cards keep `role="button"` and `tabindex`.
- **Live Lesson (IT Help Desk card only):** a "LIVE LESSON" line reads `liveLessonUrl` from the `it-support` entry in `portal/data.js`. While it is empty the line is muted text ("Link coming soon"), not a link. A click on it never opens the program.
- **Any card with a `liveLessonUrl` field gets the line.** SOC has no such field, so it shows none.
- **No migration.** Verified on hosted staging (Help Desk and SOC student accounts) at 1,280 and 1,512 px.

**2026-12-08 (Megan; PR #249 "Help Desk: confirm before submitting a Prove It, and guide students back to the module"; shared `ui/styles.css`, `ui/index.html` and `portal/index.html` (`?v=` bumps), `portal/it-support-shared.js` and `.css`, plus `ui/helpdesk.js`, protected submit flow — please review):**
Help Desk only in behavior. No SOC or M360 file, no `portal/app.js`, no `ui/coach.js`, no `supabase/`.
- **Submit (`ui/helpdesk.js`):** the button asks the course page for a fresh status, then confirms "Submit attempt <n>? You can’t edit after this." The number is the student’s completed, not superseded `lab_attempts` rows for that lab plus one; unreadable means "this attempt". There is no attempt limit.
- **Close the ticket card:** the decision choices moved into it. Saved data and history are unchanged.
- **After a saved submit:** a banner with "Back to Module N"; locked fields are grey. The practice-complete notice shows the ticket count and the same button.
- **Course page (`portal/it-support-shared.js`):** after a lab save succeeds, `itsSubmitLabAttempt` calls `itsAnnounceLabReturn`, which scrolls to the next lab and shows a message. What is saved is unchanged.
- **`ui/styles.css`:** two rules, scoped to `.hd-prove-banner` and to the decision choices (`.hd-control-stack .hd-path[role="radiogroup"]`).
- **Phone notice (screen width below 768 px only):** "Labs Need a Laptop or Desktop" with a "Return to Module" button. The rest of the page is hidden and scrolling is locked. Help Desk screens and Help Desk lab tabs only: SOC coaches in the same simulator are not blocked (updated 2026-12-08).
- **Submitted, ungraded Prove It:** opening the simulator again shows "Your Module N Prove It Has Been Submitted for Grading" with "Return to Module" instead of the lab.
- **Verified (2026-12-08):** `bin/ci-check.sh` passes; hosted staging with synthetic accounts (details in PR #249). Not run on staging: a guided-walkthrough finish. E2E journeys are paused; the Module 1 to 3 specs must accept the new confirm.
- **Returned Prove It (updated 2026-12-08):** the returned attempt prefills only a browser with no unsent work; the computer's clock is no longer compared with the server's. Resubmit stays off until the student records at least one new action. Nothing saved or scored changed.
- **Practice ticket page:** the practice-complete notice now shows there too, not only on the queue and dashboard.
- **Tests:** three new cases in `tests/hdesk-prove-submit.test.js`. Prove It ticket-page snapshot hashes re-pinned (`tests/hdesk-m08-console-b`, `m09-console-a`, `m10-console-a`, the `m11` and `m12` pins files) because the card moved; no other hash changed. `tests/modal-overlays.test.js` expects the new `helpdesk.js` version.

**2026-12-05 (Megan; PR #234 "Module 2 Lab 2.1 step 4: the rewrite must cover all eight checklist parts"; shared `ui/coach.js` and `ui/styles.css`, plus `ui/helpdesk.js`, `ui/helpdesk-coaches.js` — please review `ui/coach.js` and `ui/styles.css`):**
Two small shared changes, built so the SOC simulator behaves as before. No SOC-only file changed.
- **`ui/coach.js` (`applySpotlight`):** a step with `scroll: false` no longer scrolls its first target into view. No SOC or M360 step sets it, so their steps still scroll. Help Desk Lab 2.1 step 4 sets it, because centering the Link button scrolled the ticket title and the coach heading off screen.
- **`ui/styles.css`:** `.coach-panel.coach-bar.coach-bar-hd` gets `align-items: safe center` (with a `flex-start` fallback line). At 1,280 px the Help Desk bar's text is taller than the bar, and plain `center` pushed the step heading above the bar where it could not be scrolled to. Only the Help Desk bar is touched; the SOC bottom bar is unchanged.
- **Help Desk only (`ui/helpdesk.js`):** opening a ticket (`hdSelectTicket`, `hdTicketChipGo`) sets a one-shot flag, and `hdAfterMount` resets `#content` to the top on the ticket page's first mount. Before this, the ticket page kept the queue's scroll position. Later re-renders keep their place.
- **`ui/helpdesk-coaches.js`:** `scroll: false` on step 4 only.
- **Tests:** `testStepFourKeepsPageInPlace` in `tests/hdesk-m02-page.test.js`.
- **Verified:** hosted staging v1.773-staging.a9399c4. At 1,280 and 1,512 px, with the queue scrolled to the bottom and halfway, the ticket opened at scrollTop 0 with the title visible; on coach step 4 the title and the "step 4 of 11" heading were both visible; changing Impact did not jump the page; 0 console errors.
- **Known, not fixed here:** at coach step 4 and 1,512 px, with the queue scrolled to the bottom, a mouse click on a queue row lands on the coach bar (the bar covers the rows); Enter on the row works.
- **Untouched:** `supabase/`, grading, completion.

**2026-12-04 (Megan; PR #235 "Help Desk coach bar moves to the top of the simulator and is easier to read"; shared `ui/coach.js`, `ui/styles.css`, `ui/index.html` (`?v=` bumps) — please review `ui/coach.js`):**
Only coaches whose id starts with `hd-` change. SOC coaches (`m01`, `m01-setup`, `m01-orientation`) render the same markup and CSS as before, still docked at the bottom.
- **`ui/coach.js` (`renderSteps`, `mountTopDock`, `unmountTopDock`):** for an `hd-` coach the panel gets class `coach-bar-hd`, is moved in the page just above `#shell`, and shows the step title (`<h2 class="coach-bar-title">`) above the instruction. `body.coach-bar-open` is not set for it, so the bottom padding and the corner-dock lift do not apply. A `ResizeObserver` writes the panel height to `--coach-top-h` on `<html>`; `stop()` clears it. The class sits on the panel because `ui/app.js` rewrites `body.className` on every render.
- **`ui/styles.css`:** new `.coach-bar-hd` block after the `.coach-bar` rules. Kicker 13 px, title 18 px bold, instruction 16 px, buttons and small text 14 px. From 821 px wide, `.shell` loses `--coach-top-h` of height so nothing runs off the bottom. Below 821 px the shell keeps `height: auto`.
- **Unchanged:** the `#coach-panel` id, the spotlight (`applySpotlight`), the scope lock and the SOC bar.

**2026-12-04 (Megan; PR #229 "Simulator: ticket chip, Coursework in the top bar, keyboard nav, SLA and created times, field labels, phone notice"; shared `ui/app.js` and `ui/coach.js`, plus `ui/helpdesk.js`, `ui/styles.css`, `ui/index.html` (`?v=` bumps) — please review `ui/app.js` and `ui/coach.js`):**
The SOC simulator shares these two files, so three changes reach SOC pages too. No SOC-only file changed.
- **Coursework button (`ui/coach.js`, `mountCornerDock`):** the "← Coursework" link now sits at the start of the top bar (`#topbar .topbar-right`, class `mnt-exit-topbar`) instead of the bottom-left dock. The tour and submit buttons stay in the dock. The coach click guard lets `#mnt-exit-btn` through. With no top bar the link stays in the dock as before.
- **Left nav (`ui/app.js`, `renderSidenav` and `renderAzurePane`):** each item with a page is `role="link" tabindex="0"`, opens on Enter or Space (`navItemKey`) and the active item has `aria-current="page"`. The nav is rebuilt on every page change, so `restoreNavFocus` gives focus back to the same item. Items with no page (some cloud apps) are not tab stops. Focus ring: `.pane-list li[tabindex]:focus-visible`.
- **Toast (`ui/app.js`):** `#toast` is now `role="status"` with `aria-live="polite"`.
- **Page hook (`ui/app.js`, `mountView`):** after a screen is mounted it calls `hdAfterMount(main)` if it exists (Help Desk only: the "← ticket" chip). Nothing else uses it.
- **Help Desk only (`ui/helpdesk.js`):** the chip shows on every screen while a ticket is open. An older ticket's "SLA target" now shows the same number the countdown uses (2 hours for P2, 8 for P3, 24 for P4; `ticket.sla` is unchanged in saved records). "Created" shows shift time. The practice queue lists P1 first, then least SLA time left (a copy; Prove It and matrix queues keep their order). The found-printer button reads "Add <printer name>". Seven fields got a visually hidden label. Closing the one-time password moves focus to that account's Reset button. Below 768 px a notice says "Labs need a laptop or desktop" with a link back to the module.
- **Tests:** new `tests/hdesk-sim-nav.test.js`. The old-shift snapshot hashes in `tests/hdesk-m08-console-b`, `m09-console-a`, `m10-console-a`, `m10-console-b` and the `hdesk-m11-console-*.pins.json` and `hdesk-m12-console.pins.json` files were re-pinned: the ticket screens and a few labels changed on purpose.

**2026-12-04 (Megan; PR #227 "Guided lab coach and work notes: I've read it button, Not safe feedback, note prompt, You tried this"; shared `ui/coach.js`, plus `ui/helpdesk.js`, `ui/helpdesk-coaches.js`, `ui/styles.css`, `ui/index.html` (`?v=` bumps) — please review `ui/coach.js`):**
The coach engine has one new opt-in step flag. No SOC or M360 coach sets it, so their steps behave as before.
- **`ui/coach.js`:** a step with `ack: true` no longer advances when its `check()` passes. The bar shows an "I've read it" button, stops polling (so it is not redrawn under the cursor) and the student presses it to go on. Used by Help Desk KB steps (hd-m01, hd-m02-server, hd-m03 steps that open an article).
- **Help Desk only (`ui/helpdesk.js`):** in coached labs a wrong verify, choice or action shows its feedback directly under the chosen option, marks it red, and says "Not safe:" instead of "Critical error". The stored text and the `critical` flag are unchanged, and Prove It and practice sets keep "Critical error". A tried-but-wrong action shows a red × and "(You tried this)", not a tick. Posting a work note with a missing Reported, Tried or Result part asks "Add … or post anyway?" (coached labs and practice only, never Prove It). Posted notes keep their line breaks.
- **`ui/helpdesk-coaches.js`:** hd-m01 step 2 no longer asks students to jot anything down on paper.
- **Tests:** `tests/coach-step-advance-race.test.js` covers the "I've read it" step; the Help Desk unit tests cover the other changes.

**2026-12-04 (Megan; PR #226 "Module pages: anchors clear the header, marked rail row, fixed rail width, wrapping drawer labels, bigger tap targets"; shared `portal/app.js` (module rail wiring), `portal/module-labs.css`, `portal/it-support-shared.css`, `portal/orientation.css`, `portal/index.html` (`?v=` bumps) — please review those):**
SOC and M360 module pages use the same rail and drawer code, so they change too. No SOC-only file changed.
- **Rail highlight (`app.js`):** the row for the section being read carries `aria-current="true"` (set by `markModuleNavCurrent`, updated on scroll by `wireModuleNavCurrentRow`, and on a row click). A section counts as reached when its top is above 160 px, which is below SOC's 148 px section margin. Styled in `module-labs.css` for `.munified-row` and `.munified-child-link`.
- **Drawer (`app.js`):** `setModuleNavDrawerOpen()` is now the one place that sets the button's `aria-expanded`, the drawer's `hidden` and the Reference panel's `hidden`. Escape closes an open drawer and returns focus to the button. Tapping a chip row also closes the phone drawer.
- **CSS (`module-labs.css`):** rail and drawer labels wrap instead of showing an ellipsis, so SOC rows can be two lines tall; at 920 px and below, rows, the group toggle and the menu button are at least 44 px tall. The fixed 260 px rail width is limited to Help Desk shells; SOC and M360 rails keep their sizes.
- **Help Desk only:** `.itss-section` and `.its01-section` (used by Modules 2 to 12 too) get `scroll-margin-top: var(--its-anchor-offset, 88px)`; AUP row, quiz options and reading buttons get larger hit areas. SOC section margins are unchanged.
- **Verified:** hosted staging v1.765-staging.f3e714f, SOC Module 1 at 390, 1,280 and 1,512 px, no layout break.
- **Untouched:** `supabase/`, grading, completion.

**2026-12-03 (Megan; PR #225 "Login: screen readers hear a failed sign-in, plus a sign-in help line and form labels"; shared `portal/app.js` (`viewLogin`, `wireLogin`, the Message Instructor pane, the Messages form, the faculty reply form), `portal/it-support-shared.js` and `.css`, `portal/index.html` (`?v=` bumps), `bin/ci-check.sh` — please review those):**
Every program's students see the login page, so SOC and M360 students now see these changes too. No SOC-only or M360-only file changed.
- **Login:** `#login-error` is now always in the page and empty, with `role="alert"`; the text goes into `#login-error-text` only after a failed sign-in (set a moment later by `setFormMessage()` so Safari with VoiceOver announces it). Both fields get `aria-invalid="true"` and `aria-describedby="login-error"`; the mark and the text go away when the student types. Focus returns to the Username field. Both ids stay, because the E2E sign-in helper reads them; the empty box has no height, so it does not count as visible.
- **Login text:** the password placeholder reads "Enter your password"; the "Mission Next" line above "Sign in" shows on desktop only; new plain, centered line under Sign In: "Need Help Signing In?" with the address techsupport@mntacademy.com as a mailto link (44 px tap target, not an alert).
- **Forms:** Message Instructor pane, the student Messages form and the faculty reply form each keep an empty `role="status"` box and an empty `role="alert"` box; `setFormMessage(el, text, { defer })` fills them. Six admin inputs that had only a placeholder now have an `aria-label` (two feedback boxes in two places, the activity search, the archived-student search).
- **Help Desk readings:** the "That didn't save" line under a reading is `role="alert"` and, when empty, has no height instead of `display: none`.
- **Tests:** new `tests/login-announcements.test.js`, added to `bin/ci-check.sh`.
- **Untouched:** `signIn()`, auth logic, `supabase/`, grading, completion, `ui/`.

**2026-12-03 (Megan; PR #224 "Dialogs: names, focus and inert page for the admin reset modal, diploma preview, Maximize lab view and two simulator dialogs"; shared `portal/modal-a11y.js`, `portal/app.js` (`openTestResetModal`, `openDiplomaCertificate`, `closeDiplomaCertificate`), `portal/lab-maximize.js`, `ui/helpdesk.js`, `portal/index.html` and `ui/index.html` (`?v=` bumps), `bin/ci-check.sh` — please review those):**
Four more overlays now follow the shared stack in `portal/modal-a11y.js`: a name, focus moved in, Tab kept inside, a page behind that cannot be clicked, and Escape handled by the top layer only. SOC and M360 pages use the same Maximize file and `app.js`; no SOC-only or M360-only file changed.
- **`portal/modal-a11y.js`:** new options `scope` (an element inside `#app` that stays live; every sibling along its ancestor chain gets `inert`, and only those are cleared again), `moveFocus: false` and `escapeIgnoresFields: true`, plus `MntModal.refresh()` to cover nodes a re-render added. Layers without `scope` behave as before.
- **Admin test-reset modal** (`app.js`): now a `MntModal` layer; its own Escape listener is gone (kept only as a fallback if the helper fails to load); focus returns to the Reset button.
- **Diploma preview** (`app.js`): the overlay has `role="dialog"`, `aria-modal` and the name "Diploma preview", is a `MntModal` layer, and focus returns to Generate Diploma. The hand-set `body` scroll lock is unchanged.
- **Maximize lab view** (`lab-maximize.js`): while a card is maximized it gets `role="dialog"`, `aria-modal` and `aria-labelledby` (its heading), and a scoped layer. The card node is not replaced or reloaded, so a lab in progress keeps its state. A pane opened over it closes first on Escape; a second Escape un-maximizes (before, both closed at once). Escape in a text field still does nothing. The old Escape handler remains as the fallback when the helper is missing.
- **Simulator (`ui/helpdesk.js`):** the Enable and Reset password cards are inline, so they are `role="dialog" aria-modal="false"` with a name; focus moves to the card on open and back to the opening button on close; Escape = Cancel (never Enable or Reset, and not while a text field, select or textarea has focus). The "Keep these display settings?" box is named and takes focus when it appears. The simulator still does not load `modal-a11y.js`.
- **Tests:** new `tests/modal-overlays.test.js` (scope inert and release, pane-over-card Escape order, field Escape, wiring checks); `tests/hdesk-m10-console-b.test.js` matches the new Keep box markup.
- **Untouched:** `supabase/`, grading, completion, the diploma data and generation logic.

**2026-12-03 (Megan; PR #223 "Orientation tour: dialog focus, one overlay, Back and step count"; shared `portal/orientation.js`, `portal/orientation.css`, `portal/modal-a11y.js` (new), `portal/app.js` (header Menu wiring, `portalLiveBusy`, `openInstructorMessagePane`), `portal/m360-entry.js`, `portal/index.html` (`?v=` bumps and one new script tag) — please review those):**
The first-login orientation tour is now a proper dialog, and the Message Instructor pane and header Menu follow the same rules. SOC students run this same tour (12 steps with the phase rail); Help Desk has 10.
- **What the tour does now:** the card is a named dialog (`aria-labelledby`), focus moves to its primary button, and each card shows "Step N of M" and a Back button (not on step 1). Steps with a dim backdrop and a Next button (welcome, getting around, My Programs, getting help) are modal: `#app` is `inert` and Tab stays on the card. The two click steps ("This is your program", "Your training begins here") and the no-dim steps stay clickable and non-modal. One ring with a box-shadow cutout replaces the four mask panels (the 2 px blur is gone). Escape asks `confirm()` ("Skip the orientation tour?…") and only then runs the same code as Skip, which still calls `mark_academy_orientation_complete`. Step ids are unchanged, so a student mid-tour resumes.
- **Targets are data:** each step has `selectors`. "Getting help" rings the first visible `[data-message-instructor]` in the header (the Menu button on phones). "Your training begins here" rings `[data-module-primary-action]`. SOC phase steps ring the whole `.munified-phase-row`. `m360-entry.js` adds `id="mnt-my-programs"` to the My Programs section (only the replaced `app.js` view had it).
- **New shared file `portal/modal-a11y.js` (`MntModal`):** one stack; modal layers make `#app` inert; Escape goes to the top layer only; release is safe twice and a MutationObserver releases a layer whose node was removed. It loads before `orientation.js` and `app.js`. The Message Instructor pane and the marked-lab dialog use it. Other overlays (admin reset modal, diploma overlay, Maximize) are not moved yet.
- **`app.js`:** `portalLiveBusy()` returns `'viewing'` while the tour is open, so live refresh never redraws under a non-modal step. Header menu panels carry `data-menu-min`; crossing a breakpoint closes only the menu with that breakpoint, and focus inside it moves to a visible header control.
- **Tests:** new `tests/orientation-tour.test.js` (targets exist on the rendered dashboard and program page, step ids and counts for Help Desk and SOC, modal stack); `tests/shared-header-menu.test.js` updated for per-panel breakpoints.
- **Verified:** `bash bin/ci-check.sh` passed. Hosted staging v1.757-staging.40eaae2, Help Desk and SOC synthetic students at 390, 1,280 and 1,512 px: all tour cards, Tab trap and inert on the four modal steps, Escape confirm, Message pane, Menu resize, sign-out with a tour open. Help Desk Module 1 end-to-end run: 7 passed. Not run: the M360 header (it has no Menu or Message Instructor).
- **Red M360 checks:** "M360 Wave 6 navigation actions guard" and "M360 Gate 6 regression checks" are red on this PR because of file paths (the one `id` attribute in `m360-entry.js`, the `index.html` `?v=` bump, and `app.js` in the same PR). Nothing in M360 behaves differently. Neither check is required for the merge.
- **Untouched:** `supabase/`, grading, completion, the orientation RPC.

**2026-12-03 (Megan; branch `shared/mobile-header-and-module-top-bar`, PR #222 "Header and module top bar: phone menu and one-row top bar"; shared `portal/app.js` (`header`, `moduleTopbar`, `wireCommon`), `portal/index.html` (`?v=` bump), `bin/ci-check.sh` — please review those):**
The shared header and the shared module top bar now show one Menu button below 1,024 px wide. The controls that already existed (My Programs, Message Instructor, Admin or Course Dashboard, the user chip, Downloads on the program page, Sign Out) move into that menu; nothing new was added. At 1,024 px and wider the wide row stays (on the program page, which also holds Downloads, the switch is at 1,280 px). SOC, AI/ML, electrical and M360 pages draw the same two functions, so they get the same menu.
- **Shared files:** `portal/app.js` (new `headerMenuToggleHtml`, `headerMenuPanelHtml`, `headerMenuItemsHtml`, `wireHeaderMenus`; `header` and `moduleTopbar` rewritten; `wireCommon` now wires every Sign Out button, not only the first). `portal/index.html` only bumps the `app.js` `?v=`. `bin/ci-check.sh` runs the new test.
- **What your code or agent must know:** Sign Out and Message Instructor each appear twice in the page now (wide row and menu); the one not shown is hidden. A test that takes the first `Sign Out` gets the visible wide-row button only at 1,024 px wide and wider (1,280 px on the program page); below that it gets the hidden one. The module top bar no longer wraps to two rows on wide screens. Its percent bar now reads "Program <done> / <total>" from the same `programProgress` numbers. The program page's Your Progress widget now shows from 1,280 px wide (it was 1,024 px).
- **Test:** `tests/shared-header-menu.test.js`. No migration, no new query.

**2026-12-02 (Megan; branch `shared/welcome-first-name`, PR #213 "Welcome greetings use the student's first name"; shared `portal/m360-entry.js` (`viewPortalWithDiscovery`), `portal/orientation.js` (the `welcome` step), `portal/index.html` (`?v=` bumps) — please review those):**
The student dashboard heading now reads "Welcome back, <First>!" and the first orientation card reads "Welcome, <First>, to the" / "Mission Next Technical Academy". With no first name, both keep the old wording ("Welcome back!", "Welcome to the"). The name is `user.firstName` (from `students.first_name`), HTML-escaped. It is cached on the user object, so a name an admin changes shows after the next sign-in or refresh.
- **Shared files:** `portal/m360-entry.js` and `portal/orientation.js` change one line each. `m360-entry.js` now calls `esc` from `app.js`, so keep `app.js` loading first. `orientation.js` has its own small `escapeHtml` because it loads before `app.js`.
- **`portal/app.js` does not change:** its `viewPortal` heading is the unused fallback (`m360-entry.js` replaces it at load) and still reads "Welcome back!". `bin/m360-gate-boundary.py` does not allow an M360 file and `portal/app.js` in one PR.
- **Test:** `tests/welcome-first-name.test.js`, run from `bin/ci-check.sh`. It runs `viewPortalWithDiscovery` from `m360-entry.js` and the real orientation card. `tests/e2e/hdesk/m01-journey.spec.js` now looks for "Welcome back" without the "!".
- **Not changed:** M360 Start Here, the SOC simulator and Purview welcome screens, and welcome text inside lab stories. No migration, no new query.

**2026-12-01 (Megan; branch `shared/module-twelve-coderabbit-fixes`, PR #204 "Module 12: CodeRabbit fixes (long-shift records, Provisional Completion, capstone simulator and page fixes)"; shared `portal/app.js` (`computeCapstoneRecord`, `assessProgressGradesCompletion`, `mergeProvisionalCompletion`, `renderStudentDetail`, `describeLearnerLiveChange`), `portal/it-support-shared.js` (the capstone cleaner and review panel, `itsProveEnsureArtifact`), `bin/ci-check.sh`, `tests/`, `portal/index.html`, `ui/index.html` — please review those; no migration):**
Records and completion for the Help Desk capstone (a lab that takes an official grade). SOC's capstone and its completion path are unchanged.
- **Provisional Completion (Help Desk only):** a passing, instructor-approved capstone with no evaluator review recorded in `capstone_reviews` now reads "Provisional Completion" instead of "incomplete" on the transcript, the admin roster, the student detail panel and the completion report counts. It carries no completion date and no diploma until the admin records the review (approved). A review that asks for changes is not provisional. `academicStatusLabel` has a new `provisional_completion` value.
  - *Verification (added 2026-12-18, Megan):* verified by unit tests only (`tests/hdesk-capstone-records.test.js`, in `bash bin/ci-check.sh`). Hosted staging could not show it: the synthetic student's earlier modules were completed by override, so the server refused an instructor approval. Staging did show an admin saving a capstone review with no console error. PR #204 left the end-to-end Provisional check as a hand check before merge. Its review thread was resolved with no note of whether the check ran or the unit tests were accepted alone.
- **Records:** a returned official-grade capstone shows no score (`computeCapstoneRecord`); SOC keeps its latest-attempt fallback. A withdrawn stage-12 row is listed with the label "Withdrawn (returned after approval)".
- **Capstone package (cleaner, review panel):** `itsProveCleanEvents` (capstone only) windows only events other than the remote session's records and screens opened; any dropped event sets `logTrimmed`, and the byte trim takes the oldest event across all tickets, harmless ones first. The instructor panel shows the remote session's prompts, answers and log, and a line when the record was trimmed. Other Prove Its are cleaned as before.
- **Portfolio artifact:** a kept capstone attempt with no artifact gets one on a later status check (`itsProveEnsureArtifact`, once per page load).
- **Live notice:** `describeLearnerLiveChange` takes the user as a third argument and says "Module 11 is complete." (not "Module 12 is now open.") while the capstone gate is closed.

**2026-11-30 (Megan; branch `shared/module-twelve-prove-it`, PR #200 "Module 12: the capstone Prove It (scored on the server, graded by the instructor)", stacked on PR #199; shared `portal/app.js` (`ITS12_BREAKDOWN_LABELS`, `computeCapstoneRecord`, the capstone student view), `portal/it-support-shared.js` (the Prove It cleaner, review panel and grading card), `supabase/migrations/20261130190000_hdesk_its12_prove.sql` (the scoring engine, `capstone_submissions`), `supabase/tests/hdesk_its12_prove.sql`, `supabase/tests/hdesk_faculty_gate.sql`, `portal/index.html`, `ui/index.html` — please review those; the SOC engine and the SOC capstone are touched by the engine change only through additive code):**
Module 12's capstone is now a Prove It scored on the server. The key is loaded by hand and is not in the repo.
- **Engine (additive, in `20261130190000`):** `prove_check` has a `within` check (reads one part of the work), `prove_validate_key` and `prove_score` have a `rollup` competency (equal-weight parts, such as one per ticket; its points are the average of the parts) and a `cap_if` on a judgment part. A key that uses none of these scores exactly as before; the SOC and Help Desk engine tests pass unchanged.
- **`capstone_submissions`:** the insert policy now refuses `track_code = 'HDESK'` from the browser (every other track, SOC included, keeps its own insert). A trigger on `lab_attempt_grades` writes the Help Desk stage 12 row when an instructor approves a pass, from the official grade only (score and the four official parts); a later return of that attempt keeps the row, marked `withdrawn`. `computeCapstoneRecord` ignores a withdrawn row.
- **Shared Prove It code:** `itsCleanProveWork` has a `capstone` shape (several tickets, order, KB article, after-action review); `itsProveReceiveMessage` has an optional `onSaved` step (the capstone page writes its portfolio artifact there: the student's words, no score). The grading card draws a rollup competency's parts.
- **Not done:** a returned capstone does not refill the form from the server in another browser (the action log is cleared as for every Prove It); the same browser keeps its draft.

**2026-11-30 (Megan; branch `shared/module-twelve-capstone-gate`, PR #199 "Module 12: capstone gate (what is left in Modules 1 to 11, server refusal, locked card list, admin view)", stacked on PR #198 "Module 12: module page"; shared `portal/app.js` (`fetchUserDetails`, `hasModuleAccess`, `moduleCard`, `renderStudentDetail`, `loadAdminStudentDetail`), `supabase/migrations/20261130180000_hdesk_capstone_gate.sql`, `supabase/tests/hdesk_capstone_gate.sql`, `portal/index.html`, `bin/ci-check.sh` and the shared tests `tests/hdesk-capstone-gate.test.js`, `tests/hdesk-readings-done.test.js` and `tests/hdesk-m01-practice-lab.test.js` — please review those):**
Help Desk Module 12 (key `its-12`, the capstone) now opens only when every part of Modules 1 to 11 is complete: every reading marked done, every check passed, every guided lab and practice set submitted (Module 4's two ungraded VM labs included) and every Prove It approved by the instructor. An admin module override (`admin_set_module_override()`) counts as met for that module. The SOC course and the other programs are untouched.
- **Migration `20261130180000_hdesk_capstone_gate.sql`:** adds `hdesk_capstone_gate_items` (96 rows: labels and links only; read for signed-in users, no write grants), `hdesk_capstone_gate_missing(p_user)` (security definer; a student may ask only about themself, an admin about anyone, the Help Desk course instructor about Help Desk students) and a `BEFORE INSERT` trigger on `lab_attempts` that refuses a Help Desk `lab-its-12-capstone` attempt while the list is not empty. The trigger skips inserts with no signed-in user (SQL Editor, service role). No existing table or view changes.
- **`portal/app.js` (shared):** `fetchUserDetails` reads the list for the Help Desk track only (`user.capstoneGate`, `{ loaded, items }`; a failed read is `loaded: false`). `hasModuleAccess` has one new branch for the `it-support` module flagged `isCapstone`: open only when the list loaded and is empty (fail closed). Every other program, and every other module, takes the old path. The locked card shows the checklist; the admin student detail shows a "Capstone gate" panel for Help Desk students.
- **Tests:** `tests/hdesk-m01-practice-lab.test.js` skips the gate migration when it checks that no migration names the practice tickets (the gate lists them as things to submit; it maps no lab to a module). `tests/hdesk-readings-done.test.js` now lists Module 11. The new test checks the migration's seed against each page's reading headings, check flags and lab keys.
- **Anything Alex's code must know:** a new Help Desk reading, check or lab in Modules 1 to 11 must be added to `hdesk_capstone_gate_items` in a migration, or it does not gate Module 12. The new test fails when a page and the seed disagree.

**2026-11-29 (Megan; branch `shared/module-eleven-prove-it`, PR #195 "Module 11: Prove It (one security ticket graded by the instructor)", stacked on PR #194 "Module 11: module page"; shared `portal/data.js` (Lab 11.1 becomes Practice It), `supabase/migrations/20261129120000_hdesk_its09_prove.sql`, `supabase/tests/course_module_labs_gates_completion.sql`, `supabase/tests/hdesk_faculty_gate.sql`, `supabase/tests/hdesk_its09_prove.sql`, `portal/index.html`, `ui/index.html`, `bin/ci-check.sh` and the shared tests `tests/hdesk-module-page-states.test.js`, `tests/hdesk-prove-resubmit-fresh-log.test.js`, `tests/hdesk-m07-console-a.test.js`, `tests/hdesk-m07-console-b.test.js` and `tests/module-card-state.test.js` — please review those):**
Help Desk Module 11 (key `its-09`) now completes on its Prove It, the one-ticket security shift opened with `?prove=its-09` (`HD_PROVE_SHIFTS['its-09']` in `ui/helpdesk-data.js`, rubric `lab-its-09-prove-it` in `portal/admin-sheets/hdesk-prove-rubrics.js`, weights 17 / 17 / 16 / 28 / 22, a 20-minute coaching time box). The course page's Prove It card is open (`ITS09_PROVE_OPEN`). The answer key is not in the repository; it is loaded by hand, as for Modules 1 to 10.
- **Migration `20261129120000_hdesk_its09_prove.sql` (modelled on the Module 10 one):** refuses to run if a `lab-its-09-prove-it` attempt was already reviewed; `lab-its-09-security-incidents` gets `gates_completion = false`; `lab-its-09-prove-it` is added with `gates_completion` and `requires_official_score`; `lab-its-09-practice-tickets` gets no row; the before-image of every demoted `its-09` `module_progress` row goes to `module_progress_its09_gate_backup` (RLS on, no API access). No scoring or view change.
- **`portal/data.js` (shared):** `lab-its-09-security-incidents` gets `phase: 'practice'`. Nothing else changes; no key renamed; minutes unchanged.
- **Shared tests:** the module-page-states test deletes `phase` from its own copy of the stand-in lab (it tests a gating lab); the two Module 7 console tests leave `its-09` out of the "older shifts" loops, as they do for Modules 9 and 10; the resubmit test and the card-state test list `its-09`; two SQL tests now treat Module 11 as a Prove It module (the unflagged sample lab is `lab-its-12-capstone`). One guard was narrowed on purpose: `tests/hdesk-m11-practice-tickets.test.js` no longer forbids the Prove It ticket id anywhere in `ui/helpdesk-data.js`, only outside its own marked Prove shift block (the student-facing ticket text lives there, as in Modules 8 to 10). No other assertion was weakened.
- **`ui/helpdesk.js` and `ui/helpdesk-data.js` (shared):** an alert's `shifts` flag may now be `prove:<module key>`, so SEC-402 shows only in the `its-09` Prove shift (it was in every Prove shift after the earlier console part). `hdSecurityAlerts` reads it. The older Prove shifts' pins in `tests/hdesk-m11-console-b.pins.json` were regenerated for that one change (their Endpoint Security list loses SEC-402).
- **Returned attempts:** the existing "a returned attempt starts with an empty action log" fix covers `its-09` (its test now lists the key).

**2026-11-29 (Megan; branch `shared/module-eleven-page`, stacked on PR #188 "Module 11: simulator content"; shared `portal/data.js` (the `its-09` module entry and its lab entries), `portal/it-support-shared.js` (one cap in `itsCleanCoachWork`), `portal/index.html`, `bin/ci-check.sh`, `tests/hdesk-module-page-states.test.js`, `tests/hdesk-returned-lab-resubmit.test.js` and `tests/hdesk-prove-submit.test.js` — please review those):**
Help Desk Module 11 (key `its-09`) now has its own course page, `portal/it-support-module-09.js` (and `it-support-module-09.css`), on Module 10's page pattern. It replaces the shared `itsRegisterCoachModule` template for this module. Two lessons, five readings (Lesson 11.1: Readings 1 and 2; Lesson 11.2: Readings 3, 4 and 5), eight tables, five diagrams, an 8-question Security check and a 5-question Escalation check (each complete at 70%, saved to `module_progress.case_state` under `its09-page-v1`: completion flags and times only), and cards for Lab 11.1, Lab 11.2 and the Prove It (shows "opens soon", launches nothing yet).
- **`portal/data.js` (shared):** the 30-minute lab `lab-its-09-security-incidents` is split 12 / 8 / 10 onto itself, `lab-its-09-practice-tickets` and `lab-its-09-prove-it`, all ITHD-101.8; its title and description are rewritten; the module shows `labs: 3`. Lab 11.1 still gates the module (no `phase`) until the Prove It part. No key was renamed; the module still totals 120 minutes and `bin/its-curriculum-check.js` still reads `'its-09': [60, 60]`.
- **Shared tests:** no Help Desk module uses the shared walkthrough page any more, so the three tests that exercised it now build one stand-in page from `itsRegisterCoachModule` in Module 11's place. No assertion was weakened. `itsRegisterCoachModule` itself now has no caller outside tests: a cleanup candidate.
- **`portal/index.html` (shared):** the new stylesheet and new cache values for `data.js`, `it-support-module-09.js` and `admin-sheets/hdesk.js`.
- **`portal/it-support-shared.js` (shared):** `itsCleanCoachWork` kept only the first 8 tickets of a coach's work. Lab 11.1 sends 9, in the simulator's own order, so on hosted staging the Part A ticket was dropped and the page refused to save the lab. The cap is now 12. It only lets more tickets through; no earlier module sends more than 8. A page test sends the nine in the order seen on staging.

**2026-11-29 (Megan; branch `shared/module-ten-coderabbit-fixes`, PR #192 "Module 10 CodeRabbit fixes"; shared `portal/index.html`, `ui/index.html` and the check code in the Help Desk page files `portal/it-support-module-01.js`, `-02`, `-03`, `-04`, `-05`, `-06`, `-07`, `-08` and `-11` — please review those):**
Review fixes for Module 10 (key `its-08`) after its Prove It merged. No migration.
- **Page files with a check retry (shared pattern, nine files):** Start again is now off while a passing check's save is still on its way (`its0NCheckSaving`, cleared in the save callback, which `LabRuntime.saveCaseState` always calls). Before, Start again cleared the answers during a pending save, and a failed save then lost the pass with no Try again. Module 10's file also moves focus to the check's status line when a failed-save redraw removes the focused answer button, as the other eight files already do. The test `tests/case-state-save-result.test.js` (`testStartAgainDuringAFailedSave`) was rewritten for this: Start again is refused while saving and works after the save settles.
- **`ui/helpdesk.js` (shared by every Help Desk module):** `hdRedactCommand` also masks `ConvertTo-SecureString -AsPlainText -Force <word>` (flags first). The Practice feedback rule `action` takes an optional `to` (the last kept change of that kind ended on that value). Remote console only: `whoami` answers as SYSTEM, `Add-`, `Move-` and `Rename-AD…` are "not recognized", `Get-WinEvent -ComputerName <other host>` and the Event log tab on a PC with no event logs earn no event-log credit, and a Quick Assist code typed after its shown expiry is expired.
- **Module 10 content:** HD-2223 counts as done only while not Resolved; ticket 10-B's feedback needs the projector kept at 1920 × 1080; Lab 10.1 Part B's handoff step has a `nudge`; Reading 3 and Table 5 add "If there is smoke or fire, also follow the site's emergency procedure."
- **Not changed:** the "Complete before the save is confirmed" pattern in the page files (a separate shared task is planned).

**2026-11-29 (Megan; branch `shared/readings-mark-as-done`, PR #191 "Help Desk readings: Mark as done on every reading"; shared `portal/it-support-shared.js`, `portal/it-support-shared.css`, `portal/app.js` (`moduleNavStatuses`), `portal/index.html`, `bin/ci-check.sh` and `tests/hdesk-m01-orientation.test.js` — please review those):**
Every Help Desk module page with readings (Modules 1 to 10) now shows a "Mark as done" button at the end of each reading, with an undo link. The date is saved in `module_progress.case_state` under the state id `<module key>-readings-v1` as `{ readings: { "<module key>-reading-<n>": <time stamp> } }`; "Done" shows only after the write is confirmed, and a failed write leaves the reading as it was. Each page's "Readings" rail row is complete only when all its readings are done. Nothing is gated by it yet; a later change reads these dates on the server.
- **`portal/app.js` (shared):** `moduleNavStatuses` skips a row that has `nonBlocking: true` when it looks for the row that locks the rest, and never locks or marks that row "current". Only the Help Desk Readings rows set it; SOC rails are unchanged (a test covers this). The rail percent now counts Readings only once they are marked done, so it starts lower for existing students (display only).
- **`portal/it-support-shared.js` / `.css` (shared):** the helper and its styles. SOC pages are not touched.
- **Tests:** new `tests/hdesk-readings-done.test.js`; in `tests/hdesk-m01-orientation.test.js` the two rail percent numbers changed (13 to 0, 38 to 25) for the reason above. No other assertion changed.
- Not done on purpose: the Module 11 page (key `its-09`, old shared template) and Module 12 (`its-12`) have no button yet; they get it when their pages are built.

**2026-11-27 (Megan; branch `shared/module-ten-prove-it`, PR #182 "Module 10: Prove It (one remote-support ticket graded by the instructor)"; shared `portal/data.js`, `portal/it-support-shared.js`, `portal/index.html`, `ui/index.html`, `bin/ci-check.sh`, `tests/module-card-state.test.js`, `tests/hdesk-prove-resubmit-fresh-log.test.js`, `tests/hdesk-m07-console-a.test.js`, `tests/hdesk-m07-console-b.test.js`, `supabase/tests/course_module_labs_gates_completion.sql`, `supabase/tests/hdesk_faculty_gate.sql` and migration `supabase/migrations/20261127220000_hdesk_its08_prove.sql` — please review those):**
Help Desk Module 10 (key `its-08`) now completes on its Prove It (`lab-its-08-prove-it`, `?prove=its-08`): one ticket on Module 3's one-ticket form with a key-finding note, worked in a remote session on one desk PC (the session screens, the Remote Support command console and the Service Desk PowerShell), the knowledge base and a call with the user, scored at submit by the shared engine and graded by the instructor. Lab 10.1 (`lab-its-08-unfamiliar-problems`) is Practice It (`phase: 'practice'` in `portal/data.js`). Built after the Module 10 page PR.
- **Migration (shared, `supabase/`):** `lab-its-08-prove-it` gates Module 10 with an official grade; `lab-its-08-unfamiliar-problems` stays mapped and saving and no longer gates; `lab-its-08-practice-tickets` gets no row. A guard refuses to run if a `lab-its-08-prove-it` attempt is already reviewed. The migration, its rollback and its tests follow Module 9's.
- **`portal/it-support-shared.js` (shared):** the Prove It cleaner now keeps the remote session's records (`remote_say`, `remote_ask`, `remote_session`, `remote_session_end`) with their own fields in full, trims them last and refuses (never cuts) a package that still doesn't fit; the review panel lists the Say to the user lines with their times, the prompts and the session log. Every other Prove It's events are cleaned exactly as before.
- **Shared simulator code (`ui/helpdesk.js`, Help Desk file, shared by every Help Desk module):** a typed password literal (`ConvertTo-SecureString "…"`, `-NewPassword "…"`, `-AccountPassword "…"`) is refused before it runs in the Service Desk PowerShell and the remote console and is masked everywhere it could be saved; a returned Prove It attempt also clears a remote session; a view-only Quick Assist session blocks command writes too.
- **Tests:** `tests/hdesk-prove-resubmit-fresh-log.test.js` now covers `its-08`; Modules 7's console tests skip the new Prove shift, as they do for Modules 8 and 9. No assertion was weakened.

**2026-11-27 (Megan; branch `hdesk/m10-page`, PR #181 "Module 10: module page (three readings, diagrams, two checks and lab cards)"; shared `portal/data.js` (the `its-08` module entry and its lab entries), `portal/index.html`, `bin/ci-check.sh`, `tests/hdesk-module-page-states.test.js`, `tests/hdesk-returned-lab-resubmit.test.js` and `tests/hdesk-prove-submit.test.js` — please review those):**
Help Desk Module 10 (key `its-08`) now has its own course page, `portal/it-support-module-08.js` (and `it-support-module-08.css`), on Module 9's page pattern. It replaces the shared `itsRegisterCoachModule` template for this module only. The page shows Lessons 10.1 to 10.3 with three readings (10.2 and 10.3 both sit on `its-08-lesson-02`, a page change only; both lesson entries keep `minutes: 60`), Tables 1 to 7, five diagrams, a six-question Learn It check in Lesson 10.2 and an eight-question A+ check in Lesson 10.3 (saved to `module_progress.case_state` under `its08-page-v1`: completion flags and their times only), and cards for Lab 10.1, Lab 10.2 and the Prove It ("Opens soon", launches nothing yet).
- **`portal/data.js` (shared):** the 30-minute lab `lab-its-08-unfamiliar-problems` is split 12 / 8 / 10 onto itself, `lab-its-08-practice-tickets` and `lab-its-08-prove-it`, all ITHD-101.8, and its title and description are rewritten. Lab 10.1 still gates the module (no `phase`) until the Prove It part. The module shows `labs: 3`. No key was renamed; the module still totals 120 minutes and `bin/its-curriculum-check.js` still reads `'its-08': [60, 60]`.
- **Shared tests:** Module 10 no longer uses the shared walkthrough page, so the tests that used it as the example now use Module 11 (key `its-09`, coach `hd-m09`). No assertion was weakened.
- **`portal/index.html` (shared):** the new stylesheet and new cache values for `data.js`, `it-support-module-08.js` and `admin-sheets/hdesk.js`.
- **Admin sheet (Help Desk file):** titles for the two new lab keys; Lab 10.2 is a completion record only.
- **How this was checked (2026-11-28):** `node bin/its-curriculum-check.js` exits 0 and reports ITHD-101.8 = 4h and "every lesson matches the hour mapping totals". The only migration that names a Module 10 lab, `supabase/migrations/20260916100000_verified_assessment_progress.sql`, puts only `lab-its-08-unfamiliar-problems` in `course_module_labs`, so Lab 10.1 is still the gate in the repo. Not checked: the `course_module_labs` rows on staging and production.

**2026-11-27 (Megan; branch `shared/coderabbit-review-guidelines`, PR #178 "Add CodeRabbit-only review guidelines"; shared `.coderabbit.yaml` and new `.coderabbit/review-guidelines.md` — please review those):**
CodeRabbit now also reads `.coderabbit/review-guidelines.md`, six short review rules that only CodeRabbit uses. Claude Code doesn't load this file; build rules stay in `CLAUDE.md` and `.claude/rules/`. The new `knowledge_base.code_guidelines.filePatterns` entry adds to CodeRabbit's defaults, so it still reads `CLAUDE.md`, `AGENTS.md` and `.claude/rules/**`.
- **`.coderabbit.yaml` (shared):** one `knowledge_base` block and one header comment line. No review setting changed.
- **For you:** rule 4 says the shared save code in `portal/app.js` and `portal/lab-runtime.js` is yours, so CodeRabbit should flag problems there and not suggest module-level workarounds. Rules 1, 2, 3 and 6 are worded for Help Desk content but apply to any track; tell Megan if one fits SOC badly.

**2026-11-27 (Megan; branch `shared/m09-prove`, PR #173 "Module 09: Prove It (one connectivity ticket graded by the instructor)"; shared `portal/data.js`, `portal/index.html`, `ui/index.html`, `bin/ci-check.sh`, `tests/module-card-state.test.js`, `tests/hdesk-prove-resubmit-fresh-log.test.js`, `tests/hdesk-m07-console-a.test.js`, `tests/hdesk-m07-console-b.test.js`, `supabase/tests/course_module_labs_gates_completion.sql`, `supabase/tests/hdesk_faculty_gate.sql` and migration `supabase/migrations/20261127060125_hdesk_its04_prove.sql` — please review those):**
Help Desk Module 9 (key `its-04`) now completes on its Prove It (`lab-its-04-prove-it`, `?prove=its-04`): one ticket on Module 3's one-ticket form with a key-finding note, worked on one docked laptop with Module 9's network screens and typed commands, the knowledge base and a chat with the user, scored at submit by the shared engine and graded by the instructor. Lab 9.1 (`lab-its-04-connectivity`) is Practice It. Built after PR #172.
- **Migration (protected):** a copy of the its-06 migration with the names changed. `lab-its-04-connectivity` stops gating (its row stays); `lab-its-04-prove-it` gates with `requires_official_score`. Unsupported its-04 `complete` rows are backed up (`module_progress_its04_gate_backup`, RLS on, no API access) and demoted. `lab-its-04-practice-tickets` gets no row. No function or view changes. Rollback is in the header. New SQL test `supabase/tests/hdesk_its04_prove.sql` (it also exercises the engine's `let` bindings and `jsonpath` time-order checks on a made-up key).
- **`portal/data.js` (shared):** Lab 9.1 gets `phase: 'practice'`. No key, minute or order change.
- **No change to `portal/it-support-shared.js`:** typed commands, chat messages and screen changes reach the attempt as `command_run`, `caller_question` and `action_taken` events with their times, which the cleaner already keeps. The laptop's state at submit is a small summary (`machine.adapters`), inside the cleaner's 4 KB machine limit.
- **SQL tests (shared):** `course_module_labs_gates_completion.sql` and `hdesk_faculty_gate.sql` now expect Module 9 to gate on its Prove It; the faculty-gate records setup completes its-04 directly.
- **Other shared tests:** `tests/hdesk-prove-resubmit-fresh-log.test.js` now also runs its-04; `tests/hdesk-m07-console-a.test.js` and `tests/hdesk-m07-console-b.test.js` skip Module 9's Prove shift, as they skip Modules 7 and 8.
- **For your agent:** new Prove-only options in `ui/helpdesk.js`, off for every older shift: a shift's `networkSummary: true` sends `machine.adapters` instead of the whole machine (and puts it back on a returned attempt in another browser); a Prove caller question can carry `afterSeen: { computer, key }` (offered once that screen was opened) and `replyWhen: [{ when, reply }]` (a reply that waits for machine values, as arrivals do).

**2026-11-26 (Megan; branch `shared/m09-page`, PR #172 "Module 09: module page (five readings, diagrams, a cable-and-tool card sort, two checks and lab cards)"; shared `portal/data.js` (the `its-04` module entry and its lab entries), `portal/index.html`, `ui/index.html` (three Help Desk cache values, 2026-11-27), `bin/ci-check.sh` and `tests/hdesk-module-page-states.test.js` — please review those):**
Help Desk Module 9 (key `its-04`) now has its own course page, `portal/it-support-module-04.js`, on Module 8's page pattern. It replaces the shared `itsRegisterCoachModule` template for this module only. The page shows the four filed lessons with five readings (9.1 holds Readings 1 and 2, both on `its-04-lesson-01`, a page change only), Tables 1 to 11, five diagrams, a cable-and-tool card sort, and two checks saved to `module_progress.case_state` (id `its04-page-v1`; completion flags and their times only, no answers or score). It also has cards for Lab 9.1, Lab 9.2 and the Prove It ("Opens soon", launches nothing yet). Built after PR #171; `ui/index.html` gets new cache values for `helpdesk.js`, `helpdesk-data.js` and `helpdesk-coaches.js`, because #171's last commit changed them under the keys already on production. No migration.
- **`portal/data.js` (shared):** the old 180-minute lab `lab-its-04-connectivity` is now "Lab 9.1 · Guided Lab: the connectivity checklist", 75 minutes (ITHD-101.7 75). Two new labs: `lab-its-04-practice-tickets` ("Lab 9.2 · Practice tickets (not graded)", 70 minutes, `phase: 'practice'`) and `lab-its-04-prove-it` ("Prove It: Independent Ticket", 35 minutes), both ITHD-101.7. ITHD-101.7 keeps 180 lab minutes; the module still totals 480 minutes, with `labs: 3`. The summary, the four lesson objectives and the skills are rewritten. `bin/its-curriculum-check.js` passes unchanged at 3,600 technical minutes. No key, lesson title, lesson minute or module order changed.
- **Gating is unchanged:** Lab 9.1 has no `phase: 'practice'`, because it is still Module 9's `course_module_labs` gating row until the Prove It migration.
- **Tests (shared):** new `tests/hdesk-m09-page.test.js` in `bin/ci-check.sh`. In `tests/hdesk-module-page-states.test.js` Module 9 joins the modules skipped by the shared-page loop.
- **For your agent:** `.its04-shell` is a new page shell class; its rail layout is in `portal/it-support-module-04.css`. If the shared rail layout in `module-labs.css` changes for `.its01-shell`, make the same change for `.its04-shell` too.

**2026-11-26 (Megan; branch `shared/m08-prove`, PR #166 "Module 08: Prove It (one identity ticket graded by the instructor)"; shared `portal/data.js`, `portal/index.html`, `bin/ci-check.sh`, `tests/module-card-state.test.js`, `tests/hdesk-prove-resubmit-fresh-log.test.js`, `tests/hdesk-m07-console-b.test.js`, `supabase/tests/course_module_labs_gates_completion.sql`, `supabase/tests/hdesk_faculty_gate.sql` and migration `supabase/migrations/20261126162912_hdesk_its06_prove.sql` — please review those):**
Help Desk Module 8 (key `its-06`) now completes on its Prove It (`lab-its-06-prove-it`, `?prove=its-06`), one ticket on Module 3's one-ticket form with a key-finding note, worked on the User Directory, Active Directory with Module 8's account controls, the Entra admin center, two evidence cards and a one-question call, scored at submit by the shared engine and graded by the instructor. Lab 8.1 (`lab-its-06-identity-access`) is Practice It. Stacked on PR #165.
- **Migration (protected):** a copy of the its-05 migration with the names changed. `lab-its-06-identity-access` stops gating (its row stays); `lab-its-06-prove-it` gates with `requires_official_score`. Unsupported its-06 `complete` rows are backed up (`module_progress_its06_gate_backup`, RLS on, no API access) and demoted. `lab-its-06-practice-tickets` gets no row. No function or view changes. Rollback is in the header. New SQL test `supabase/tests/hdesk_its06_prove.sql`.
- **`portal/data.js` (shared):** Lab 8.1 gets `phase: 'practice'`. No key, minute or order change.
- **No change to `portal/it-support-shared.js`:** the request opened from the ticket and the messages to other teams reach the attempt as `action_taken` events (value `request-opened:<approver>` or `team-message:<team>`), a type the cleaner already keeps, and show in the panel's actions list.
- **SQL tests (shared):** `course_module_labs_gates_completion.sql` and `hdesk_faculty_gate.sql` now expect Module 8 to gate on its Prove It; the faculty-gate records setup completes its-06 directly.
- **Other shared tests:** `tests/hdesk-prove-resubmit-fresh-log.test.js` now also runs its-05 and its-06; `tests/hdesk-m07-console-b.test.js` skips Module 8's Prove shift, as it skips Module 7's.
- **For your agent:** two new Prove shift flags in `ui/helpdesk.js`, both off for every older shift: `ticketActions: true` lets a Prove ticket's `console.convert` and `console.teamMessages` draw (a returned attempt clears the request and the messages, as it clears the other actions), and `userDirectory: true` lists the shift's own users in the User Directory and shows titles there, on the user pane and in `Get-ADUser -Properties Title, OfficePhone, Manager`.

**2026-11-26 (Megan; branch `shared/m08-page`, PR #165 "Module 08: module page (four readings, diagrams, an account-status card sort, two checks and lab cards)"; shared `portal/data.js` (the `its-06` module entry and its lab entries), `portal/index.html`, `bin/ci-check.sh` and `tests/hdesk-module-page-states.test.js` — please review those):**
Help Desk Module 8 (key `its-06`) now has its own course page, `portal/it-support-module-06.js`, on Module 7's page pattern. It replaces the shared `itsRegisterCoachModule` template for this module only. The page shows the three filed lessons as four readings (8.1; 8.2; 8.3 holds Readings 3 and 4, both on `its-06-lesson-03`, a page change only), six tables, four diagrams, an account-status card sort, and two checks saved to `module_progress.case_state` (id `its06-page-v1`; completion flags `cardSortCompleted`, `learnCheckCompleted` and `aplusCheckCompleted` and their times only, no answers or score). It also has cards for Lab 8.1, Lab 8.2 and the Prove It ("Opens soon", launches nothing yet). Stacked on PR #164. No migration.
- **`portal/data.js` (shared):** the old 135-minute lab `lab-its-06-identity-access` is now "Lab 8.1 · Guided Lab: an identity morning", 55 minutes (ITHD-101.6 55). Two new labs: `lab-its-06-practice-tickets` ("Lab 8.2 · Practice tickets (not graded)", 50 minutes, `phase: 'practice'`) and `lab-its-06-prove-it` ("Prove It: Independent Ticket", 30 minutes), both ITHD-101.6. ITHD-101.6 keeps 135 lab minutes. The module still totals 360 minutes, with `labs: 3`. The summary, the three lesson objectives and the skills are rewritten. `bin/its-curriculum-check.js` passes unchanged at 3,600 technical minutes. No key, lesson title, lesson minute or module order changed.
- **Gating is unchanged:** Lab 8.1 has no `phase: 'practice'`, because it is still Module 8's `course_module_labs` gating row until the Prove It migration.
- **Tests (shared):** new `tests/hdesk-m08-page.test.js` in `bin/ci-check.sh`. In `tests/hdesk-module-page-states.test.js` Module 8 joins the modules skipped by the shared-page loop.
- **For your agent:** `.its06-shell` is a new page shell class; its rail layout is in `portal/it-support-module-06.css`. If the shared rail layout in `module-labs.css` changes for `.its01-shell`, make the same change for `.its06-shell` too. The card sort reuses Module 4's global `its02-sort-*` classes from `it-support-module-02.css`.

**2026-11-25 (Megan; branch `shared/m07-prove`, PR #161 "Help Desk Module 7 Prove It: one server ticket graded by the instructor"; shared `portal/it-support-shared.js`, `portal/admin-sheets/hdesk-prove-rubrics.js`, `portal/data.js`, `portal/index.html`, `bin/ci-check.sh`, `tests/module-card-state.test.js`, `supabase/tests/course_module_labs_gates_completion.sql`, `supabase/tests/hdesk_faculty_gate.sql` and migration `supabase/migrations/20261126021451_hdesk_its05_prove.sql` — please review those):**
Help Desk Module 7 (key `its-05`) now completes on its Prove It (`lab-its-05-prove-it`, `?prove=its-05`), one ticket on Module 3's one-ticket form with a key-finding note, worked on the read-only server screens of Module 7's console parts, scored at submit by the shared engine and graded by the instructor. Lab 7.1 (`lab-its-05-server-ad`) is Practice It. Stacked on PR #160.
- **Migration (protected):** a copy of the its-07 migration with the names changed. `lab-its-05-server-ad` stops gating (its row stays); `lab-its-05-prove-it` gates with `requires_official_score`. Unsupported its-05 `complete` rows are backed up (`module_progress_its05_gate_backup`, RLS on, no API access) and demoted. `lab-its-05-practice-tickets` gets no row. No function or view changes. Rollback is in the header. New SQL test `supabase/tests/hdesk_its05_prove.sql`.
- **`portal/it-support-shared.js` (shared, Help Desk functions only):** a rubric with `machineSummary: false` shows no computer-at-submit section on the matrix review panel (Module 7's work is on read-only server screens). Every other rubric leaves the flag unset and reads as before. SOC code doesn't call this.
- **`portal/admin-sheets/hdesk-prove-rubrics.js`:** new `'lab-its-05-prove-it'` entry, general terms only.
- **`portal/data.js` (shared):** Lab 7.1 gets `phase: 'practice'`. No key, minute or order change.
- **SQL tests (shared):** `course_module_labs_gates_completion.sql` and `hdesk_faculty_gate.sql` now expect Module 7 to gate on its Prove It; the faculty-gate records setup completes its-05 directly, as it does the other Prove It modules.
- **For your agent:** a Prove ticket's `console.caller` may now carry `limit` (how many questions the user answers). Module 6's caller has none, so nothing changes for it or any older shift.

**2026-11-25 (Megan; branch `shared/m07-page`, PR #160 "Help Desk Module 7 page: five readings, diagrams, two checks and lab cards"; shared `portal/data.js` (the `its-05` module entry and its lab entries), `portal/index.html`, `bin/ci-check.sh` and `tests/hdesk-module-page-states.test.js` — please review those):**
Help Desk Module 7 (key `its-05`) now has its own course page, `portal/it-support-module-05.js`, on Module 6's page pattern. It replaces the shared `itsRegisterCoachModule` template for this module only. The page shows the four filed lessons as five readings (7.1; 7.2 holds Readings 2 and 3, both on `its-05-lesson-02`, a page change only; 7.3; 7.4), six tables, five diagrams, two checks saved to `module_progress.case_state` (id `its05-page-v1`; completion flags `learnCheckCompleted` and `aplusCheckCompleted` and their times only, no answers or score; choices shuffled per student and per attempt), and cards for Lab 7.1, Lab 7.2 and the Prove It ("Opens soon", launches nothing yet). Stacked on PR #159. No migration.
- **`portal/data.js` (shared):** the old 255-minute lab `lab-its-05-server-ad` is now "Lab 7.1 · Guided Lab: the morning server check", 120 minutes (ITHD-101.5 90, ITHD-101.6 30). Two new labs: `lab-its-05-practice-tickets` ("Lab 7.2 · Practice tickets (not graded)", 90 minutes, `phase: 'practice'`, 50 / 40) and `lab-its-05-prove-it` ("Prove It: Independent Ticket", 45 minutes, 25 / 20). The parents keep 165 and 90 lab minutes. The module still totals 720 minutes, with `labs: 3`; the summary and the four lesson objectives are rewritten (navigate, don't build). `bin/its-curriculum-check.js` passes unchanged at 3,600 technical minutes. No key, lesson title, lesson minute or module order changed.
- **Gating is unchanged:** Lab 7.1 has no `phase: 'practice'`, because it is still Module 7's `course_module_labs` gating row until the Prove It migration.
- **Tests (shared):** new `tests/hdesk-m07-page.test.js` in `bin/ci-check.sh`. In `tests/hdesk-module-page-states.test.js` Module 7 joins the modules skipped by the shared-page loop.
- **For your agent:** `.its05-shell` is a new page shell class; its rail layout is in `portal/it-support-module-05.css`. If the shared rail layout in `module-labs.css` changes for `.its01-shell`, make the same change for `.its05-shell` too.

**2026-11-25 (Megan; branch `shared/m06-prove`, PR #155 "Help Desk Module 6 Prove It: one endpoint ticket graded by the instructor"; shared `portal/it-support-shared.js`, `portal/admin-sheets/hdesk-prove-rubrics.js`, `portal/data.js`, `portal/index.html`, `bin/ci-check.sh`, `tests/module-card-state.test.js`, `tests/hdesk-m01-guided-lab.test.js`, `tests/hdesk-m04-console-features.test.js`, `supabase/tests/course_module_labs_gates_completion.sql`, `supabase/tests/hdesk_faculty_gate.sql` and migration `supabase/migrations/20261125052435_hdesk_its07_prove.sql` — please review those):**
Help Desk Module 6 (key `its-07`) now completes on its Prove It (`lab-its-07-prove-it`, `?prove=its-07`), one ticket on Module 3's one-ticket form with a key-finding note, worked on one simulated laptop with the Module 5 and Module 6 tool screens, scored at submit by the shared engine and graded by the instructor. Lab 6.1 (`lab-its-07-app-cert`) is Practice It. Stacked on PR #154.
- **Migration (protected):** `lab-its-07-app-cert` stops gating (its row stays); `lab-its-07-prove-it` gates with `requires_official_score`. Unsupported its-07 `complete` rows are backed up (`module_progress_its07_gate_backup`) and demoted, as in the its-03 migration. `lab-its-07-practice-tickets` gets no row. No function or view changes. Rollback is in the header. New SQL test `supabase/tests/hdesk_its07_prove.sql`.
- **`portal/it-support-shared.js` (shared, Help Desk functions only):** `ITS_PROVE_EVENT_TYPES` gains `caller_question` (a question asked in the simulator's chat: `value` is its id, `label` its text). With `simulatorWork`, the matrix review panel shows "Questions asked in the chat" when there are any, and "The laptop at submit" also lists browser extensions, extensions removed, real-time protection, exclusions, allowed items and running processes when the package has them. Module 4's and Module 5's panels read as before. No change to `itsCleanProveWork`. SOC code doesn't call these.
- **`portal/data.js` (shared):** Lab 6.1 gets `phase: 'practice'`. No key, minute or order change.
- **SQL tests (shared):** `course_module_labs_gates_completion.sql` and `hdesk_faculty_gate.sql` now expect Module 6 to gate on its Prove It. The faculty-gate test's sample "unflagged lab that still gates" moves from `lab-its-07-app-cert` to `lab-its-08-unfamiliar-problems` (Module 10); so does the one in `tests/module-card-state.test.js`.
- **Other shared tests:** `tests/hdesk-m01-guided-lab.test.js` counts 13 numbered articles on the shared knowledge-base page, not 14: KB-0080 moved into Module 6's own article list. `tests/hdesk-m04-console-features.test.js` skips Module 6's Prove shift, as it does Module 5's.
- **For your agent:** a Prove ticket's `console.caller` is now honoured (questions with a plain reply only; no password or waiting replies). Every older Prove shift has none, so nothing changes for them.

**2026-11-24 (Megan; branch `shared/m06-page`, PR #154 "Help Desk Module 6 page: readings, diagrams, knowledge check and lab cards"; shared `portal/data.js` (the `its-07` module entry and its lab entries), `portal/index.html`, `bin/ci-check.sh` and `tests/hdesk-module-page-states.test.js` — please review those):**
Help Desk Module 6 (key `its-07`) now has its own course page, `portal/it-support-module-07.js`, on Module 5's page pattern. It replaces the shared `itsRegisterCoachModule` template for this module only. The page shows three lessons (6.1 on `its-07-lesson-01`; 6.2 and 6.3 both on `its-07-lesson-02`, a page change only), three readings, five tables, three diagrams, a five-question knowledge check saved to `module_progress.case_state` (id `its07-page-v1`; completion flag only, no answers or score; choices shuffled per student as on Module 4's page), and cards for Lab 6.1, Lab 6.2 and the Prove It ("Opens soon", launches nothing yet). Stacked on PR #153. No migration.
- **`portal/data.js` (shared):** the old 30-minute lab `lab-its-07-app-cert` is now "Lab 6.1 · Guided Lab: endpoint check", 12 minutes. Two new labs: `lab-its-07-practice-tickets` ("Lab 6.2 · Practice tickets (not graded)", 8 minutes, `phase: 'practice'`) and `lab-its-07-prove-it` ("Prove It: Independent Ticket", 10 minutes). All are ITHD-101.4. The module still totals 120 minutes, with `labs: 3`; `bin/its-curriculum-check.js` passes unchanged at 3,600 technical minutes. No key, lesson title, lesson minute or module order changed.
- **Gating is unchanged:** Lab 6.1 has no `phase: 'practice'`, because it is still Module 6's `course_module_labs` gating row until the Prove It migration.
- **The generic Assessment Lab box is gone from Module 6's page** (attempt key `its-07-assessment-module`), as on Modules 1 to 5. Attempts already saved under that key stay in the database and the review queue.
- **Tests (shared):** new `tests/hdesk-m06-page.test.js` in `bin/ci-check.sh`. In `tests/hdesk-module-page-states.test.js` Module 6 joins the modules skipped by the shared-page loop, and its walkthrough-return row now uses Module 11 (key `its-09`, coach `hd-m09`). They check the same behaviour as before.
- **For your agent:** `.its07-shell` is a new page shell class; its rail layout is in `portal/it-support-module-07.css`. If the shared rail layout in `module-labs.css` changes for `.its01-shell`, make the same change for `.its07-shell` (and `.its03-shell`, `.its10-shell`, `.its11-shell`).

**2026-11-24 (Megan; branch `shared/m05-prove`, PR #150 "Help Desk Module 5 Prove It: one Windows ticket graded by the instructor"; shared `portal/it-support-shared.js`, `portal/admin-sheets/hdesk-prove-rubrics.js`, `portal/data.js`, `portal/index.html`, `bin/ci-check.sh`, `tests/module-card-state.test.js`, `supabase/tests/course_module_labs_gates_completion.sql`, `supabase/tests/hdesk_faculty_gate.sql` and migration `supabase/migrations/20261124200131_hdesk_its03_prove.sql` — please review those):**
Help Desk Module 5 (key `its-03`) now completes on its Prove It (`lab-its-03-prove-it`, `?prove=its-03`), one ticket on Module 3's one-ticket form, worked on one simulated laptop with Module 5's Windows tool screens, scored at submit by the shared engine and graded by the instructor. Lab 5.1 (`lab-its-03-blank-desktop`) is Practice It. Stacked on PR #149.
- **Migration (protected):** `lab-its-03-blank-desktop` stops gating (its row stays); `lab-its-03-prove-it` gates with `requires_official_score`. Unsupported its-03 `complete` rows are backed up (`module_progress_its03_gate_backup`) and demoted, as in the its-02 migration. `lab-its-03-practice-tickets` gets no row. No function or view changes. Rollback is in the header. New SQL test `supabase/tests/hdesk_its03_prove.sql`.
- **`portal/it-support-shared.js` (shared, Help Desk functions only):** with `simulatorWork`, `itsProveMatrixReviewPanel` shows "The laptop at submit" (startup apps, installed apps, restarts, last boot time) when the package's machine summary has `startup` or `installed`; otherwise it shows Module 4's print queues exactly as before. No change to `itsCleanProveWork`. SOC code doesn't call these.
- **`portal/data.js` (shared):** Lab 5.1 gets `phase: 'practice'`, so Lab Attempts labels it PRACTICE IT and the page shows "Complete" for a saved attempt. No key, minute or order change.
- **SQL tests (shared):** `course_module_labs_gates_completion.sql` and `hdesk_faculty_gate.sql` now expect Module 5 to gate on its Prove It. The faculty-gate test's sample "unflagged lab that still gates" moves from `lab-its-03-blank-desktop` to `lab-its-07-app-cert`.
- **Simulator (Help Desk files):** the Module 5 Prove package carries a small Windows summary instead of the whole machine. After a Restart, the fast boot time can also wait for named startup apps to be off (`bootSecondsAfterFixNeeds.startupOff`); no older ticket uses it.

**2026-11-24 (Megan; branch `shared/m05-page`, PR #149 "Help Desk Module 5 page: readings, diagrams, A+ check and lab cards"; shared `portal/data.js` (the `its-03` module entry and its lab entries), `portal/index.html`, `bin/ci-check.sh`, `tests/hdesk-module-page-states.test.js`, `tests/hdesk-returned-lab-resubmit.test.js` and `tests/hdesk-prove-submit.test.js` — please review those):**
Help Desk Module 5 (key `its-03`) now has its own course page, `portal/it-support-module-03.js`, on Module 3's page pattern. It replaces the shared `itsRegisterCoachModule` template for this module only. The page has two lessons holding three readings, a toolbox table, three diagrams, a four-question A+ check saved to `module_progress.case_state` (id `its03-page-v1`; completion flag only, no answers or score), and cards for Lab 5.1, Lab 5.2 and the Prove It ("Opens soon", launches nothing yet). Stacked on PR #146. No migration.
- **`portal/data.js` (shared):** the old 60-minute lab `lab-its-03-blank-desktop` is now "Lab 5.1 · Guided Lab: the slow-computer sequence and system repair", 25 minutes. Two new labs: `lab-its-03-practice-tickets` ("Lab 5.2 · Practice tickets (not graded)", 15 minutes, `phase: 'practice'`) and `lab-its-03-prove-it` ("Prove It: Independent Ticket", 20 minutes). All are ITHD-101.4. The module still totals 180 minutes, with `labs: 3`; `bin/its-curriculum-check.js` passes at 3,600 technical minutes. No key, lesson title, lesson minute or module order changed.
- **Gating is unchanged:** Lab 5.1 has no `phase: 'practice'`, because it is still Module 5's `course_module_labs` gating row until the Prove It migration. As with Modules 3 and 4 before their Prove Its: if that read fails, the module card's fallback list also counts `lab-its-03-prove-it`.
- **The generic Assessment Lab box is gone from Module 5's page** (attempt key `its-03-assessment-module`), as on Modules 1 to 4. Attempts already saved under that key stay in the database and the review queue.
- **Tests (shared):** new `tests/hdesk-m05-page.test.js` in `bin/ci-check.sh`. Module 5 no longer uses the shared walkthrough page, so the tests that used it as their example of that page now use Module 10 (key `its-08`, coach `hd-m08`, `lab-its-08-unfamiliar-problems`): `tests/hdesk-module-page-states.test.js`, `tests/hdesk-returned-lab-resubmit.test.js` and the "generic box" line in `tests/hdesk-prove-submit.test.js`. They check the same behaviour as before.
- **For your agent:** `.its03-shell` is a new page shell class; its rail layout is in `portal/it-support-module-03.css`. If the shared rail layout in `module-labs.css` changes for `.its01-shell`, make the same change for `.its03-shell` (and `.its10-shell`, `.its11-shell`).

**2026-11-24 (Megan; branch `shared/coach-panel-windows-wording`, PR #147 "Help Desk coach panel keeps Windows, PowerShell and Microsoft wording"; shared `ui/neutral-terminology.js`, `ui/index.html` (its `?v=` only), `bin/ci-check.sh` and new `tests/neutral-terminology-coach-panel.test.js` — please review those):**
The simulator's terminology layer kept Help Desk words ("Windows", "PowerShell", "Microsoft") only inside `#content` and `#sidenav`. The coach panel (`#coach-panel`, added to `body` by `ui/coach.js`) is outside both, so Help Desk coach steps said "Endpoint OS", "command shell" and "platform vendor" while the screen said Windows. `isHelpDeskTechnicalContent()` now also lists `#coach-panel`.
- **SOC:** no change. The keep-list still applies only when `body` has `wl-helpdesk`; on every SOC workload the coach panel and pages are neutralized as before. The new test proves both sides.
- No term, pattern or other container changed. No migration.

**2026-11-23 (Megan; branch `shared/m04-prove`, PR #143 "Help Desk Module 4 Prove It: one printer ticket graded by the instructor"; shared `portal/it-support-shared.js`, `portal/admin-sheets/hdesk-prove-rubrics.js`, `portal/data.js`, `portal/index.html`, `bin/ci-check.sh`, `tests/module-card-state.test.js`, `tests/hdesk-module-page-states.test.js`, `tests/hdesk-evidence-upload.test.js` and migration `supabase/migrations/20261123190000_hdesk_its02_prove.sql` — please review those):**
Help Desk Module 4 (key `its-02`) now completes on its Prove It (`lab-its-02-prove-it`, `?prove=its-02`), one ticket on Module 3's one-ticket form, worked on two simulated computers with typed commands and the printer screens, scored at submit by the shared engine and graded by the instructor. Its four older labs are Practice It. Stacked on PR #141.
- **Migration (protected):** the four older `lab-its-02-*` rows stop gating; `lab-its-02-prove-it` gates with `requires_official_score`. Unsupported its-02 `complete` rows are backed up (`module_progress_its02_gate_backup`) and demoted, as in the its-11 migration. No function or view changes. Rollback is in the header. SQL test `supabase/tests/hdesk_its02_prove.sql`.
- **`portal/it-support-shared.js` (shared, Help Desk functions only):** `itsProveMatrixReviewPanel` reads two optional rubric keys: `panelWriting` (its writing headings) and `simulatorWork` (adds KB searches, actions, commands and the print queues at submit). Module 3's panel renders exactly as before. No change to `itsCleanProveWork`. SOC code doesn't call these.
- **`portal/data.js` (shared):** the four older Module 4 labs get `phase: 'practice'`, so the admin Lab Attempts list now labels them PRACTICE IT and the page shows "Complete" for a saved attempt. No key, minute or order change.
- **Simulator (Help Desk files):** a Prove ticket may now turn on one more console feature: a plain late reply that waits for a machine value (no reopen, resume or approve). The Module 4 package carries a small print-queue summary instead of the whole machine.

**2026-11-23 (Megan; branch `shared/m04-page`, PR #141 "Help Desk Module 4 page: readings, diagrams, card sort, checks and lab cards"; shared `portal/data.js` (the `its-02` module entry and its lab entries), `portal/index.html`, `bin/ci-check.sh`, `tests/hdesk-module-page-states.test.js` and `tests/hdesk-evidence-upload.test.js` — please review those):**
Help Desk Module 4 (key `its-02`) has its rebuilt course page, `portal/it-support-module-02.js`, on the pattern of Modules 1 to 3: four lessons with three readings, four diagrams, a cloud models card sort, "Your first commands" and a six-command table in Lesson 4.2, a Lesson 4.2 check, a seven-question A+ check, and cards for Labs 4.1 to 4.4 and the Prove It ("Opens soon", launches nothing yet). Card sort and checks save only a completion flag to `module_progress.case_state` (id `its02-lab-state-v1`); no attempt rows, no score. No migration.
- **`portal/data.js` (shared):** `lab-its-02-device-manager` 30 → 25 minutes and `lab-its-02-print-spooler` 30 → 15, both ITHD-101.4; new `lab-its-02-prove-it`, 20 minutes, ITHD-101.4. The two VM labs stay 90 + 90 under ITHD-101.3. Module 4 still totals 660 minutes (`labs: 5`); `bin/its-curriculum-check.js` passes at 3,600. Lab titles and descriptions no longer name HD-2106, HD-2112 or a VirtualBox install. No key, lesson title, lesson minute or module order changed.
- **Gating is unchanged:** none of the four older keys has `phase: 'practice'`, because they are still Module 4's `course_module_labs` rows until the Prove It migration. As with Module 3 before its Prove It: if that read fails, the module card's fallback list also counts `lab-its-02-prove-it`.
- **Old screenshot upload on the two VM labs:** shown only to a student who already picked files, had a pick refused, or had an upload returned. Older upload attempts and their evidence sheet are unchanged.
- **Tests (shared):** new `tests/hdesk-m04-page.test.js` in `bin/ci-check.sh`; the walkthrough loop in `tests/hdesk-module-page-states.test.js` now skips `its-02`; `tests/hdesk-evidence-upload.test.js` covers the hidden upload box.

**2026-11-22 (Megan; branch `shared/m03-prove`, PR #138 "Help Desk Module 3 Prove It: one ticket graded by the instructor"; shared `portal/it-support-shared.js`, `portal/admin-sheets/hdesk-prove-rubrics.js`, `portal/data.js`, `portal/index.html`, `bin/ci-check.sh` and migration `supabase/migrations/20261123022947_hdesk_its11_prove.sql` — please review those):**
Help Desk Module 3 (key `its-11`) now completes on its Prove It (`lab-its-11-prove-it`, `?prove=its-11`), one ticket on Module 1's one-ticket Prove form, scored at submit by the shared engine from PR #122 and graded by the instructor. Lab 3.1 is Practice It.
- **Migration (protected):** `lab-its-11-handoff-documentation` stops gating; `lab-its-11-prove-it` gates with `requires_official_score`. Unsupported its-11 `complete` rows are backed up (`module_progress_its11_gate_backup`) and demoted. No function or view changes. Rollback is in the header.
- **`portal/it-support-shared.js` (shared, Help Desk functions only):** a rubric with `matrixFields: true` makes `itsCleanProveWork` check Class, Category, Impact, Urgency and the group, work out Priority itself (P1 to P5), and require the rubric's `writing` fields (refused above their limit, never cut). New `ITS_PROVE_GROUPS`, `itsProveElapsed`, event type `warm_handoff`, and `itsProveMatrixReviewPanel`. Module 1 and Module 2 packages clean and render as before. SOC code doesn't call these.
- **`portal/data.js` (shared):** Lab 3.1 gets `phase: 'practice'`. No key, minute or order change.

**2026-11-22 (Megan; branch `shared/m03-page`, PR #137 "Help Desk Module 3 page: readings, tables, diagrams, check and lab cards"; shared `portal/data.js` (the `its-11` module entry and its lab entries), `portal/it-support-shared.js`, `portal/index.html`, `bin/ci-check.sh` and `tests/hdesk-module-page-states.test.js` — please review those):**
Help Desk Module 3 (key `its-11`) now has its own course page, `portal/it-support-module-11.js`, on the pattern of Modules 1 and 2. It replaces the shared `itsRegisterCoachModule` template for this module only. The page has two lessons holding three readings, three reference tables, three diagrams, a knowledge check saved to `module_progress.case_state` (id `its11-page-v1`), and cards for Lab 3.1, Lab 3.2 and the Prove It. The Prove It card shows "Opens soon" and launches nothing yet. No migration.
- **`portal/data.js` (shared):** the old 75-minute lab `lab-its-11-handoff-documentation` is now "Lab 3.1 · Guided Lab: a frustrated caller", 25 minutes. Two new labs: `lab-its-11-practice-tickets` ("Lab 3.2 · Practice tickets", 20 minutes, `phase: 'practice'`) and `lab-its-11-prove-it` ("Prove It: Independent Ticket", 30 minutes). All are ITHD-101.2. The module still totals 210 minutes, with `labs: 3`; `bin/its-curriculum-check.js` passes at 3,600 technical minutes. No key, lesson title, lesson minute or module order changed.
- **Gating is unchanged:** Lab 3.1 has no `phase: 'practice'`, because it is still the `course_module_labs` gating row for Module 3, so the instructor review queue treats it as before. As with Module 2 until its Prove It shipped: if the `course_module_labs` read fails, the module card's fallback list also lists `lab-its-11-prove-it` as required. The page's lab counter and rail percent count it too.
- **The generic Assessment Lab box is gone from Module 3's page:** the page has its own "Assessment Lab" section, as Modules 1 and 2 do, so the shared code no longer adds the box (attempt key `its-11-assessment-module`). Attempts already saved under that key stay in the database and the review queue. No completion rule read them.
- **`portal/it-support-shared.js` (shared, Help Desk functions only):** `itsWalkthroughNoticeHtml` and `itsRefreshWalkthroughNotice` take an optional last argument, the message for a Finish that arrived too early. Without it they show the same text as before.
- **`bin/ci-check.sh` and tests (shared):** new `tests/hdesk-m03-page.test.js`. The shared walkthrough loop in `tests/hdesk-module-page-states.test.js` now skips `its-11`, which the new test covers.
- **For your agent:** `.its11-shell` is a new page shell class; its rail layout is in `portal/it-support-module-11.css`. If the shared rail layout in `module-labs.css` changes for `.its01-shell`, make the same change for `.its10-shell` and `.its11-shell`.

**2026-11-22 (Megan; PR #135 "CI refuses a migration dated before master's newest"; shared: `.github/workflows/ci.yml`, `bin/ci-check.sh`, new `bin/ci/check-migration-order.sh`, `bin/ci/check-branch-for-staging.sh`, `tests/staging-sync-scripts.test.js` — please review those):**
- `bin/ci-check.sh` now fails when a branch adds a file in `supabase/migrations/` whose 14-digit timestamp is the same as or older than the newest one on `origin/master`. PR #79's file was dated that way, and Staging sync broke after the merge.
- Fix for a failing branch: create the migration again with a newer timestamp (`supabase migration new`). If the old file already reached staging or production, ask first.
- Repository setting, live since 2026-11-22: the `protect-master` ruleset blocks a merge into `master` unless "Static application checks" passes and the branch is up to date with `master`. No one can bypass it, and direct pushes to `master` need the check too. Update your PR from `master` and let CI pass again before you merge. PR #133 needs this now.
- It also runs on a push to `master`, compared with the first parent, so it runs before the production Pages deploy. If an old-dated file does get merged, that deploy fails for that commit, and Staging sync stays broken until the file is renamed.
- It needs `origin/master` and history. Locally, run `git fetch origin` first. In a workflow, check out with `fetch-depth: 0`.
- Staging test branch runs the same script, and now also refuses an equal timestamp.

**2026-11-21 (Megan; PR #134 "Rename the PR #79 migration to today so staging sync works"; shared: `supabase/migrations/`, `supabase/tests/`, `tests/approved-below-pass.test.js`):**
- PR #79's migration `20261021120000_approved_below_pass_allows_resubmit.sql` is renamed to `20261121230614_approved_below_pass_allows_resubmit.sql`. The old date sorted before migrations staging already had, so Staging sync refused it on every merge after #79. It never reached staging.
- `guard_lab_attempt_single_pending()` is now the Oct 29 body (`20261029234710`) plus Alex's below-pass rule. An approved below-pass attempt, or one with a critical error, allows a resubmit. An approved passing attempt refuses one.
- Assessment Lab box keys (`<module>-assessment-module`) stay guarded: one waiting submission, and an approved box refuses a new one. Box attempts are saved `submitted` with no score, so the pass rule alone would unlock them after approval.
- Test: `supabase/tests/approved_below_pass_resubmit.sql`. Rollback: re-run the `20261029234710` body.
- Production: a person applies it in the SQL Editor before merging. Nobody has recorded whether the old `20261021120000` file was applied to production; the dry run reports it.

**Owner environment note (2026-10-21):** through 2026-11-02, treat all supplied credentials as staging credentials, regardless of the portal banner. Alex clarified that the currently open pre-launch UAT environment is synthetic even if its banner says “prod.” Continue in the existing logged-in student/faculty sessions; do not substitute credentials or infer the environment from the banner. Do not launch `bin/dev.sh` for this clickthrough.

**SOC student-lifecycle UAT persistence rule (2026-10-21; applies to every module and every continuation of this UAT):** before marking any module/surface complete, inventory and verify **every editable student input** across Learn It, Practice It, Prove It, and supplemental labs. Explicitly include every quiz choice and answer, text/editor field, query and query name, saved/scheduled query and schedule setting, rule/configuration, pin/unpin and evidence selection, verdict/rationale, note, ticket field, dropdown, checkbox/toggle, automation body/payload, workflow/guide state, Prove It response, and attempt/review state. Save via the UI, reopen the same surface and verify each control, then perform at least one full student-tab `localStorage` clear while preserving the existing signed-in session, refresh, and recheck **every inventoried value and saved artifact** for that module. Repeat the clear-and-refresh check for any surface changed by a later edit, submission, return, or review. Record control counts and field-by-field results, including blanks, inaccessible controls, or other gaps, in `docs/handoffs/STUDENT_LIFECYCLE_RUN_2026-10-21.md`; a generic “state persisted” note is insufficient. No database commands or data fixes during this UAT. The module is not persistence-complete until this inventory and verification are complete.

**Global Prove It status/color rule (SOC M01–M12; all Prove It labs and every continuation of this UAT):** every genuine, persisted submission awaiting faculty review must show a consistent **yellow** pending/review state across student and instructor views until faculty resolves it. Do not show a pending Prove It lab as green/complete or unlock the next module before approval. On approval, show the approved state in **green** and unlock only according to the passing/approval rules. On a failed/returned result, show **red** and make the required reattempt state clear; after a new valid attempt is submitted, return to **yellow** pending review. Check all modules and all relevant student/instructor surfaces after submit, reload, localStorage-clear recovery, approval, and return. A below-pass attempt must not be approved; record the attempt number, score, threshold, and decision separately. A persisted attempt proves submission only, not approval or module completion.

**PR #79 submit-latch invariant:** yellow “submitted/awaiting review” is allowed only after the attempt is durably saved and available in the instructor queue. If save fails, the UI must show the failure, reopen the work for retry, and never leave a false submitted/yellow latch. Exercise this alongside the global color lifecycle for every Prove It lab, including quick reload and tab-close recovery checks where applicable.

**Global status implementation checkpoint (2026-10-21):** the shared Academy navigation now derives Prove It and Module Review state from the latest durable instructor-review attempt. Pending is yellow and excluded from progress, returned is red and remains available for remediation, passing approval is green, and approved-below-pass is amber/incomplete. SOC M01–M12 assessment keys are explicit; other tracks use registered required-lab keys. Shared changes are in `portal/app.js`, `portal/module-registry.js`, `portal/module-labs.css`, and their `portal/index.html` cache-busters; PR #79's save/submit logic and SOC coursework did not change. Source syntax and diff whitespace checks passed. Browser verification on the M05 pending attempt confirmed yellow Assessment Lab/Module Review navigation rows and an “In review” yellow Assessment Lab summary; a subsequent Playwright snapshot timed out because the page stayed at Loading. The M05 below-pass attempt remains untouched pending faculty return. No Supabase migration or database command was needed. Full details: `docs/handoffs/STUDENT_LIFECYCLE_RUN_2026-10-21.md` and `docs/handoffs/SAVE_AND_SUBMIT_FIXES_2026-10-21.md`.

**2026-10-21 (Alex; PR #79 "SOC: keep every edit and never fake a submit"; READ FIRST — Megan and all devs):**
Full notes, the WHY, and Help Desk recommendations:
`docs/handoffs/SAVE_AND_SUBMIT_FIXES_2026-10-21.md`.
- **Do not edit SOC Analyst coursework** (`portal/soc-analyst-module-*.js`,
  `portal/soc-m*-assessment-*.js`, `portal/soc-console-*.js` and the other
  SOC files listed in section 3 of that doc). It is under an end-to-end
  student-lifecycle UAT (`docs/handoffs/STUDENT_LIFECYCLE_RUN_2026-10-21.md`),
  and any change there invalidates the test evidence. Ask Alex instead.
- **Shared save/submit logic is review-with-Alex only:** `portal/lab-runtime.js`,
  and in `portal/app.js` `recordLabAttempt`, `recordProveItAttempt`,
  `proveItLatchIsStale`, `persistModuleCaseState`, sign-out flush. In
  `portal/index.html` bump only your own files' `?v=`.
- What #79 fixes, all SOC modules M01–M12: (1) a reload or tab close within
  about a second of a change no longer loses it (B9). An unsynced marker
  keeps the newer browser copy and resends it instead of letting the older
  server row overwrite it. (2) A failed Prove It save no longer leaves
  "Submitted for faculty review" with nothing in the instructor queue. It
  rolls back with a red banner, and already-stuck students are reopened on
  load. (3) Returned M10/M12 work reopens for a redo.
- Help Desk has the same class of problems. The worst is H1: simulator ticket
  work (`defender-lab.helpdesk.state.v1`) is shared by every student on the
  same browser and never saved to the database. Recommended fixes are in
  section 4 of the doc. Alex will not edit Help Desk coursework.

**2026-11-20 (Megan; branch `shared/m02-prove`, PR #127 "Help Desk Module 2 Prove It: a six-ticket queue shift graded by the instructor" (number added 2026-11-21); new migration `supabase/migrations/20261120213000_hdesk_its10_prove_queue.sql`, shared `portal/it-support-shared.js`, `portal/data.js`, `portal/index.html`, `portal/admin-sheets/hdesk-prove-rubrics.js`, `bin/ci-check.sh`, new `supabase/tests/hdesk_its10_prove_queue.sql` — please review those):**
Help Desk Module 2 (key `its-10`) now has its Prove It: `?prove=its-10` opens a six-ticket queue shift in the simulator, scored at submit by your shared engine from PR #122 (no engine function is changed or replaced) and graded by the instructor. Module 2 now completes on `lab-its-10-prove-it`, not on Lab 2.1.
- **Migration:** moves Module 2's gate in `course_module_labs` (Lab 2.1 `lab-its-10-priority-queue` gets `gates_completion = false`; new row `lab-its-10-prove-it` with `gates_completion` and `requires_official_score` true). It refuses to run if a `lab-its-10-prove-it` attempt is already reviewed. It adds the backup table `module_progress_its10_gate_backup` (RLS on, no API access) and demotes HDESK `its-10` `complete` rows the verified view no longer supports, as `20261030175603` did for Module 1. No view, scoring function or grant on an existing table changes. The rollback is in the header.
- **`portal/it-support-shared.js` (shared, Help Desk functions only):** a rubric with `shape: 'queue'` sends `itsCleanProveWork` to the new `itsCleanProveQueueWork`, and `itsProvePrefillWork` and `itsProveReviewPanel` to queue branches (new `itsProveQueueReviewPanel`). A package and a rubric that disagree on the shape are refused. `ITS_PROVE_EVENT_TYPES` adds `field_set`, `order_changed` and `ticket_arrived`. The grading card's acknowledgement line now comes from `rubric.writingAck`, falling back to Module 1's text. Module 1's path is unchanged. SOC code doesn't call these functions.
- **Work package (`kind: 'hdesk-prove'`, `shape: 'queue'`):** `tickets.<id>` holds `{ number, impact, urgency, priority, ticketClass, parentId, position, reason }`, plus `order`, `rewrite`, `interrupt` and `elapsedSeconds`. The course page works out `priority` (Impact × Urgency) and `position` (place in `order`, 1 first) itself. Impact and urgency are strings; position is a number. A key for this shape reads them with `path_equals` and compares positions with `jsonpath` `match`.
- **`portal/data.js` (shared):** Lab 2.1 gets `phase: 'practice'`; the Prove It's objective no longer says "route each ticket". No key, minute or order change.
- **For your agent:** a new Prove It shape needs only a rubric `shape` and a cleaner branch; the engine's path checks already read any field.

**2026-11-20 (Megan; branch `shared/module-1-portal-labels-and-save-result`, PR #125 "Module 1 portal: a save that reports its result, rail labels, Awaiting review, Lessons 1.2 to 1.4"; shared `portal/app.js`, `portal/lab-runtime.js`, `portal/data.js`, `portal/index.html`, `bin/ci-check.sh` and shared tests — please review those):**
The shared case-state save now reports whether it worked, and Help Desk uses that, plus a few Help Desk-only labels, on the portal. SOC pages look and behave as before; tests show it.
- **`portal/app.js` `persistModuleCaseState` (shared):** resolves to `true` once the row holds the state and to `false` otherwise (bad arguments, a failed read or write, a throw, the 23505 retry failing, or an update that changed no row). It never rejects. The two `module_progress` updates now end in `.select('module_key')`, so an update that matches no row counts as a failed save. Before, the function resolved to `undefined` in every case.
- **`portal/lab-runtime.js` `saveCaseState` (shared):** takes an optional `options.onResult(ok)`. It still returns the state. A newer save that replaces a waiting one carries the waiting one's callbacks and reports to them too. Callers that pass no callback (every SOC module, Help Desk modules 2 and 10) are unchanged. `ok` is `true`, `false`, or `undefined` when the result isn't known; treat only `false` as a failure.
- **Rail (`moduleUnifiedNav`, shared):** a complete row with a `doneLabel` field shows that word next to the tick. Only Help Desk sets it (`itsLabRail`: "Complete" for Practice It, "Passed" for a passed Prove It; Module 1's checks: "Complete"). SOC rows set none, so they show only the tick as before.
- **Staff labels (shared):** `officialLabStanding` adds `awaiting` and `returned`. `officialAttemptRecord(row, standing, staffLabels)` and `computeModuleScores(..., { staffLabels })` show "Awaiting review" or "Returned" for the newest attempt only when `staffLabels` is true: the staff student page and the staff evidence download. Students' own Evidence Report and JSON export, the admin snapshot and the academic transcript keep "In progress". An awaiting attempt has an "Open attempt" button that switches to the Lab Attempts tab and opens its pill (key `<student_id>|<item name>`). `officialLabStanding` is used only for official-grade (Help Desk) labs, so SOC staff pages are unchanged. The Lab Attempts tab's "Under review" is unchanged.
- **Help Desk only:** the program legend (only for `truthfulModuleStates`) and a passed module's panel line; Module 1's card line, lesson text, Lab 1.2 title ("(not graded)" removed) and the Prove It objective in `portal/data.js` (no keys or minutes changed); the Module 1 page shows Lessons 1.2 to 1.4 with each lesson's check questions after it.
- **Tests:** new `tests/case-state-save-result.test.js` (in `bin/ci-check.sh`), including SOC rail rows with no label; `tests/module-card-state.test.js` and `tests/hdesk-faculty-grading.test.js` updated for the new wording.
- **For your agent:** to use the save result in an SOC module, pass `onResult` to `LabRuntime.saveCaseState` and act only on `false`. Don't rely on `persistModuleCaseState` returning `undefined`.

**2026-11-19 (Megan; branch `shared/m02-page`, PR #123 "Help Desk Module 2 page: readings, tables, diagrams, check and lab cards"; shared `portal/data.js` (the `its-10` module entry and its lab entries), `portal/index.html`, `bin/ci-check.sh` and `tests/hdesk-module-page-states.test.js` — please review those):**
Help Desk Module 2 (key `its-10`) now has its own course page, `portal/it-support-module-10.js`, on Module 1's pattern. It replaces the shared `itsRegisterCoachModule` template for this module only; other modules still use the template. The page has two lessons holding three readings, reference tables, three diagrams, a knowledge check saved to `module_progress.case_state` (id `its10-page-v1`), and cards for Lab 2.1, Lab 2.2 and the Prove It. The Prove It card shows "Opens soon" and launches nothing yet.
- **`portal/data.js` (shared):** the old 75-minute lab `lab-its-10-priority-queue` is now "Lab 2.1 · Guided Lab: queue shift", 35 minutes. Two new labs: `lab-its-10-practice-tickets` ("Lab 2.2 · Practice tickets", 20 minutes, `phase: 'practice'`) and `lab-its-10-prove-it` ("Prove It: queue shift", 20 minutes). All are ITHD-101.2. The module still totals 210 minutes, with `labs: 3`; `bin/its-curriculum-check.js` passes at 3,600 technical minutes. No key was renamed, so saved attempts under `lab-its-10-priority-queue` keep matching.
- **Gating is unchanged:** Lab 2.1 has no `phase: 'practice'`, because it is still the `course_module_labs` gating row for Module 2, so the instructor review queue and the status lines treat it as before. One difference: if the `course_module_labs` read fails, the module card's fallback list (`moduleRequiredLabKeys`) now also lists `lab-its-10-prove-it` as required, and the page's lab counter and rail percent count it, until the Prove It part ships. The Module 2 Prove It part will add the gating row for `lab-its-10-prove-it` in a migration and move Lab 2.1 to Practice It then. No migration in this PR.
- **`bin/ci-check.sh` and tests (shared):** new `tests/hdesk-m02-page.test.js`. The shared walkthrough loop in `tests/hdesk-module-page-states.test.js` now skips `its-10`, which the new test covers.
- **For your agent:** `.its10-shell` is a new page shell class; its rail layout is in `portal/it-support-module-10.css`, not in `module-labs.css`. If the shared rail layout in `module-labs.css` changes for `.its01-shell`, make the same change for `.its10-shell`.

**2026-11-19 (Megan; branch `shared/server-note-check-accepts-dash-labels`, PR #119 "Prove It: the server's work-note check accepts the same labels as Practice"; new migration `supabase/migrations/20261119070547_prove_note_check_dash_labels.sql`, shared `supabase/tests/prove_it_auto_scoring.sql`, comments in `ui/helpdesk.js` and `tests/hdesk-prove-mode.test.js` — please review those):**
The server's Prove It work-note check (`public.prove_note_missing`, used by the `note_parts` check in `prove_check`) now uses the same label rule as the simulator's Practice check (`hdNoteLabels` in `ui/helpdesk.js`, changed 2026-11-15). Before, a label counted only before a colon ("Reported:"). Now a label also counts before a dash (hyphen, en dash or em dash), a full stop or a line break, but only at the start of the note, at the start of a line, or right after `.` `;` or `,`. So "Reported - ..." earns the note part, and "the user tried. She restarted" is still not a Tried part. The 8-character minimum, the 8,000-character cut and the label list are unchanged.
- **Migration:** `20261119070547_prove_note_check_dash_labels.sql` replaces only the body of `prove_note_missing(text, text[])` (same signature, `immutable`, `set search_path = public`) and repeats its `revoke` from `public`, `anon` and `authenticated`. No table, policy or grant changes. Rollback: re-run the function from `20261110200000_prove_it_auto_scoring.sql`.
- **Scores:** saved recommendations don't change. A staff rescore of an undecided attempt uses the new rule. The automatic score is a staff-only recommendation; the instructor's approval is still the grade of record. The new rule almost always accepts more. One narrow case can now score lower: a colon-style note with a bare label word, at the start of a line or right after `.` `;` or `,`, followed by a dash, full stop or line break. The note now splits there, so the part before can fall under 8 characters. Examples: "Reported: abcd", new line, "Tried", new line, "abcd"; and "Reported: no wifi, tried - x. Result: fixed after reboot", which now loses Reported as well as Tried. Practice already behaves this way.
- **Tests:** `supabase/tests/prove_it_auto_scoring.sql` adds the cases of `testNoteRule` (`tests/hdesk-m01-ticket-1d.test.js`) and three checks through `prove_check` and `prove_score` with the made-up demo key. The SQL copy matches the browser on 20,030 generated notes, including two places where Postgres and JavaScript regular expressions differ (Postgres takes the longest alternative; `\m` treats accented letters as word characters). The migration header explains both.
- **SOC:** no SOC Prove It is known to use `note_parts`. Answer keys live only in the database, so the production dry run lists every active key that uses it. If an SOC key does, its note scores follow the new rule too.
- **On staging now:** the Staging test branch run put `20261119070547_prove_note_check_dash_labels.sql` on the staging database on 2026-11-19 (run 44478722666, commit `c86725b`). Until this PR merges, Staging sync fails on every merge to `master`.
- **For your agent:** if the Practice note rule in `ui/helpdesk.js` changes, change `prove_note_missing` in a new migration in the same PR, and keep the SQL cases in step with `testNoteRule`.

**2026-11-19 (Megan; branch `shared/agent-rules-index-paths`, PR #118 "Agent rules: the rule index in CLAUDE.md lists every path the rule files cover"; shared `CLAUDE.md` (Domain rules index) and `.claude/rules/database.md` — please review those):**
Docs only; no portal, database or workflow code changes. The Domain rules index in `CLAUDE.md` had drifted from the rule files' own `paths:` frontmatter, so Codex, which uses the index because it does not load `.claude/rules/`, could miss a rule file that Claude Code applies.
- **`CLAUDE.md` (shared):** each index row now names its rule file's `paths:` as literal paths. New: `bin/lib/**` and `bin/db-*.sh` (`database.md`); `bin/db-security-check.sh` (`testing.md`); `README.md` and `CONTRIBUTING.md` (`docs-handoffs.md`); the grading row's `portal/*-module-*.js`, `portal/*-shared.js`, `portal/prove-it-gate.*`, `portal/lab-runtime.js`, `portal/case-record.js`, `portal/*assessment*`, `portal/*scorer*`, `portal/admin-*`, `portal/admin-sheets/**` and the `supabase/migrations/*grad*`, `*prove*` and `*lab*` migrations (`grading-assessment.md`); `portal/module-registry.js`, `portal/*-module-*.js`, `portal/learn-it-*` and `bin/*curriculum-check.js` (`curriculum.md`); and the full `supabase/migrations/*storage*` path (`evidence-uploads.md`). Checked by script against every rule file's frontmatter. No rule text changed.
- **`.claude/rules/database.md` (shared):** removed the sentence naming the PRs that first used the production SQL Editor method; the method itself is unchanged.
- **For your agent:** when a rule file's `paths:` changes, update its row in the `CLAUDE.md` index in the same PR, or Codex will not see the change.

**2026-11-19 (Megan; branch `shared/coach-panel-and-sim-theme-links`, PR #117 "Simulator: no saved coach in a launch that didn't ask for one, and no theme 404s"; shared `ui/coach.js` (`boot()`), `ui/index.html` and `tests/coach-reload-resume.test.js` — please review those):**
A saved coach no longer follows a student into a simulator launch that didn't ask for it. Before, `boot()` restored any coach found in the tab's sessionStorage whenever the address had no `?coach=`. A new tab opened from the course page starts with a copy of that tab's sessionStorage. So after a Help Desk Finish that couldn't reach the course page, "Coursework" turned the simulator tab into the course page, and the next lab opened from it (Lab 1.2's practice set) showed the Lab 1.1 coach panel, also after a reload (seen on staging 2026-11-16, reproduced in the test).
- **`ui/coach.js` (shared):** with no `?coach=`, a saved coach is restored only when it isn't a Help Desk coach (`resumeAcrossLaunches`) and the launch isn't a practice set (`?practice=`). Otherwise the tab's copy is dropped, with its `mnt.coach.lastModule` (left there, the corner dock offered SOC Module 1's "Take the tour" in the Help Desk practice set); the Help Desk in-progress record in localStorage stays, so reopening that lab still resumes it. Help Desk coaches always launch with `?coach=<id>`, and a reload keeps it, so their reloads are unchanged.
- **SOC:** unchanged. Coaches launched with `?coach=` (m01 and the others) take the same path as before, and the in-simulator orientation tour (`m01-orientation`, started with no `?coach=`) is still restored on a reload. New test `testSocTourReloadKeepsStep`; the existing SOC m01 launch, reload and Finish tests pass unchanged.
- **`ui/index.html` (shared):** removed the two tags that loaded `../portal/theme.css` and `../portal/theme.js`. Deployed, the simulator is at `/sim/` and the portal at `/`, so they asked for `/portal/theme.*` and returned 404 on every simulator load; locally `ui/` is the server root, so they never loaded there either. Nothing on screen changes in either simulator. `coach.js`'s `?v=` is bumped.
- **For your agent:** if an SOC coach ever needs to come back on a load without `?coach=`, that still works for coaches without `resumeAcrossLaunches`; don't set `resumeAcrossLaunches` on an SOC coach that relies on it.

**2026-11-15 (Megan; branch `shared/help-desk-module-order`, PR #112 "Help Desk: show and unlock modules in the rebuilt course order (L-013)"; shared `portal/data.js` (it-support program and the module-map normalizer), `portal/app.js` (admin student detail sort, new `adminModuleOrder()`), `portal/index.html`, `bin/ci-check.sh` and shared Help Desk tests — please review those):**
Help Desk modules now show and unlock in the rebuilt course order (ITHD-101.1 to 101.9). Only each module's display `number` and `week` changed. Keys, file names, lesson/lab keys, coach IDs, saved-state IDs, minutes, allocations and hours are unchanged, so saved attempts and completions stay on the same key. New order: 1 `its-01`, 2 `its-10`, 3 `its-11`, 4 `its-02`, 5 `its-03`, 6 `its-07`, 7 `its-05`, 8 `its-06`, 9 `its-04`, 10 `its-08`, 11 `its-09`, 12 `its-12`.
- **File names no longer match module numbers.** `portal/it-support-module-10.js` is Module 2, and `-02.js` is Module 4. Each file header now names its number and key. Pages register by display number (`registerModuleLab` / `itsRegisterCoachModule` `moduleNumber`), so `#/program/it-support/module/2` opens `its-10`.
- **`portal/data.js` (shared):** the Help Desk week groups are written out; `weekGroups()` and `skeleton()` are unchanged and no longer used for Help Desk. The normalizer after `PROGRAMS` now orders each program's `modules` map by `number` (a stable sort). SOC, AI/ML and Electrical are already in number order, so their maps are unchanged; `tests/hdesk-module-order.test.js` checks that.
- **`portal/app.js` (shared):** the admin student detail module table sorts by display number (`adminModuleOrder()`), not by `module_key`. For SOC this gives the same order as before. The lab-attempt table under it still sorts by `lab_key`, as before, for every program.
- **Unlocking:** `hasModuleAccess` is unchanged; it already unlocks by `number`. With Module 1 done, `its-10` opens and `its-02` stays locked until `its-10` and `its-11` are complete.
- **No migration.** `public.modules` and `my_module_access()` were dropped in `20260828160000_simplify_schema.sql`; nothing reads module numbers from the database.
- **Tests:** Help Desk tests that opened pages by number (`MODULE_LABS['it-support/<n>']`) now look up the page by key. New `tests/hdesk-module-order.test.js` (in `bin/ci-check.sh`) holds the order and checks the catalogue, week groups, page registry, lab links, lesson labels, coach numbers and Finish links, and admin sheet labels. No SOC test changed.
- **For your agent:** never derive a Help Desk module's number, week or route from its key or file name; read `number` from `portal/data.js`. Help Desk staging test accounts with progress on `its-02` now show Module 4 complete while Modules 2 and 3 are not; reset them with Reset Progress.

**2026-11-14 (Megan; branch `shared/agent-rules-refactor`, PR #110 "Agent rules: one core rule file plus domain rules by path"; shared `CLAUDE.md`, `AGENTS.md`, `CONTRIBUTING.md`, new `.claude/rules/*.md` (9 files), `docs/operations/AI_AGENT_RULES.md`, `docs/operations/STAGING_AUTOMATION.md`, `docs/operations/OPERATIONS.md`, `docs/RELEASE_VERSIONING.md`, `README.md`, `bin/run-module-agents.sh` (one "read first" line), `.gitignore`, two broken links in `ui/NODE_MAP.md` and `local-tasks/README.md`, and two `git mv`s into `archive/` — please review all of it, it changes the rules your agent reads):**
Docs only; no portal, database or workflow code changes.
- **New rule layout.** `CLAUDE.md` is now the core rule set for every agent
  (rules only; the dated status notes are gone, still in git history). Domain
  rules live in `.claude/rules/` (database, staging-deploy, grading-assessment,
  ui-frontend, curriculum, evidence-uploads, simulator, testing,
  docs-handoffs). Claude Code loads each one when it reads a file matching
  its `paths:`; Codex reads `AGENTS.md`, which points it to `CLAUDE.md`'s
  index. `docs/operations/AI_AGENT_RULES.md` is now a pointer so old links
  work. `docs/operations/PROJECT_GUIDE_FOR_AI.md` moved to
  `archive/historical-plans/` (it said there was no auth or database), and
  `archive/legacy-sc200-simulator/AGENTS.md` is now `AGENTS.legacy.md` so
  Codex stops auto-loading it.
- **`CLAUDE.md` no longer says to read `NEXT_SESSION.md` before anything
  else.** Agents read a handoff only when the task touches that work. Your
  call: if you want the old line back, restore it.
- **An agent may now start Staging test branch without asking** and must
  report which migrations it put on staging (this replaces "ask again for
  every run" from the 2026-11-13 entry). Before a run with migrations it
  reads each new one and stops to ask if one drops a table or column,
  deletes or truncates rows, or goes outside the task. Agents still never
  run `supabase db push` or `functions deploy`, and never touch `staging`.
- **Staging test branch accepts only `hdesk/` and `shared/` branches.**
  `CONTRIBUTING.md` still lists `soc/` and `m360/` prefixes, so a `soc/`
  branch can't use the workflow today. Rename the branch to `shared/…`, or
  widen the name check in `bin/ci/check-branch-for-staging.sh`.
- **Production migrations** (`.claude/rules/database.md` and
  `STAGING_AUTOMATION.md` "Production migrations"): a person applies a PR's
  migrations in the production SQL Editor before merging, with a dry-run
  script (`begin;`, migrations, checks, a raised "DRY RUN OK, NOTHING
  SAVED") and an apply script (`begin;`, migrations, the
  `schema_migrations` insert, `commit;`). Never link the CLI to production.
- **Hand staging push form** (fallback only, a person runs it), checked
  against `supabase db push --help` on CLI 2.118.0:
  `supabase db push --linked --project-ref xbblgtrfwgeiyttdlbue --dry-run`.
  `.github/workflows/supabase-change-reminder.yml` still prints the older
  "`db push` has no `--project-ref` option" advice; not changed here.
- **Needs Alex's confirmation:**
  - Dropping "read `NEXT_SESSION.md` before anything else" (above).
  - Squash and merge for every PR, including shared PRs others depend on
    (`CONTRIBUTING.md` used to say regular merge for maintenance PRs).
  - A Prove It critical error is an automatic zero: the rule now applies to
    Help Desk only; other programs ask their owner. Please confirm whether
    SOC follows it (`.claude/rules/grading-assessment.md`, updated 2026-11-14).
- **Also:** `.claude/work/` is now in `.gitignore` (the rules send drafts,
  keys and production scripts there). The grading and evidence rules also
  load when an agent edits `portal/app.js`, and `CLAUDE.md` keeps the
  "read `docs/LAB_ASSESSMENT_STANDARD.md` before Learn/Practice/Prove It,
  scoring, review or completion changes" line.

**2026-11-12 (Megan; branch `shared/test-account-progress-reset`, PR #109 "Admin: reset progress for test accounts (all or selected modules)"; shared `portal/app.js`, `bin/ci-check.sh`, `supabase/migrations/20261110120000_test_account_progress_reset.sql`, `supabase/migrations/20261112120000_test_account_flag_rpc_only.sql`, `supabase/tests/test_account_progress_reset.sql`, `supabase/tests/test_account_flag_rpc_only.sql`, plus `tests/test-account-reset.test.js` — please review all of it, it's all shared):**
Admins can mark an account as a **test account** on the roster and then erase
its coursework: all of it, or only the modules they tick. Real students,
admins and instructors can never be reset. This is the roster and database
you share, and you haven't seen either migration on master yet.
- **For your code or agent:**
  - **Roster (admin only, never the instructor dashboard):** each row gets a
    "Test account" checkbox and a solid red **Reset Progress** button, built
    by `testAccountRosterControlsHtml()`. The button is on every row but has
    `hidden` unless the row is a test account, so the checkbox shows it at
    once. Don't add a display class (`inline-flex`, `block`, …) to it: in the
    bundled Tailwind that overrides `hidden` and the button would show on
    real students (a test checks this). A **TEST** badge sits next to the ID.
  - **Reset dialog** (`openTestResetModal`): erase all, or selected modules.
    The admin types **RESET** (exact uppercase, spaces around it ignored,
    `testResetConfirmed()`), not the student ID. It **no longer downloads a
    progress file**; the warning tells the admin to use the roster's Save
    Progress File first if they want a copy. The automatic snapshot before
    an enrolled → disenrolled toggle is unchanged.
  - **Student side, every program:** at sign-in `buildUserFromSession` calls
    `applyPendingProgressReset()` (not for admins or instructors). If an
    admin reset the account since this browser last looked, it clears that
    account's browser-held progress once. Another student's own saved work
    on the same browser is kept: keys ending in their `student-…` id (the
    Help Desk Prove It and practice drafts, `mnt-portal.lab-state.v1.*`, the
    module engagement list) and a coach resume record (`mnt.coach.resume`)
    that names them. The id is `LabRuntime.anonymousStudentId`, the one
    every simulator launch sends as `student=`; a test checks they match.
    If you add a per-student simulator key, end its name with that id.
    Known limit: simulator keys with no student id (the SOC simulator's
    `defender-lab.*` keys, `defender-lab.helpdesk.state.v1`) and the
    imported labs' `mission_next_progress_ext` are shared by everyone on the
    browser, so an erase-all clears them for everyone there. Use test
    accounts on QA browsers, not a real student's. Close any open simulator
    tabs before signing back in after a reset; an open tab can write the
    erased work back.
    `signIn()` (the login form, no page reload) now runs the same check, so
    every student login in every program does one extra read
    (`students.progress_reset_at` for that student); admins and instructors
    skip it.
    Known limit: a second module reset before the student signs in replaces
    the first, so only the latest one is cleared in that browser.
  - **Two migrations.** Megan runs both, on staging and on production before
    merging.
    - `20261110120000_test_account_progress_reset.sql`: the flag and reset
      columns on `students`, `admin_set_test_account()`,
      `admin_reset_test_progress()` (logged to `test_account_progress_resets`),
      and admin Storage access to a **test account's own** evidence folder
      only. **Applied on staging; not yet on production.** Its
      timestamp is older than PR #107's, so on production
      `supabase db push` needs `--include-all`. It must stay byte-for-byte
      the same; any change goes in a new migration.
    - `20261112120000_test_account_flag_rpc_only.sql`: a trigger on
      `students`. `students_admin_update` let an admin set `is_test_account`
      (or the reset markers) by a direct API update, on any row, skipping the
      functions' checks. Now API roles (`authenticated`, `anon`) can change
      those three columns only through the two admin functions. For every
      caller, a row can't become both a test account and an admin or
      instructor. The service role and the SQL editor can still set the flag
      on a learner. **Applied on staging; not yet on production.** Every other
      `students` edit (enrollment toggle, names) works as before.
  - **Before the migrations are applied** (e.g. the portal deploys first):
    the roster shows no test-account controls, and the sign-in check sees
    "column does not exist" and does nothing. Both are tested.
  - **Tests:** `tests/test-account-reset.test.js` is in `bin/ci-check.sh`.
    The two SQL tests run on the local stack with `bin/db-security-check.sh`
    and aren't in CI. In the first one, two checks were wrong and are fixed:
    a learner's update of `students` matches no row rather than raising, and
    deleting from `storage.objects` now needs
    `storage.allow_delete_query = 'true'`, as Storage's own API sets.

**2026-11-13 (Megan; branch `shared/staging-test-branch`, PR #108 "Staging: test a feature branch on hosted staging in one run"; shared `.github/workflows/staging-test-branch.yml` (new), `bin/ci/check-branch-for-staging.sh` (new), `bin/ci/migrate-staging.sh`, `bin/ci-check.sh`, `tests/staging-sync-scripts.test.js`, `docs/operations/STAGING_AUTOMATION.md`, `docs/operations/AI_AGENT_RULES.md` — please review those):**
A new manual workflow, **Staging test branch**, replaces the hand steps for
testing a feature branch on hosted staging. Started from `master`
(`gh workflow run staging-test-branch.yml --ref master -f ref=<branch>`), it
checks the branch, applies only the branch's new migrations to the staging
database, and starts `deploy-staging.yml` in student-portal-staging with the
branch's full commit SHA. It never moves the `staging` branch and never
deploys Edge Functions. The hand steps stay in `STAGING_AUTOMATION.md` as
the fallback.
- **How it works:**
  - `preflight` (no secrets, runs no branch code):
    `bin/ci/check-branch-for-staging.sh` refuses the branch unless its name
    matches `^(hdesk|shared)/[a-z0-9._-]+$`, it exists, it contains the
    `master` tip, and every change under `supabase/migrations/` is a newly
    added plain `.sql` file named `<14 digits>_<lowercase_words>.sql` that
    sorts after `master`'s newest migration. Changes under
    `supabase/functions/` only add a "deploy by hand" note to the summary.
  - `migrate` (only when the branch adds migrations; `staging-sync`
    environment): checks out `master`'s scripts, takes only
    `supabase/migrations/` from the checked SHA, then runs
    `bin/ci/migrate-staging.sh` with `EXPECTED_MIGRATIONS`. That script now
    stops after the dry run if it names any file outside that list (fewer is
    allowed, so a rerun works). If the dry run names no file at all, it
    skips the real push, so a change in the CLI's wording can never let it
    apply unchecked migrations. **With `EXPECTED_MIGRATIONS` unset, Staging
    sync behaves exactly as before.**
  - `deploy-site` (`staging-sync` environment, `permissions: {}`): dispatches
    `deploy-staging.yml` with `-f ref=<full SHA>`. Unlike Staging sync, a
    missing `STAGING_DEPLOY_TOKEN` is an error, not a notice.
- **For your code or agent:**
  - It uses the same `staging-sync` concurrency group as Staging sync.
    GitHub keeps one waiting run per group, so a branch test can cancel a
    waiting Staging sync run (or the other way round); rerun it from
    `master` if it shows as cancelled.
  - While a branch's migration is on staging and not on `master`, Staging
    sync's `migrate-staging` fails on every merge ("Remote migration versions
    not found in local migrations directory"), as it already did with the
    hand steps. The docs now say so.
  - The branch's SQL runs on staging with full database rights, and anyone
    with write access can start the run. No branch code runs in a job that
    holds a secret.
  - `tests/staging-sync-scripts.test.js` now runs in `bin/ci-check.sh`, so
    in CI, `pages.yml` and `deploy-staging.yml` too. It works offline with
    throwaway git repos. Its boundary check now allows exactly two workflows
    to use the `staging-sync` secrets.
  - `AI_AGENT_RULES.md`: an agent may start Staging test branch from
    `master` for the current feature branch after the person approves that
    run; agents still never run `supabase db push`, never deploy functions,
    and never touch the `staging` branch.
- No migrations, no Supabase commands, nothing on production.

**2026-11-10 (Megan; branch `shared/hdesk-prove-auto-score`, PR #107 "Prove It automatic scoring: a staff-only recommendation the instructor confirms; critical errors are an automatic zero"; shared `supabase/migrations/20261110200000_prove_it_auto_scoring.sql`, `supabase/migrations/20261111120000_prove_it_critical_coaching_only.sql`, `supabase/tests/prove_it_auto_scoring.sql`, `supabase/tests/hdesk_faculty_gate.sql`, `portal/app.js`, `portal/index.html` and `bin/ci-check.sh`, plus Help Desk `portal/it-support-shared.js`, `portal/admin-sheets/hdesk-prove-rubrics.js` and tests — please review the shared ones):**
Help Desk Module 1's Prove It (HD-2125) is now scored automatically when the
student submits. The score is a recommendation that only staff can read. The
instructor confirms or changes it, and decides through `record_lab_grade` as
before. No answer key is in the repository: keys are loaded by hand into the
database. A critical error is now an **automatic zero** (it was a cap at the
pass mark minus 1), and the student sees "Critical Error - Not Passed" instead
of a score.
- **For your code or agent:**
  - **Two new migrations.** Megan runs them on staging, and on production
    before merging. The second, `20261111120000_prove_it_critical_coaching_only.sql`,
    only replaces `prove_score()` (see Recommendation below); it's separate
    because the first was already applied on staging.
    - `assessment_answer_keys`: keys by lab + rubric version + revision, one
      active per lab. RLS on with **no policies**: no API role (student,
      instructor or admin) can read or write it; only the scoring functions and
      the SQL editor can.
    - `lab_attempt_recommendations` (one per attempt) and
      `lab_attempt_grade_reviews` (one per decision made from a
      recommendation): **staff read only** (`is_admin()` or
      `can_manage_course_messages(track)`), no student policy, no write grants.
      Students can't read the system's points or reasons, before or after a
      decision.
    - `AFTER INSERT` trigger `lab_attempts_score_recommendation`: scores a
      finished `hdesk-prove` package on a `requires_official_score` lab with
      the active key. It runs after the existing BEFORE guards (the write guard
      and the one-pending rule), so a refused insert is never scored. Any
      scoring failure is stored as status `error`; it never stops the
      submission. Every other lab returns at once.
    - The engine (`prove_score`, `prove_check`, `prove_note_missing`, …) is
      generic: the key holds the rules (steps, KB searches, articles, actions,
      commands, diagnosis or decision values, text and note-part checks,
      partial points, critical rules), so the capstone and SOC could use it
      later with their own keys. Its helpers aren't granted to any API role.
    - `rescore_lab_attempt(uuid)`: staff only. It scores an attempt with no
      recommendation or a failed one; it's refused once the attempt has a
      decision, and it can't override a rubric-version mismatch.
    - **`record_lab_grade`** is dropped and recreated with three optional
      arguments: `p_recommendation_id`, `p_writing_parts`,
      `p_writing_acknowledged`. Without them it behaves exactly as before:
      named calls from older pages still work. The pass mark and "below the
      pass mark is returned" are unchanged.
      - **Changed rule: a critical error is an automatic zero.** With Critical
        error ticked, `official_score`, `uncapped_total` and every
        competency's `earned` are saved as 0, whatever was sent; the zeroed
        competencies need no justification of their own. A reason is still
        required, Approve is still refused, and the attempt is returned.
        Old graded rows (capped at 69) are not changed.
      An attempt with a scored recommendation can't get its first decision
      without it (`hint = 'recommendation_required'`); corrections of a
      decided attempt are exempt. With a recommendation:
      - a changed pre-filled score needs the instructor's own reason;
      - the writing (judgment parts) must be acknowledged and entered by hand,
        adding up to its competency;
      - a staff-only review row records what was recommended and what changed.
      - with a critical error ticked, nothing counts as changed and the
        writing parts aren't needed (they're zeroed), but the writing must
        still be acknowledged.
    - **Recommendation:** when a critical rule fires, the recommended total,
      score, `automatic_earned`, `writing_suggested` and every competency and
      writing part are 0. What the criteria found is kept for staff in the
      competencies JSON (`earned_before_critical`,
      `suggested_before_critical`), with every staff reason. An instructor
      who clears a flagged critical error starts from those points.
      Under a critical error the pre-filled student lines are coaching only:
      no "met" (positive) line, plus the critical rule's own line.
  - **Grading card** (`it-support-shared.js`, Help Desk Prove It only): after
    Lab Attempts draws, it reads the staff tables and redraws each Prove It
    card with:
    - a "System rubric" box: staff reasons, "Suggested: check this" on the
      writing, how and with which key revision it scored;
    - pre-filled automatic competencies, with the key's student lines in the
      justification boxes;
    - empty writing part boxes, behind a required tick-box;
    - a "Score this attempt" button;
    - a critical error: "Critical error: automatic zero" with the reason, the
      points boxes locked while it's ticked, and "Final 0".
  - **What the student sees after a critical error** (only on official-grade
    labs, today Module 1's Prove It): "Critical Error - Not Passed" instead of
    "0%" and the competency points, with the critical error's line and the
    instructor's notes still shown. Places: the marked lab
    (`itsProveMarkedLabHtml`), the Module 1 course page's status line and the
    returned notice (`itsLabStatusHtml`, `itsRedoNoticeHtml`), the program
    page's module card (`truthfulLabLine` in `portal/app.js`), and the records
    (transcript grade and progress state, evidence-record status:
    `officialLabStanding` / `officialAttemptRecord` in `portal/app.js`, still
    no score or date). `latestLabAttemptByKey[lab].criticalError` is loaded at
    sign-in (`fetchUserDetails`) and by `itsProveRefreshAttempt`.
    `admin-submission-sheet.js` is not changed.
  - **Deploy order:** the portal reaches production before the migration is
    applied. Until the new tables exist (`42P01` / `PGRST205`), the card is
    exactly as before: no System rubric box, no rescore button, and
    `record_lab_grade` called with its old arguments. Any other read failure
    says "couldn't be loaded, reload".
  - **Tests:** the database tests (`supabase/tests/prove_it_auto_scoring.sql`,
    68 checks, made-up lab and key) and the updated
    `supabase/tests/hdesk_faculty_gate.sql` (73 checks) run on the local stack with
    `bin/db-security-check.sh`; they aren't in CI. Note:
    `supabase/tests/student_write_lockdown.sql` already fails on master (it
    writes without a registered session); this branch doesn't change it.
- **Status:** `bin/ci-check.sh` passes; the local SQL tests pass (except the
  existing write-lockdown failure above).
  - **Codex, three rounds:**
    - fixed: a scored attempt could be decided through the manual path,
      skipping the writing checks;
    - fixed: the transcript's "assessments passed" check treated "Critical
      Error - Not Passed" as passed (it only rejected "Fail"), which mattered
      if an admin override kept that module complete;
    - not fixing: the work package is student-supplied evidence (the simulator
      runs in the browser, as it already does for the instructor's review); the
      card now says the score comes from what the browser recorded.
  - Hosted staging checked Nov 11 on `4f314bb` (scoring, approve, adjust and
    return, critical zero, student views, SOC unchanged); the coaching-only
    change is rechecked separately.
  - Migrations: `20261110200000_prove_it_auto_scoring.sql`,
    `20261111120000_prove_it_critical_coaching_only.sql`.
  - **Production order:** (1) apply both migrations; (2) merge and wait for
    the production deploy; (3) only then load the HD-2125 key. Once a key is
    loaded, a scored attempt's first decision must come from its
    recommendation (`recommendation_required`), and the old production card
    can't send one, so a key loaded before the deploy would block grading new
    HD-2125 submissions.

**2026-11-10 (Megan; PR #106 "Help Desk Module 1: the Module 1 version of the HD-2125 Prove It"; Help Desk `ui/helpdesk.js`, `ui/helpdesk-data.js`, `portal/it-support-shared.js`, `portal/admin-sheets/hdesk-prove-rubrics.js` and tests, plus `?v=` lines in `ui/index.html` and `portal/index.html` — please review the `it-support-shared.js` and `index.html` lines):**
The HD-2125 Prove It (Module 1) is reworked for Module 1 skills: no commands
are needed, the ticket's category, type and priority are pre-set, and the
student can add the Finance printer from Settings › Printers & scanners ›
Add device. Rubric version `hdesk-its-01-prove-v2` (competencies and points
unchanged).
- **For your code or agent:**
  - **Two new Prove It event types** kept by `itsCleanProveWork`
    (`ITS_PROVE_EVENT_TYPES`): `kb_search` (`value`: the words searched) and
    `action_taken` (`label`, `computer`: an action done on a screen, here
    adding the printer). The instructor's Prove It panel shows them as
    "Knowledge base searches" and "Actions in the simulator".
  - **Pre-set fields:** a rubric in `hdesk-prove-rubrics.js` can carry
    `presetFields`; `itsCleanProveWork` then saves those, whatever category,
    type and priority the submit message carries. Only Module 1's Prove It
    has them (Service Request, Access request, P3).
  - **Rubric version:** the course page refuses a Submit whose version isn't
    `hdesk-its-01-prove-v2`, so a simulator tab opened before the deploy gets
    the existing "reload your course page" notice. A v1 attempt graded after
    the deploy records `hdesk-its-01-prove-v2`. The database doesn't check the
    version; the SQL tests in `supabase/tests/` still use v1 as test data.
  - **Simulator, Prove only:** `hdConsole()` now turns on the knowledge base
    search for a Prove ticket that asks for it (HD-2125), and no other console
    feature. Practice tickets in a Prove shift still get none.
  - **Not touched:** `portal/app.js`, `portal/data.js`, `supabase/`, shared
    CSS, `ui/coach.js`. SOC and AI/ML are unchanged.
- **Status:** `bin/ci-check.sh` passes. Codex: one finding fixed (the course
  page accepted other values for the pre-set fields); one left by design (a
  submit with missing or invalid pre-set fields is refused, not replaced).
  Hosted staging checked Nov 10 at 1,280 and 1,512 px
  (`1.642-staging.4b4e54c`). Migration: none.

**2026-11-10 (Megan; PR #105 "Help Desk Module 1: the practice tickets become Lab 1.2 with a completion record; the old Lab 1.1 is retired"; shared `portal/data.js`, `portal/app.js`, `portal/admin-sheets/hdesk.js`, `portal/index.html`, `ui/index.html`, `bin/ci-check.sh` and `bin/its-curriculum-check.js`, plus Help Desk `portal/it-support-module-01.js`, `portal/it-support-shared.js`, `ui/helpdesk.js` and tests — please review the shared ones):**
Module 1's practice tickets (HD-2151, HD-2152, SEC-2153) are now a Practice It
lab with a new key, `lab-its-01-practice-tickets` (15 min under ITHD-101.1,
`phase: 'practice'`, no score, never gates completion). It takes the 15
minutes of the old Lab 1.1, LMS & Environment Validation
(`lab-its-01-lms-validation`), which is retired. Students see the guided lab
as "Lab 1.1 · Guided Lab" and the practice tickets as "Lab 1.2 · Practice
tickets (not graded)"; the keys don't change.
- **For your code or agent:**
  - **`retired: true` on a lab record** (new field, `portal/data.js`): the
    old Lab 1.1 stays in `LABS` with 0 minutes and no allocation, so its past
    attempts keep their title and module (Lab Attempts, its instructor sheet,
    notices). `programLabs()` leaves retired labs out (program page lab list,
    module card practice keys, the fallbacks), and `openLabRedosByModuleKey`
    skips them (a returned old Lab 1.1 opens no redo the student can't do).
    The card's "started" check still counts their attempts.
    `bin/its-curriculum-check.js` skips retired labs and fails if one still
    carries minutes. No SOC or AI/ML lab is retired, so their lists are
    unchanged (tested).
  - **Rail:** a section can set `navTitle`, which `moduleUnifiedNav` shows
    before its own "Guided Lab" naming. Only Help Desk Module 1 sets it.
  - **New message** from the simulator's practice set to the course page:
    `mnt-practice-complete` `{ id, nonce, student, tickets }`, answered by
    `mnt-practice-received` `{ id, nonce, saved, reason? }`. Ticket ids only,
    no answers. It's sent once every ticket in the set is resolved or
    escalated (students read "Finish all three tickets: resolve or escalate
    each one"). The course page saves one `lab_attempts` row (state
    `complete`, score null, `result: { source, practiceSet, tickets }`). The
    launch link is now `rel="opener"`.
  - **Grading counts:** this PR adds one Practice It completion row per
    student who finishes the practice tickets; the admin course-card badge
    and the grading views count these, since they don't filter Practice It.
  - **Not saved twice:** the key has no `course_module_labs` row, so the
    one-pending rule doesn't apply. The page re-reads the database and holds a
    15-second same-browser lock before inserting; a superseded or returned
    Lab 1.2 record doesn't count as already saved. A save slower than 15
    seconds in two tabs at once, or two devices in the same moment, could
    still leave an extra no-score row; a unique index would close that but
    needs a migration (not done, by decision).
  - **Practice It wording (Help Desk, `itsLabStatus`):** a saved Practice It
    attempt reads 'practice' ("Practice complete (not graded)"), not
    'waiting', and an older approved one doesn't read 'passed'. Returns from
    before Oct 30 still read 'returned'. The hero reads "3 labs · N practice
    complete · N passed". Instructor side unchanged ("PRACTICE IT ·
    Autograded"); the sheet banner still says "Instructor judgment needed", as
    for the guided lab today.
  - **Module 1 card text (`portal/data.js`):** the program page lists Lab 1.1
    before Lab 1.2, and the Module 1 summary and both lessons' objective,
    learn, practice and prove strings now describe the rebuilt module (no lab
    environment or five-step mindset). Lesson titles, minutes and keys are
    unchanged.
  - **Not touched:** `supabase/` (the old Lab 1.1's `course_module_labs` row
    and every attempt stay), `ui/coach.js`, shared CSS, SOC files.
- **Status:** `bin/ci-check.sh` passes. Codex: two findings fixed (two tabs
  could save twice; a superseded or returned Lab 1.2 record counted as
  already saved); one left (the lock can expire during a save slower than
  15 seconds; closing it fully needs a migration). Hosted staging checked
  Nov 10 at 1,280 and 1,512 px (`1.640-staging.43f82cc`); the later commits
  (lab order, card text, the superseded-record check, wording) are covered by
  tests, with the lab order and card text rechecked after redeploy.
  Migration: none.

**2026-11-10 (Megan; PR #104 "Help Desk Module 1: rebuild the page with orientation, readings and diagrams, checks and unguided tickets; Lab 1.1 off the page"; shared `portal/index.html` and `bin/ci-check.sh`, plus Help Desk `portal/it-support-module-01.js`, `portal/it-support-module-01.css` and tests — please review the shared ones):**
The Module 1 page is rebuilt from the Week 1 plan. Orientation comes first
(Lesson 1.1: the program, the LMS, technology setup, the Acceptable Use
Policy, getting help and the chain of command, policies, the course calendar),
then the orientation tasks: acknowledge the policy and take a 6-question
orientation check. Lesson 1.2 is now the three readings, with three inline SVG
diagrams. A Learn It check (8 questions) and an A+ check (4) follow, practice
only. The unguided tickets (PR #103) have their own section. Lab 1.1 (LMS &
Environment Validation) is gone from the page: no evidence upload, no Submit
or Resubmit, no rail row, and it's out of the hero's lab count. Lesson titles
and minutes, the lab keys, Guided Lab 1 and the Prove It are unchanged.
- **Shared:** `portal/index.html` (version bumps for `it-support-module-01.js`
  and `it-support-module-01.css` only), `bin/ci-check.sh` (one line for the
  new test).
- **Not touched:** `portal/app.js`, `portal/data.js`, `portal/admin-sheets/`,
  `supabase/`, `ui/`, shared CSS. SOC and AI/ML are unchanged.
- **For your code or agent:**
  - Lab 1.1 still exists everywhere except this page: its `portal/data.js`
    entry (15 min under ITHD-101.1, so the filed hours don't change), its
    `course_module_labs` row (it never gated completion), Lab Attempts and its
    instructor sheet, so past attempts still open. Students can no longer
    submit or resubmit it. A Lab 1.1 attempt waiting for review or returned
    stays as it is in Lab Attempts; the student sees no notice for it.
  - The policy acknowledgement and the orientation check are orientation
    tasks, not labs: no lab key, no `lab_attempts` row, no score. They're
    saved in Module 1's `module_progress.case_state` under the id Lab 1.1 used
    (`its01-lms-validation-v1`), with new fields `aupReadVersion`,
    `aupVersion`, `aupAcknowledgedAt`, `orientationCheckCompleted` and
    `orientationCheckCompletedAt`. The policy text changed, so an
    acknowledgement saved before this (no `aupVersion`) asks the student to
    acknowledge again.
  - Module 1's rail has new rows. Orientation and the orientation check count
    toward the rail's percent, and Guided Lab 1 shows locked in the rail until
    both are done (as it did behind Lab 1.1 before); the orientation check's
    row shows locked until the policy is acknowledged. Rail locks only
    explain the order: nothing on the page is blocked. The knowledge checks and
    the unguided tickets don't count. Module completion is unchanged (still
    Lab 1.2 and the Prove It).
- **Status:** `bin/ci-check.sh` passes. Codex: one finding left by design:
  the page shows the policy acknowledgement and the orientation check as
  saved before the account write finishes, the same as the old Lab 1.1
  checkbox. Hosted staging checked Nov 10 at 1,280 and 1,512 px, plus
  390 px (`1.640-staging.b2d77dc`, then `1.641-staging.8a7d11b`).
  Migration: none.

**2026-11-10 (Megan; PR #103 "Help Desk Module 1: add practice tickets 1-A to 1-C and KB-0071, feedback only"; shared `ui/index.html`, `portal/index.html` and `bin/ci-check.sh`, plus Help Desk `ui/helpdesk.js`, `ui/helpdesk-data.js`, `ui/helpdesk-coaches.js`, `portal/it-support-module-01.js` and tests — please review the shared ones):**
Module 1 gains three unguided practice tickets, not graded: HD-2151 (Leah
Brooks, forgotten password: verify, then self-service reset), HD-2152 (Ravi
Shah, cracked laptop screen: KB-0071, loaner, escalate to Desktop Support)
and SEC-2153 (a caller who can't be verified wants an executive's password:
offer a callback, decline, route to Security Operations). New people: Leah
Brooks (Marketing, a new department), Ravi Shah, and Martin Alvarez (CFO,
`ralvarez`, with a directory mobile); new laptop NS-LT-0215; new KB-0071. The
Module 1 page links them under Lab 1.2 as "Practice tickets (not graded)".
Module 1's minutes, lab keys, Guided Lab 1 (HD-2150) and the Prove It
(HD-2125) are unchanged; no new lab in `portal/data.js`.
- **Shared:** `ui/index.html` and `portal/index.html` (version bumps for the
  changed Help Desk files only), `bin/ci-check.sh` (one line for the new
  test).
- **Not touched:** `ui/coach.js`, `portal/app.js`, `portal/data.js`,
  `supabase/`, shared CSS. SOC and AI/ML are unchanged.
- **For your code or agent:**
  - New simulator launch mode `?practice=<key>&student=<id>`
    (`HD_PRACTICE_SETS` in `ui/helpdesk-data.js`): only the set's tickets, no
    coach, and its own saved state
    (`defender-lab.helpdesk.practice.v1.<key>.<student>`), so it never
    replaces the coached lab's shift. It sends nothing to the portal: no
    attempt, no message.
  - `ui/coach.js`'s `stripLaunchParams()` removes `student=` from the address
    after load (it skips only `prove=`). So a reload of a practice tab finds
    the student id in that tab's sessionStorage instead. If you ever make the
    coach skip `practice=` too, that fallback simply stops being needed.
  - Opening the practice set or pressing Reset shift in it never touches the
    coached lab's saved shift or its `mnt.coach.resume` record (the HD-2101
    clean-up from PR #102 now skips practice and Prove shifts).
  - New optional console keys: `actions` (right / wrong / critical, with an
    optional "verify first"), `owner` (who owns the ticket; it closes only once
    the ticket's Action and Documentation work is done), `feedback` (Practice
    "Check my work" by rubric area, never points), verification
    `concludes:'unverified'`, and chat `afterAction` / `replyBefore`.
  - The Prove It shift shares the directory, devices and KB with Practice, so
    HD-2125's lists now also show the three new people, NS-LT-0215 and KB-0071
    (context only; its ticket, scoring and rubric are unchanged).
- **Status:** `bin/ci-check.sh` passes; Codex review approved (three earlier
  findings fixed; two left by design: closing doesn't wait for Investigation
  and Diagnosis, which "Check my work" coaches and opens when a ticket closes,
  and the three tickets also appear in the general free-play queue). Hosted
  staging checked Nov 10 at 1,280 and 1,512 px (`1.639-staging.d443ab6`, then
  `6e920eb` for the feedback label). Migration: none.

**2026-11-09 (Megan; PR #102 "Help Desk Module 1: Guided Lab 1 becomes HD-2150, a verified unlock; KB-0024 rewritten"; shared `ui/index.html`, `portal/index.html`, `portal/data.js` and `bin/ci-check.sh`, plus Help Desk `ui/helpdesk.js`, `ui/helpdesk-data.js`, `ui/helpdesk-coaches.js`, `portal/it-support-shared.js`, `portal/it-support-module-01.js`, `portal/admin-sheets/hdesk.js` and tests — please review the shared ones):**
Help Desk Lab 1.2 (Practice It, coach `hd-m01`, lab key
`lab-its-01-ticket-triage`) is now INC0010150 (ticket HD-2150): Sam Rivera
is locked out after wrong password tries. The student takes the ticket, asks
what changed, finds KB-0024 in the ticket's KB search, verifies Sam (callback
on the directory number and the employee ID), unlocks the account on the
account card, confirms Sam can sign in, adds a customer comment that says
what to do if it happens again, writes a Reported / Tried / Result note,
chooses a resolution code and resolves. No commands. It uses the console
features from PR #101. HD-2101 (Jordan Bell's repeating lockout) leaves
Module 1; its scenario code stays, unused, for Module 8. KB-0024 is rewritten
(employee ID instead of manager, self-service reset, repeat lockout to Tier 2,
the unverified-caller route to the SOC; the 4740 / scheduled-task steps are
kept, marked "Tier 2 only"). Sam Rivera (Customer Service) is a new user.
Module 1's minutes, lab keys and the Prove It (HD-2125) are unchanged.
- **Shared:** `ui/index.html` and `portal/index.html` (version bumps for the
  changed Help Desk files only), `portal/data.js` (Lab 1.2's description
  and objective strings only), `bin/ci-check.sh` (one line for the new test,
  and the HD-2101 test's label now says it's a regression test kept for
  Module 8).
- **Not touched:** `ui/coach.js`, `portal/app.js`, `supabase/`, shared CSS.
  SOC and AI/ML are unchanged.
- **For your code or agent:**
  - Lab 1.2's saved work changes shape. The ticket is `HD-2150`, and its entry
    in `result.work.tickets` carries two new blocks: `console` (verification
    choice, tries and critical errors, unlock, chat questions, KB searches,
    outcomes, password flags) and `customerComments` (the student's text).
    `itsCleanCoachWork()` keeps them, known fields only and bounded. There is
    no `investigation` block for HD-2150.
  - The portal saves Lab 1.2 only when HD-2150 is Resolved with every outcome
    met (`its01PracticeComplete`). A critical verification choice (accepting a
    name and department, or asking for the password) is shown to the
    instructor as a red check row but never blocks the save or module
    progress. A finished HD-2101 from an old tab is now refused as
    `incomplete`.
  - The Lab 1.2 sheet reads HD-2150's console work. An attempt saved before
    this change (HD-2101, no HD-2150) keeps its old sheet.
  - A browser halfway through the old HD-2101 walkthrough has its `hd-m01`
    resume record cleared on load (`mnt.coach.resume`, `mnt.coach.state`), so
    the next launch starts HD-2150 fresh. `coach.js` itself is unchanged.
  - New optional console keys: `caller.questions[].confirms`,
    `comments.repeatLine`, `resolveByOutcomes` (no diagnosis; resolving needs
    every outcome; the student's note becomes the resolution).
- **Status:** `bin/ci-check.sh` passes; Codex review approved (two earlier
  findings fixed). Hosted staging checked Nov 9 at 1,280 and 1,512 px
  (`1.637-staging.c0d2163`, then `1.638-staging.9c75555` for the dimmed Unlock
  button and KB-0024's numbered list). Migration: none.

**2026-11-09 (Megan; PR #101 "Help Desk simulator: add console features, off by default"; shared `ui/index.html`, `portal/index.html` and `bin/ci-check.sh`, plus Help Desk `ui/helpdesk.js`, `ui/helpdesk-data.js`, `portal/it-support-shared.js`, `portal/admin-sheets/hdesk.js` and tests — please review the shared ones):**
The Help Desk simulator gains reusable console features that a ticket turns
on with an optional `console: { ... }` block in `ui/helpdesk-data.js`: a
Knowledge Base search box, caller chat, a verification card that gates Unlock
account (and the Active Directory Unlock for that user), customer-visible
comments kept apart from Work notes, a resolution code (required when the
ticket says so), a read-only pre-set priority, and note checks (parts, an
optional Next action, a per-ticket jargon list). No ticket turns them on yet,
so every existing ticket looks and behaves as before. Two things do change for
students on every Help Desk ticket:
- **Passwords in ticket text are refused.** A work note, customer comment or
  Prove It resolution note / reply that contains a password value (a label
  such as password, pwd, pw or passcode followed by ":", "=", "is" or a dash,
  then a value) isn't saved. Practice coaches with the shell refusal's message.
  Prove It says only that it wasn't saved, holds Submit until the student
  removes it, and sends `passwordWritten: true` (separate from the shell's
  `passwordTyped`). It's a flag, not a scoring rule. Old drafts are masked on
  load.
- **The User Directory shows Employee ID and Phone** in Practice and Prove It
  (Phone used to be Practice-only). This also shows on Active Directory › Users.
- **Shared:** `ui/index.html` (version bumps for `helpdesk-data.js` and
  `helpdesk.js` only), `portal/index.html` (version bump for
  `it-support-shared.js` only), `bin/ci-check.sh` (one line for the new test).
- **Not touched:** `ui/coach.js`, `ui/styles.css`, `portal/app.js`,
  `portal/data.js`, `supabase/`. SOC and AI/ML are unchanged.
- **For your code or agent:** `itsCleanCoachWork()` and the Prove It cleaner
  keep a new boolean `passwordWritten`. The Prove It review panel shows "The
  student wrote a password in a ticket field. It was refused and not saved."
  The HD-2101 sheet shows it as an answer row ("Password in a ticket field"),
  not a check, so it never changes a verdict. `hdNoteMissingParts(text)` with
  no list is unchanged (Reported / Tried / Result).

**2026-11-03 (Megan; PR #100 "Help Desk Module 1 Practice It: work HD-2101 on the simulated machines"; shared `ui/index.html`, `portal/index.html`, `portal/data.js` and `bin/ci-check.sh`, plus Help Desk `ui/helpdesk.js`, `ui/helpdesk-data.js`, `ui/helpdesk-coaches.js`, `portal/it-support-shared.js`, `portal/it-support-module-01.js`, `portal/admin-sheets/hdesk.js` and tests — please review the shared ones):**
Help Desk Lab 1.2 (Practice It, coach `hd-m01`) is now worked on the simulated
machines. HD-2101 no longer shows the logs, caller computer or diagnosis; the
student finds the lockout source (event 4740), the scheduled task on the caller
computer with the old stored password, fixes it the approved way (the user types
the password at a secure prompt) and proves the account stays unlocked. Unlocking
before the fix re-locks the account on the task's next run. The coach has 11
steps, checks outcomes rather than one fixed path, and shows Finish only after
the ticket is Resolved or Escalated. The Module 1 Prove It (HD-2125) changes in
one way only: a password typed into its shell is refused (see below). Its
scoring, rubric and steps checklist are unchanged. SOC and AI/ML are unchanged.
- **Shared:** `ui/index.html` and `portal/index.html` (script version bumps for
  the changed files only), `portal/data.js` (Lab 1.2's description string only),
  `bin/ci-check.sh` (one line for the new test).
- **Not touched:** `ui/coach.js`, `portal/app.js`, `supabase/`. The coach
  step-skip fix it relies on came in with PR #99.
- **Tests:** new `tests/hdesk-m01-practice.test.js` (12 tests); new password
  tests in `hdesk-prove-mode` and `hdesk-prove-submit`. Updated for the
  new `hd-m01`: `coach-reload-resume` (Finish is now step 11),
  `hdesk-module-page-states` and `hdesk-returned-lab-resubmit` (they send a
  finished HD-2101 package).
- **For your code or agent:**
  - `itsCleanCoachWork()` keeps a new `investigation` block (HD-2101 only, known
    fields, bounded). Over the 48 KB limit its events are trimmed first.
  - Lab 1.2 saves only when HD-2101 is Resolved or Escalated with every outcome
    met. Otherwise the portal replies `saved: false` with reason `incomplete`
    and shows a notice on the course page. `coach.js` has no message for that
    reason, so the simulator shows its generic "didn't confirm" message.
  - `coach.js` shows Finish on a coach's last step without running that step's
    check, so a student who reopens the ticket after reaching Finish still sees
    the button (the portal still refuses the save). Running the last step's
    check before showing Finish would close this for every coach. Suggested
    follow-up after Nov 6, not built here.
  - Lab 1.2's completion is reported by the browser, like every coach lab, so a
    hand-made completion message would be saved and reach instructor review.
    Relevant to the server-side scoring work.
  - Typed commands are recorded as `command_run` events (`at`, `command`,
    `computer`, plus `result`), the same shape as the Prove It's, so the Prove
    It can reuse them.
  - A password typed into the shell, in Practice or Prove and in any form
    (`-Password`, `-Pass`, `-Password:value`, `/RP`), is refused before the
    command runs. Everything from the password argument on is masked in the
    echo and the record, and it is never saved. A draft saved in the browser
    before this change is masked when it loads, and the Prove It package masks
    its commands again when it is built. The Prove It package and its
    saved attempt carry a new `passwordTyped` boolean (kept by
    `itsCleanProveWork()` only when it is `true`), and the instructor's review
    panel shows one line when it is set. It doesn't change the score.
- **Status:** `bin/ci-check.sh` passes on the branch. Codex review: six passes.
  The first also raised the browser-reported completion above (not fixed).
  Every password-handling gap found was fixed with a test, until the last
  pass (`b783adf`): one medium finding not fixed. It says the load-time write-back
  of a masked draft could overwrite a newer draft saved in a second tab. The
  read, mask and write happen in one synchronous run, so no other tab's save
  can land in between, and every simulator save already writes the whole
  draft (last tab wins). Hosted staging tested Nov 4
  (`v1.643-staging.84db484`): Lab 1.2 end to end, the Practice and Prove It
  password refusals, and the instructor sheet and panel. Read-only password
  scans of staging and production found nothing to clean up.
- **Merge:** Hosted staging check done Nov 4.
- **Migration:** none.

**2026-11-03 (Megan; PR #99 "Coach: a redraw while a step completes never skips the next step"; shared `ui/coach.js`, `ui/index.html`, `bin/ci-check.sh` and new `tests/coach-step-advance-race.test.js` — please review the shared ones):**
`watchForStepCompletion()` in `ui/coach.js` advanced a coach once for every
watcher that saw a step's check pass. A redraw during the 650 ms wait started a
second watcher for the same step, so the coach skipped a step, one more for each
extra redraw. Now each delayed advance remembers the step that completed and
the coach session (`state`) it belongs to. It advances only if both still match,
so a duplicate watcher, or a session that was stopped or restarted during the
wait, does nothing. A step that completes normally advances exactly as before.
This affects every coach, SOC and Help Desk.
- **Shared:** `ui/coach.js` (the guard), `ui/index.html` (`coach.js` version
  bump), `bin/ci-check.sh` (one line for the new test).
- **Test:** `tests/coach-step-advance-race.test.js` (3 tests):
  - a redraw during the wait doesn't skip a step;
  - a single watcher still advances;
  - a restart during the wait doesn't move the new session.
- **Checked on local staging:** the SOC Module 1 (`m01`) and Help Desk `hd-m02`
  coaches, end to end, each step advancing exactly once with forced redraws.
  Codex review: PASS.
- **Status:** hosted staging not yet tested; Megan deploys the branch and the
  staging check follows.
- **Merge:** Megan will merge after the hosted staging check.
- **For your code or agent:** if you add a path that replaces `state` (start,
  stop, resume), keep it a new object. The guard relies on that to tell sessions
  apart.
- **Migration:** none.

**2026-10-30 (Megan; PR #93 (draft) "Official faculty grades, Help Desk Module 1 Prove It first (L-003)"; shared new `supabase/` migration and tests, `portal/app.js`, `portal/index.html`, `bin/ci-check.sh` and `tests/portal-vm.js`, plus Help Desk `portal/it-support-shared.js`, `portal/it-support-module-01.js`, `portal/admin-sheets/hdesk-prove-rubrics.js` and tests — please review the shared ones):**
**Hold (updated 2026-10-30): PR #90, PR #91, PR #92 and the faculty-gate PR roll out together, and none reaches production alone. Staging goes together once Megan has the production impact numbers. Before the production push Megan sends Randy a heads-up on four points: L-003 stays open for other labs, the records change, Module 2 waits on review, and the hours and transcript gap (L-005). The push doesn't wait for his answer; any change he asks for is handled afterwards. Production order: run the read-only impact query, apply the migrations by hand, then merge straight away.**
**Production impact, read-only query, run 2026-10-30 before any of PR #90–#93 (Megan). Rerun 2026-10-31, unchanged: AIENG 0 and 0, HDESK 1 flip and 11 later modules locked, SOCAN 0 and 0, every other column identical. Staging is verified (transcript 83.0, Pass, on 10/31). Production dry run 2026-10-31 passed, nothing saved: verified modules AIENG 0 to 0, HDESK 13 to 12, SOCAN 33 to 33; official-grade labs `lab-its-01-prove-it`; Module 1 rows demoted 2. One is the flip above, a synthetic test account. The other's progress said complete but it was never verified (one of the 11 Help Desk rows in the last column), so it changes no verified count.**
**Production migrations applied by hand before merging; Megan confirmed `schema_migrations` lists 20261031120000, 20261030221555 and 20261030175603 above 20261029234710.** (Recorded 2026-11-14.)

| Track | Students | Complete modules | Flip from PR #90 (Module 1) | Other complete modules then behind the lock | If every lab needed `score` ≥ 70 | If every lab needed an official score | Admin override | Marked complete but not verified |
|---|---|---|---|---|---|---|---|---|
| AIENG | 3 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| HDESK | 3 | 13 | 1 | 11 | 12 (2 students) | 13 (2 students) | 0 | 11 |
| SOCAN | 8 | 33 | 0 | 0 | 0 | 32 (5 students) | 1 | 9 |

Instructor notes on unreviewed attempts: 0 across all tracks, so hiding them from students changes nothing today.

As built, SOC and AI/ML don't change. The one Help Desk student whose Module 1 flips is a synthetic test account (Megan, 2026-10-30), not a real student. Its 11 other complete modules will sit behind the lock, and it keeps its hours.

For later, not in this rollout: the "`score` ≥ 70" column is 0 for SOC, so an "empty score never passes" rule could extend to SOC without flipping anyone today. The last column (11 Help Desk, 9 SOC) is an existing mismatch and belongs with the hours, completion and transcript gap (L-005).
Built on PR #92. A lab with `course_module_labs.requires_official_score = true` now
passes only when its newest attempt holds an approved official faculty grade of
at least the pass mark. Today that is one lab, `lab-its-01-prove-it`; each new
Prove It turns on its own flag. A failing attempt is returned, never approved, so
there's no "final fail" state. Unflagged labs of every track compute what they
did, including approved attempts with an empty score; a database test compares
them against the previous view's formula. Local Docker and Node only so far.
- **Migration** `20261030221555_faculty_official_lab_grades.sql`: writes no
  student data and refuses to run if the flagged lab already has a reviewed
  attempt. The rollback note is in its header.
  - `public.lab_pass_mark()` is the database's one pass mark. The instructor
    sheet reads it through `lab_attempts.pass_threshold`, and the critical-error
    cap is the mark minus 1. SOC's own hard-coded 70s in module files are unchanged.
  - `public.lab_attempt_grades`: one row per decision, never edited, the newest
    row is the grade. A table, not columns on `lab_attempts`, because row-level
    security can't hide a column and students and instructors share one database
    role. Nobody writes it directly; students read rows of their own reviewed
    attempts, course staff their course's.
  - `public.record_lab_grade()`: the only way to decide a flagged lab. It saves
    the grade, notes and decision in one transaction and checks course access,
    newest attempt, points, justifications, critical-error reason and the note a
    return needs. The browser sends each competency's points; the server checks
    they are whole and in range, adds up the total, and works out the cap and
    whether Approve is allowed. Competency names and maximums stay in the rubric
    file; the server requires the maximums to total 100, but doesn't check them
    against the rubric. That waits for the server-side scoring work.
  - `guard_lab_attempt_write()`: refuses direct review writes on flagged labs
    (`current_user` is `authenticated` only on a direct API write) and blanks a
    student-sent score on them, which closes the forged-score pill in PR #92's
    entry. Staff still write unflagged labs directly.
  - `lab_attempt_feedback_student_read`, **all tracks:** a student reads notes
    only once the attempt is reviewed. Every portal reader of student notes already
    asks only for reviewed attempts, so no student sees a change.
  - `student_verified_module_progress`: flagged labs only change. An earlier pass
    no longer counts once a newer attempt exists.
  - `record_completion_reporting_snapshot()`: flagged labs report the official
    score and decision. The rest of the function is unchanged.
- **Records (one of the four points in Randy's heads-up):** `applyOfficialLabGrades()` in
  `portal/app.js` gives the transcript and evidence bundle, and the student detail
  view, the official score for flagged labs, so Module 1's grade appears. Other
  labs keep `lab_attempts.score`.
- **Instructor view:** a flagged lab's review card is the new sheet: writing,
  choices and actions, rubric with a score and justification per competency,
  Efficiency feedback, critical error and reason, automatic total, notes, Approve
  and Return. Approve is unavailable below the pass mark or with a critical error.
  A decided, approved attempt has a "Return for another attempt" action, which
  needs a correction reason and a note; the full correction screen is later work.
  "Approve without resubmission" is hidden for flagged labs. SOC and other Help
  Desk cards are unchanged, and `labTakesOfficialGrade()` keeps other labs from
  making any extra read.
- **Student view:** no score while waiting. A return shows the instructor's score
  if one was entered, plus notes, with no pass/fail. A pass shows the score,
  competency points and feedback, read from the server after signing back in.
  After a correction the student sees only the newest decision's notes
  (`latestDecisionNotes()`). The earlier notes stay in the record.
- **Instructor's attempt panel:** shows every decision on every attempt, newest
  first (date, decision, official score, competency points, critical error and
  reason, correction reason), with all the notes saved with it, including overall
  and correction notes (`applyOfficialGradeHistory()`, `itsProveDecisionsHtml()`).
  Older decisions start collapsed, labelled like "Approved 70%, Oct 30, replaced
  by a correction". Only official-grade labs make these reads. No migration.
- **Lab Attempts instructions:** a tab listing an official-grade lab says the
  instructor's grade on the grading sheet is the official score and when Approve
  is available, and keeps the old sentence for "every other lab". A tab with no
  official-grade lab, including SOC, keeps its wording exactly (tested).
- **Resubmit prefill:** a returned Prove It reopens with the student's own last
  submitted choices and writing, so "make your changes" holds after sign-out
  (which clears browser drafts) or on another device. The portal reads the
  signed-in student's newest attempt and sends the simulator a field-by-field
  copy (`itsProvePrefillWork()`), never scores or notes. A browser draft edited
  after that attempt stays (`prove.editedAt`). No migration.
- **Walked back, 2026-10-31 (Megan):** a wider status model for official-grade labs (status map, name with the ticket ID, per-attempt details, letter grades) was built and reverted before reaching staging's database, because it went beyond this rollout. See Code Issues Log ISSUE-100 to ISSUE-106.
- **Records use the newest standing decision, official-grade labs only:** the transcript, completion snapshot, evidence bundle and student detail read the newest attempt's newest decision. An approval at or above the pass mark shows that official score, "Pass" and the approval date. Waiting, returned or grade changed shows Score "—", "In progress" and no completion date. They never reach back to an older attempt's score, or a practice lab in the same module, and never show "Fail" or a withdrawn grade. Other labs are unchanged (tested). No letter grades (ISSUE-102).
  - A module with no attempt keeps its existing line. In the student detail table and evidence bundle, an earlier attempt's row also reads "In progress" with no score, because only the newest decision stands.
  - Credited hours and the raw `module_progress` row are unchanged, so a returned module can show no completion date while its hours stay credited.
  - **Migration** `20261031120000_official_lab_snapshot_newest_decision.sql`: writes no student data. Adds `lab_standing_decision()`, which no API role can call. Rollback in its header.
  - Production applies three migrations in order: `20261030175603`, `20261030221555`, `20261031120000`.
- **Hosted staging, 2026-10-30 (Megan):** the checklist ran on `cdf36d8`; steps 5,
  6 and 10 rerun after the two changes above.
  - SOC review card left as it is: staging has no SOC attempts to review, so the
    hosted card wasn't seen. A database test covers unflagged labs' completion.
  - After a correction `module_progress` still says complete at 100% while the
    verified view says not complete. Left to the hours, completion and transcript
    gap (L-005).
  - Follow-up, not now: earlier attempts' feedback is saved and readable, but the
    student's marked-lab link opens only the newest attempt.
  - Known, not fixed (adversarial review, both rated medium, 2026-10-30): the
    prefill compares the browser's edit time with the attempt's completed time,
    so a device with a wrong clock could overwrite a newer draft in that browser;
    and if the student's grade read fails but the notes read works, the student
    can see a replaced decision's notes until the next load.
  - PDFs to be checked manually by Megan before production: the agent run didn't download them, because
    each download writes an audit row.
- **Not closed here:**
  - L-003 stays open for every other lab, where Approve still counts as a pass.
  - A student can still write `module_progress` complete directly, which reaches
    hours, the transcript and the dashboard (L-005). Megan's decision: not in this
    rollout; fix before the Dec 4 freeze.
  - Returning a passed attempt leaves its `module_progress` row and hours as they
    are, as today; only the verified view changes.
  - Students can still read `lab_attempts.score` and `result` on browser-scored
    labs before review. That needs server-side scoring.
  - Module 2 stays locked while Module 1 waits or is returned, which conflicts
    with the "students keep moving unless they fail" rule. Randy hears this.
  - Attempt limits and the required next step aren't enforced here.
- **Tests:** `supabase/tests/hdesk_faculty_gate.sql` (new, 63 checks),
  `hdesk_prove_submit.sql` and `course_module_labs_gates_completion.sql` (updated
  to the new rule), `tests/hdesk-faculty-grading.test.js` (new, in CI),
  `tests/portal-vm.js` (the stub now records `rpc` calls). No answer key in any of
  them. `supabase/tests/student_write_lockdown.sql` still fails at its first write,
  as PR #90's entry says.

**2026-10-30 (Megan; PR #92 (draft) "Help Desk Module 1 Prove It Submit: faculty review, no score (L-003)"; shared `portal/app.js`, `portal/index.html`, `bin/ci-check.sh` and a new `supabase/tests/` file, plus Help Desk `ui/helpdesk.js`, `ui/index.html`, `portal/it-support-module-01.js`, `portal/it-support-shared.js`, `portal/data.js`, `portal/admin-sheets/hdesk-prove-rubrics.js` and tests — please review the shared ones):**
**Hold (updated 2026-10-30): PR #90, PR #91, PR #92 and the faculty-gate PR roll out together, and none reaches production alone. Staging goes together once Megan has the production impact numbers. Before the production push Megan sends Randy a heads-up on four points: L-003 stays open for other labs, the records change, Module 2 waits on review, and the hours and transcript gap (L-005). The push doesn't wait for his answer; any change he asks for is handled afterwards. Production order: run the read-only impact query, apply the migrations by hand, then merge straight away.**
Built on PR #91, which is built on PR #90; none of them merges or reaches
production on its own. Module 1's Prove It can now be submitted. The course
page has a launch card ("Complete Practice It (Labs 1.1 and 1.2) first: it
prepares you for this.", no lock) that opens the simulator as a popup. Submit
turns on once category, type, priority, diagnosis, decision, resolution note
and reply are filled in: a completeness check that looks at no value. The
package goes to the portal tab by `postMessage`, and the portal replies
`saved: true` only after the server confirms one `lab_attempts` row for
`lab-its-01-prove-it`. The simulator then locks with "Submitted for faculty
review", with no score and no answers. Every failure keeps the work, leaves
Submit available and says what happened. A returned attempt reopens for one
resubmission; the earlier row and the instructor's notes are kept.
- **No migration.** PR #90's lab row, the insert policy, the one-waiting rule
  and the redo rule already do this. The rollout order in PR #90's entry stands;
  the dry run lists that migration and the faculty-gate PR's.
- **The row:** `state: 'complete'`, `score: null`, rubric version
  `hdesk-its-01-prove-v1`, engine `instructor-review-v1`, the package in
  `result`. It must be `complete`: `student_verified_module_progress` counts
  only `complete`, so `submitted` could never finish Module 1 once approved.
  It doesn't call `markModuleLabComplete`, so the browser never records it as
  done before review.
- **Approve and Return:** on this PR alone, Approve would count as a pass with
  no score. The faculty-gate PR above replaces that: `record_lab_grade()`, the
  grading sheet and the changed test expectation.
- **Known gap for the server-side scoring work:** the portal's checks run in
  the student's own browser, so a student can skip them and insert a row
  directly (RLS allows their own row), including a made-up `score` of 70 or
  more. It still can't count without an instructor's approval. This applies to
  every lab today. A row without a valid package shows "No readable Prove It
  package" in the panel, but a forged score still shows in the card's pill.
- **Messages** (same opener channel as the coach's Finish; new type names so no
  coach handler reads a package): `mnt-prove-status` and `mnt-prove-submit`
  from the simulator, `mnt-prove-received` from the portal. As in PR #69, the
  simulator makes the nonce, the portal requires a well-formed one and echoes
  it, and the simulator accepts only a reply with its own nonce, from its
  opener and the portal's origin. The portal also requires the simulator's
  origin, the signed-in student's anonymous id (this closes the shared-browser
  limit in PR #91's entry) and the `HDESK` track.
- `portal/it-support-shared.js` (Help Desk): `itsProveReceiveMessage`,
  `itsCleanProveWork` (known fields only; writing that doesn't fit is refused,
  never cut; recorded actions can be trimmed), `itsProveRefreshAttempt` (reads
  the newest attempt and a returned attempt's notes from the server first, since
  the sign-in copy can be out of date), `itsProveReviewPanel`.
- `ui/helpdesk.js` (Help Desk): whether an attempt is locked now comes only from
  the portal's server read (`hdProveServer`); PR #91's browser `submittedAt` is
  gone. On each load the simulator asks for the status. If the portal tab is
  closed it can't check, so it stays editable, says so, and Submit fails
  honestly. `hdProvePackage()` adds `stepTexts`, because the portal doesn't load
  the simulator's data. A work note typed but not added goes with the Submit.
- `portal/it-support-module-01.js` (Help Desk): the launch card. Its rail row is
  titled "Assessment Lab", which removes Module 1's generic Assessment Lab box
  and its rail entry through the existing `normalizeModuleStages` rule. Attempts
  already in that box stay in Lab Attempts. The hero counter now reads "3 labs".
- `portal/app.js` (shared): `moduleNavStatuses` honours a new `neverLocked` row
  flag, used only here, so the Prove It isn't locked behind Practice It but still
  counts in the rail's percent. No other module sets it, so SOC is unchanged. The
  waiting and graded review cards call `itsProveReviewPanel`, which renders only
  for labs in `HDESK_PROVE_RUBRICS`.
- `portal/index.html` (shared): loads `admin-sheets/hdesk-prove-rubrics.js`, and
  new cache versions. `bin/ci-check.sh` (shared): runs the new test.
- Instructor view: the attempt shows in Lab Attempts under Module 1 as PROVE IT
  on the existing card, with the student's writing first, then choices, evidence
  opened, commands, the laptop's end state and the rubric. The full grading sheet
  is separate work and replaces this panel. "See your marked lab" stays: it only
  appears when there are notes, and with no sheet it lists those notes.
- Tests: `tests/hdesk-prove-submit.test.js` joins the real simulator and portal
  code over a stand-in database. `supabase/tests/hdesk_prove_submit.sql` ran
  against local Docker with PR #90's migration and passes. Neither is a browser
  test: `bin/dev.sh` can't target local Docker, so the real two-tab flow waits
  for the staging rollout of PR #90, PR #91 and this work together.

**2026-10-30 (Megan; PR #91 (draft) "Help Desk Module 1 Prove It mode in the simulator (L-003)"; shared `ui/coach.js`, `ui/index.html`, `bin/ci-check.sh` and `bin/its-curriculum-check.js`, plus Help Desk `ui/helpdesk.js`, `ui/helpdesk-data.js`, a new `portal/admin-sheets/hdesk-prove-rubrics.js` and a new test — please review the shared ones):**
**Hold (updated 2026-10-30): PR #90, PR #91, PR #92 and the faculty-gate PR roll out together, and none reaches production alone. Staging goes together once Megan has the production impact numbers. Before the production push Megan sends Randy a heads-up on four points: L-003 stays open for other labs, the records change, Module 2 waits on review, and the hours and transcript gap (L-005). The push doesn't wait for his answer; any change he asks for is handled afterwards. Production order: run the read-only impact query, apply the migrations by hand, then merge straight away.**
Built on PR #90's branch. The simulator now
has a Prove It mode: `?prove=its-01&student=<anonymous id>` opens a fresh
shift with only Module 1's Prove It ticket (HD-2125), no coach and no
feedback. The student sets the category, type and priority, works the
evidence (AD, Printer Management, Server Manager, the KB, the laptop's
Windows screen and PowerShell), picks a diagnosis from a shuffled list and
the steps they took from a shuffled mixed pool, chooses Resolve or Escalate,
and writes a resolution note and a reply to the user. Nothing on the page
says which choice is right. **Submit is disabled** ("Not available yet: your
work is saved in this browser.") until the portal can receive the work.
- `ui/coach.js` (shared): `boot()` returns at once when the address has
  `prove`, so no coach starts or is restored from the tab's
  `sessionStorage`, and the launch parameters stay for a reload. Coach labs
  are unchanged.
- `ui/helpdesk.js` (Help Desk): `HD_PROVE` (the launch), its own saved state
  per student (`defender-lab.helpdesk.prove.v1.<module>.<student>`; Practice's
  key is untouched); `hdFreshState(templates)` now takes the ticket list
  (Practice still passes `HD_TICKET_TEMPLATES`); `hdComputers()`,
  `hdKbArticles()`, `hdServers()`, `hdEvents()` add a Prove shift's own
  fixtures and overrides; the Prove ticket view; `hdProvePackage()` (the work
  the portal will receive); event recording (evidence screens opened once
  each, commands run, diagnosis, steps, decision; typing and field changes
  are saved, not recorded). A launch with no student id opens no ticket and
  saves nothing. A Prove shift has no Reset / Generate new shift.
- PowerShell: per-computer machine state (a Prove shift's `machines`) with
  `whoami /groups`, `Get-Printer`, `gpupdate /force`, `Add-Printer`,
  `Get-/Add-/Remove-LocalGroupMember`, and uptime in `Get-ComputerInfo`.
  Commands change the state silently, as real ones do. Computers without
  state answer as before; `Get-Help` lists the new commands.
- `ui/helpdesk-data.js` (Help Desk): `HD_PROVE_SHIFTS['its-01']`: the ticket
  as the student sees it, its option lists in alphabetical order (shuffled
  per attempt), laptop NS-LT-0122, KB-0058, a healthy NS-PRINT01 for this
  shift, and the laptop's machine state. No answer key: this repository is
  public, so the key is kept outside it.
- `portal/admin-sheets/hdesk-prove-rubrics.js` (new, not loaded yet):
  competency names and points (22 / 11 / 11 / 28 / 28), efficiency formative,
  70% pass, a critical error caps the attempt at 69%, faculty final.
- `bin/its-curriculum-check.js` (shared): fails if a Prove ticket, computer
  or KB article appears in Practice (the Practice fixtures, the coach labs or
  the capstone), or if a Prove shift's fixtures carry answer-like field names.
- `bin/ci-check.sh` (shared): runs the new `tests/hdesk-prove-mode.test.js`.
- Layout: the Prove view styles its card headers, choices and the
  unavailable Submit inline, so `ui/styles.css` is unchanged. Practice's card
  headers still have no space before their note (for example "Troubleshooting
  pathRecord what you actually checked."): `.card-header` has no base rule in
  `ui/styles.css`, so its `gap: 8px` never applies.
- Known limit, accepted for now: the `student=` id in the address chooses
  which local attempt a browser shows, the same model as the coach labs'
  resume. The Prove It submit work must bind Submit to the signed-in student:
  the portal refuses a package whose student id isn't the signed-in user, and
  only the server-side attempt counts. Browser drafts stay per-browser until
  the server-side scoring and drafts work.

**2026-10-30 (Megan; PR #90 (draft) "Help Desk Module 1 completes on its Prove It; Labs 1.1 and 1.2 become Practice It (L-003)"; shared `supabase/` migration, `portal/app.js`, `tests/module-card-state.test.js`, a new `supabase/tests/` file and `docs/operations/AI_AGENT_RULES.md`, plus Help Desk `portal/data.js` — please review the shared ones):**
Production impact numbers (2026-10-30): see the PR #93 entry above. One Help Desk student's Module 1 flips because of this PR, with 11 other complete modules then behind the lock. It is a synthetic test account, not a real student.
**Hold (updated 2026-10-30): PR #90, PR #91, PR #92 and the faculty-gate PR roll out together, and none reaches production alone. Staging goes together once Megan has the production impact numbers. Before the production push Megan sends Randy a heads-up on four points: L-003 stays open for other labs, the records change, Module 2 waits on review, and the hours and transcript gap (L-005). The push doesn't wait for his answer; any change he asks for is handled afterwards. Production order: run the read-only impact query, apply the migrations by hand, then merge straight away.**
**The migration must not reach production until a
Module 1 Prove It can submit to `lab-its-01-prove-it`.** Until then no Help
Desk student can complete Module 1, and Modules 2–12 stay locked. It is not
on staging yet either (Megan, 2026-10-30): it waits until the Module 1 Prove
It can submit, so staging is never left with an uncompletable Module 1 and
the hosted check covers the full path. Then, together with that work:
(1) push the branch; (2) a person, never an agent, runs `cat
supabase/.temp/project-ref` (must print `xbblgtrfwgeiyttdlbue`), then
`supabase db push --linked --project-ref xbblgtrfwgeiyttdlbue --dry-run`
(must list only this migration and the faculty-gate PR's), then the same without `--dry-run` (plain
`supabase db push` also acts on the linked project but was not checked on CLI
2.118); (3) a person runs Deploy staging
site in `student-portal-staging` with `ref` = PR #93's branch, which holds all four PRs; (4) check the
hosted footer shows the branch's commit SHA; (5) run the hosted checks and
record the four synthetic students' Module 1 state before and after. Any
merge to master reruns Staging sync and puts master's portal code back on
hosted staging while the database keeps this change (Module 1 then lists
three required labs, one shown by its raw key, and never completes), so
redeploy the branch or merge it promptly after the db push. Hosted checks
include: the Module 1 card shows Practice Submitted after Labs 1.1 and 1.2 are
in, and Waiting/Passed for the Prove It. Production order: apply the
migration to production by hand, the same way as PR #89, immediately before
merging, then merge straight away. Migration first
with master's code shows the raw-key screen; code first without the migration
makes the card require a Prove It the database doesn't. Help Desk
Module 1 now completes only on an instructor-approved `lab-its-01-prove-it`
attempt (an independent ticket, HD-2125). Lab 1.1 (evidence upload) and Lab
1.2 (coach walkthrough) are Practice It: they still save, upload evidence,
take one waiting attempt and appear in Lab Attempts and the grading badges,
but they no longer gate completion. Every other module of every track
computes exactly what it did before.
- Migration `20261030175603_course_module_labs_gates_completion.sql`: adds
  `course_module_labs.gates_completion boolean not null default true`
  (false only for `lab-its-01-lms-validation` and `lab-its-01-ticket-triage`),
  adds the `lab-its-01-prove-it` row, and recreates
  `student_verified_module_progress` with the 20261017130000 formula joined
  only to gating rows. Rows were kept, not deleted (unlike the SOC
  20261005200000 cleanup), because `can_write_lab_evidence()` only accepts
  uploads for a mapped lab and `guard_lab_attempt_single_pending()` only
  guards mapped labs; both still read every row. Any new reader of
  `course_module_labs` must decide whether it filters on `gates_completion`
  (also in the table and column comments).
- The same migration demotes Help Desk `its-01` `module_progress` rows that are
  `complete` but no longer verified (to `in_progress`, percent capped at 99,
  `completed_at` cleared, `updated_at` unchanged). It saves their
  before-image in a new `module_progress_its01_gate_backup` table (RLS on, no
  API access) that the header's rollback restores from. Admin overrides are
  untouched.
- Hour awards are not changed. Students whose Module 1 flips keep their Module
  1 row in `student_course_hour_awards` while Module 1 is no longer verified
  complete: on staging, the four synthetic Help Desk students whose Module 1
  is verified today (each holds a Module 1 award), and the same will happen
  to any production student whose Module 1 flips. This
  belongs with the hours, completion and transcript issue (ISSUE-079 in
  Megan's Code Issues Log).
- `portal/app.js` (shared): `fetchUserDetails()` reads only
  `gates_completion = true` rows for the required-labs list;
  `adminGradingLabMeta()` labels a lab whose record has `phase: 'practice'`
  "PRACTICE IT", so Module 1's Practice It and Prove It attempts are separate
  Lab Attempts items. SOC and other Help Desk labels are unchanged.
- `portal/data.js` (Help Desk): Labs 1.1 and 1.2 get `phase: 'practice'`
  (this switches on the existing "Practice Submitted" card state for Module
  1); new `lab-its-01-prove-it` record. Minutes (decided by Megan): Prove It
  20, Lab 1.1 15 (was 30), Lab 1.2 25 (was 30). Module 1 stays 180,
  ITHD-101.1 stays 60 lab minutes, total stays 3,600.
- Not built here: the Prove It's submit path, its instructor sheet and the
  removal of Module 1's generic Assessment Lab box (`its-01-assessment-module`
  does not satisfy the new gate).
- Tests: `tests/module-card-state.test.js` (shared) mirrors the gating rows and
  covers Module 1's Practice It and Prove It states and labels;
  `supabase/tests/course_module_labs_gates_completion.sql` proves every other
  module of every track matches the previous view. The existing
  `supabase/tests/student_write_lockdown.sql` already fails locally at its
  first student write ("An active academy session is required for writes"):
  it predates the session-bound login migration (20261005230000). Not
  touched here.
- `docs/operations/AI_AGENT_RULES.md` (shared): documents the staging push
  form a person (never an agent) runs on CLI 2.118: `cat
  supabase/.temp/project-ref`, then `supabase db push --linked --project-ref
  xbblgtrfwgeiyttdlbue --dry-run`, then without `--dry-run`. Plain `supabase
  db push` also acts on the linked project but was not checked on 2.118.
  `db query` needs `--linked` together with `--project-ref`.

**2026-10-29 (Megan; PR #89 "Generic Assessment Lab box: save honestly, reach Lab Attempts, one waiting submission"; shared `portal/app.js`, `portal/index.html`, `bin/ci-check.sh` and a new `supabase/` migration — please review those):**
The platform's generic Assessment Lab box (`moduleAssessmentModule()`, the
"Prove It · Assessment Lab" form appended by `module-registry.js`) never
saved anything an instructor could see. Its portfolio artifact used kind
`module_assessment`, which the `portfolio_artifacts.kind` check refused, and
its lab attempt was `in_progress` with no `completed_at`, which the grading
queues skip. Both save helpers return `null`/`false` instead of throwing, so
the student still saw "Submitted for instructor review". Now the box saves the
artifact first and the lab attempt last (state `submitted`), shows
"Submitted" only when both landed, and otherwise shows "could not be sent for
review" with Submit re-enabled. The lock comes from the server: the box reads
the student's newest attempt for `<module key>-assessment-module` (sign-in's
`latestLabAttemptByKey`, re-read before each submit). While it waits or once
it's approved there is no form; a returned attempt shows the instructor's
notes and takes one new submission.
- Applies to every module that uses the generic box: all 12 Help Desk modules,
  plus the placeholder AI/ML and Electrical modules (same box; no live
  students or instructors). SOC Analyst (every module authors its own
  Assessment Lab) and M360 are unaffected.
- `portal/app.js` (shared): new `moduleAssessmentLabKey()`,
  `moduleAssessmentReviewStatus()`, `refreshModuleAssessmentStatus()`,
  `submitModuleAssessment()`; `moduleAssessmentModule()` renders from the
  server status; the box's submit handler. `persistPortfolioArtifact()` and
  `recordLabAttempt()` are unchanged for their other callers. `portal/index.html`:
  `app.js` version line only.
- Migration `20261029234710_portfolio_artifact_module_assessment_kind.sql`:
  drops the `kind` check on `portfolio_artifacts` (whatever its name) and adds
  `portfolio_artifacts_kind_check` with the six existing kinds plus
  `module_assessment`; replaces `guard_lab_attempt_single_pending()` with the
  same body plus one condition, so `%-assessment-module` keys get the
  one-pending rule too (graded labs unchanged).
- Lab Attempts: these attempts now appear (and count in the "needs grading"
  badge) under "Other labs", titled by the raw key; the rationale is in the
  attempt's raw result JSON. Approving one doesn't complete a module (the key
  isn't in `course_module_labs`). Older `in_progress` rows stay invisible.
- Known gaps: if the artifact saves and the attempt fails, a retry after a
  page reload (or a second tab racing the first) can store one extra artifact
  with no attempt; it never reaches the queue. A lost reply after the attempt
  landed no longer duplicates it: the retry's re-read finds it waiting.
- Known gap, not new: `guard_lab_attempt_single_pending()` picks the newest
  attempt by `completed_at`, which `recordLabAttempt()` takes from the
  browser clock. It has trusted that value for all graded labs since the
  Oct 5 migration; this change only adds the box's keys. A student whose
  clock is set earlier than a returned attempt can resubmit behind it and
  leave two waiting attempts. The fix (a server-set `completed_at` in
  `guard_lab_attempt_write()`, or refusing an insert while any unreviewed,
  unsuperseded attempt exists) changes every graded lab, so it needs your
  review as a separate PR.
- `bin/ci-check.sh` (shared): runs the new `tests/module-assessment-submit.test.js`.

**2026-10-29 (Megan; staging deploy token renewed; docs only, shared `docs/operations/STAGING_AUTOMATION.md`):**
`STAGING_DEPLOY_TOKEN` was regenerated on 2026-10-29 with a 90-day expiry
(expires 2027-01-27), per Randy's 2026-10-27 security directive. Megan owns it
and renews it; reminder 2027-01-11. Same scope as before (regenerated, not
re-scoped): student-portal-staging only, Actions read and write. The
`staging-sync` environment secret was updated, and a manual Staging sync from
`master` passed, with Deploy staging site green. STAGING_AUTOMATION.md now
says 90 days at most and has a "Renewing it" section. Nothing for you to do.
If a staging deploy fails with HTTP 401 or 403, the token has expired or been
revoked: tell Megan.

**2026-10-26 (Megan; PR #85 "Coach labs keep their work on reload; Help Desk walkthroughs resume and confirm their save"; shared `ui/coach.js`, `ui/styles.css`, `ui/index.html`, `portal/index.html` and `bin/ci-check.sh`, plus Help Desk files — please review the shared ones):**
Reloading the simulator in a coach lab no longer starts it over. The portal's
launch parameters (`restart=1`, and for Help Desk `student=`) now leave the
address bar on the first load, so a reload resumes the coach's saved step
(this applies to SOC Module 1's `m01` coach too: a reload keeps its sign-in
filter and step). A launch from the portal behaves as before for SOC: `m01`
still resets and starts at step 1, and its Finish message is unchanged
(the portal ignores it, as before). Help Desk coaches (`hd-m01`..`hd-m11`)
opt in to two more things through a new coach flag, `resumeAcrossLaunches`:
- **Relaunch resumes.** They keep one in-progress record in localStorage
  (`mnt.coach.resume`: coach id, step, student). Relaunching the same lab
  resumes it, on the page its step lives on, only when the launch link's
  `student=` (the portal's `LabRuntime.anonymousStudentId`, a hash, never the
  email) matches the record. A record with no student (a tab opened from a
  course page cached from before this change) is claimed by the next launch
  of the same lab that names one. A different student, a launch with no
  `student=`, a different coach started in between, a finished lab, or the
  simulator's "Reset shift" / "Generate new shift" starts fresh (resetting
  that coach's tickets). Reset shift also stops the running coach.
- **Finish waits for the portal.** Finish sends the work with a nonce and
  the launching student's id, and waits up to 8 s for the portal tab's reply
  (`mnt-coach-received`, checked for source, origin and nonce). Only
  `saved: true` clears the record, ends the coach and closes the tab.
  Otherwise the work stays on the last step with a message for the case:
  signed out, failed or timed out (sign in, press Finish again); a different
  student signed in on the course page (`reason: 'other-student'`); no
  student id (`reason: 'no-student'`, also caught in the simulator before
  sending: reload the course page and relaunch); no portal tab (relaunch from
  the course page, which resumes at Finish).
- `ui/coach.js` (shared): `boot()`, `start()`, `saveState()`, `finish()`
  (coaches without the flag take the old path unchanged), new
  `finishWithReceipt()`, `stripLaunchParams()`, `resumeAt()`, and
  `window.forgetModuleCoachProgress()`.
- `ui/helpdesk-coaches.js` (Help Desk): removed the page-load listeners that
  reset tickets on every load with `coach=` in the URL; `boot()` now calls
  each coach's `resetState` on a fresh start, and the reset functions redraw
  the page afterwards (it was drawn from the previous tickets before the coach
  booted). Sets the flag on every `hd-m*` coach.
- `ui/helpdesk.js` (Help Desk): `hdResetShift()` calls
  `forgetModuleCoachProgress()`.
- `ui/styles.css` (shared): one new rule, `.coach-bar-alert`, for that
  message. `ui/index.html` / `portal/index.html` (shared): version bumps for
  the changed files only.
- `portal/it-support-shared.js`, `-module-01.js`, `-module-02.js` (Help Desk):
  walkthrough links come from `itsCoachLaunchHref()`;
  `itsSubmitWalkthroughLabs()` now resolves true when every lab that could
  take an attempt saved one (a lab already waiting or approved counts as
  received); the three completion handlers reply through
  `itsConfirmCoachReceipt()`, including `saved: false` when signed out. They
  save nothing unless the message's `student` equals
  `LabRuntime.anonymousStudentId()` of the signed-in user
  (`itsCoachStudentMismatch()`), so student B signed in on the course page
  can't receive student A's simulator work. The handlers now submit first: `consoleCompleted` and `markModuleLabComplete()`
  happen only when the portal has the attempt (saved now, or already waiting
  or approved), so a failed save no longer marks the lab complete locally.
- `bin/ci-check.sh` (shared): runs the new `tests/coach-reload-resume.test.js`
  (Help Desk `hd-m03` and SOC `m01` in a vm against the real simulator
  scripts); `tests/hdesk-module-page-states.test.js` has twelve new receipt,
  completion-order, student-check and launch-link cases, and its and
  `tests/hdesk-returned-lab-resubmit.test.js`'s completion messages now carry
  the student id. PR #79 also adds lines to `bin/ci-check.sh`, so
  whichever merges second may need a one-line conflict resolved.
- No migration, grading or scoring change.

**2026-10-26 (Megan; PR #87 "Help Desk: Module 1 and 2 lab work survives clearing site data, another browser and a reload"; Help Desk files plus the `portal/index.html` version lines for the three Help Desk scripts only):**
Labs 1.1, 2.1 and 2.2 now save their unsubmitted state (the Acceptable Use
Policy scrolled/acknowledged flags, each added evidence file's name, size and
time, the Resubmit baseline) to the student's account with
`LabRuntime.loadCaseState` / `saveCaseState`, the same `module_progress.case_state`
path SOC labs use, under module keys `its-01` and `its-02` (lab ids unchanged:
`its01-lms-validation-v1`, `its02-lab-state-v1`). Work kept only in an older
browser is copied up the first time the page opens there (`loadCaseState`'s
existing one-time copy). Picked evidence files now also keep a copy in the
browser's IndexedDB (database `mnt-hdesk-evidence-drafts`, one record per
student, lab and field), so a reload or a crashed tab gets them back. A copy
is put back only for the same student, only while the lab can take an
attempt, and only when its time matches the saved state (a file replaced in
another browser isn't restored). Copies are deleted after a successful
submit, on a refused pick, and on sign-out. Without a copy (another browser,
cleared site data) the tile says "Choose this file again — "<name>" isn't in
this browser any more…". Nothing is uploaded before Submit. No change to
lab status, attempts, grading or completion: those still come only from
`lab_attempts`.
- `portal/it-support-shared.js`, `-module-01.js`, `-module-02.js` (Help Desk) and
  `tests/hdesk-evidence-upload.test.js` (14 new cases, already in CI).
  `portal/index.html` (shared): version lines for those three scripts only.
- Sign-out: Help Desk subscribes to `mntSupabase.auth.onAuthStateChange` and
  clears the copies on `SIGNED_OUT` (Sign Out button, idle timeout,
  `discardLocalSession()`, expired login, other tabs) and on `INITIAL_SESSION`
  with no session. `signOut()` in `portal/app.js` is unchanged. A restore also
  deletes any copy belonging to another student, in case a tab closed without
  signing out.
- No new `module_progress` rows in practice: opening a Help Desk module page
  already writes the `in_progress` row (`markModuleContentOpened`), so module
  cards and pages look the same before anything is submitted.
- `consoleCompleted`: the coach Finish handlers in `-module-01.js` / `-module-02.js`
  still write it with `LabRuntime.load` / `save` (this browser only), while the
  page now saves the same record to the account, so the account copy wins on
  the next load. Nothing Help Desk shows reads it; a new test fails CI if
  any Help Desk code (or `app.js` outside SOC Module 1) starts reading it.
- **Known follow-up:** after PR #85 merges, switch those Finish handler saves
  to `saveCaseState` so one record has one writer (left alone here because
  PR #85 rewrites the same handler lines).
- Merge note for PR #85: both PRs change the same three `portal/index.html`
  version lines (keep a new value). Code changes don't overlap: this PR
  touches only the evidence-tile section and one line in
  `itsSubmitLabAttempt`'s success branch of `it-support-shared.js`, and the
  load/save/add-evidence functions of the two module files.
- No migration, grading, scoring or completion change.

**2026-10-26 (Megan; PR #86 "Help Desk: instructor sheets grade only the tickets the coach walks the student through"; Help Desk files plus the `portal/index.html` version line for `admin-sheets/hdesk.js` only):**
The Help Desk instructor sheets (`portal/admin-sheets/hdesk.js`) now grade only
the tickets each coach walks the student through (`hdTicketFlowSteps` in
`ui/helpdesk-coaches.js`): Module 4 grades HD-2104 and HD-2105, Module 7
grades HD-2119. Any other saved queue ticket shows as one "Other queue ticket
· <id> (advisory)" section: not required, no checks, no writing check, so
never ✗ or ◐ and never in the summary line or the prefilled notes. Module 10
grades a priority decision only on a P1 ticket with a note; the other P1s are
context; with no P1 note there is one required "Priority justification" ✗
(or "not recorded" when the attempt saved no tickets). A grading card that
merges Lab 2.3 and Lab 2.4 (one walkthrough saves both attempts at the same
instant, so `adminGroupGradingRows()` makes them one item and the sheet is
built from the lead row) now builds graded sections for both labs' tickets,
HD-2106 then HD-2112, from `ctx.rows`. No score, review or completion change:
sheets are drawn from the saved attempt, so existing pending and approved
attempts simply show the new sections when opened.
- `portal/admin-sheets/hdesk.js` and `tests/admin-sheets/hdesk.cases.js`
  (Help Desk): 11 new cases (Modules 2, 4, 7, 10 and the Lab 2.4 marked lab).
  `portal/index.html` (shared): the `hdesk.js` version line only.
- **For PR #79:** these cases run in `tests/admin-submission-sheet.test.js`,
  which isn't in `bin/ci-check.sh` on master yet; they pass there today (135
  checks) and need nothing on the PR #79 side.
- Section ids that changed: the old "Priority work · <id>" leftovers are now
  `context-<id>`; Module 10's no-note case is `priority-justification`.
  Teacher notes already sent against a section that no longer exists show
  under the overall notes instead of beside a section.
- The case "Lab 2.4 marked lab shows the HD-2112 note beside its section"
  also asserts today's behaviour on Lab 2.3: because a merged card saves every
  note against every attempt in it (`submitGradingDecision()`), Lab 2.3's
  marked lab lists the HD-2112 note under "Notes from your instructor". If
  notes ever save per attempt, update that assertion.
- No migration, grading, scoring or completion change.

**2026-10-23 (Megan; "Help Desk: capstone HD-2110 first step accepts reworded scope and trust checks"; Help Desk files plus the `portal/index.html` version line for `it-support-module-12.js` only):**
The Help Desk capstone's HD-2110 first-step rule (`portal/it-support-module-12.js`)
now accepts a correct first step in other word orders: words between
"confirm" and "scope" ("Confirm the domain trust scope and escalate to Tier 2."),
"confirm" as a trust check ("Confirm the trust relationship is broken"), and
"how many" near users/machines/computers/devices/affected. Decision-only
answers ("Escalate to Tier 2.") still get no technical credit. The instructor
sheet uses the same rule (`its12FirstStepOk()`), so the two still agree.
- **For Alex / PR #79:** `tests/admin-submission-sheet.test.js` failed on master
  on the Help Desk case "Help Desk capstone perfect saved responses"
  (`capstone-hd-2110`), because of the earlier tightened rule. With this change it
  passes on master. Once PR #79 is rebased on master, that test should pass in
  CI with no change on the PR #79 side. This change doesn't add the test to
  `bin/ci-check.sh` (PR #79 already does).
- Known gap, by decision: HD-2110 has no negation guard, so a negated first
  step ("Don't confirm the scope, just escalate it.") can still earn credit;
  instructor review catches it.
- No migration, grading, completion or shared-code change.

**2026-10-21 (Megan; PR #235 "Help Desk: curriculum minutes check in CI, technical theory hours, Windows Server with no year"; Help Desk files plus shared `bin/ci-check.sh` one step, and `portal/index.html` / `ui/index.html` version lines — please review those):**
CI now runs a Help Desk curriculum check, `bin/its-curriculum-check.js`. It
reads only the `it-support` program and its labs from `portal/data.js`, plus
the Help Desk module pages, and fails when the technical minutes aren't
3,600, an ITHD parent's theory + lab isn't its hours × 60, the module
allocations don't add up to a parent, a module page's lesson time differs
from the approved hour mapping's lesson total (lesson + its lab share), or a
Help Desk file names "Windows Server" with a year. Every failure line starts
with "Help Desk curriculum check:". By owner decision (Randy, Oct 21) the
year is dropped everywhere for Help Desk, including the ITHD-101.5 title,
now "Windows Server Administration Fundamentals". No minutes, migration,
grading or completion change; the 3,600 total is unchanged.
- `bin/ci-check.sh` (shared): one new step runs `node bin/its-curriculum-check.js`
  after the Help Desk tests.
- `portal/data.js` (Help Desk entries only): `compliance.technicalTheoryHours: 37`
  so the program page's hours box shows 37h technical theory instead of
  subtracting M360 from it (Help Desk's `theoryHours` is technical only). SOC
  doesn't set the field, so its box is unchanged. Program description and
  ITHD-101.5 title drop the year.
- `portal/it-support-module-02.js` / `-12.js` (Megan's): lesson times now show
  the mapping's lesson totals (Module 2: 240, 240, 90, 90; Module 12: 240), the
  rule Modules 1 and 3–11 already follow. Neither page shows a lab duration.
- `ui/helpdesk-data.js` / `ui/helpdesk.js` (Help Desk simulator): the six
  servers say "Windows Server" or "Windows Server Core", and the Server Manager
  header has no year.
- `portal/index.html` / `ui/index.html` (shared): version bumps for the changed
  files only.
- Tabled: the program page's Curriculum Blocks still show each lesson's
  theory-only minutes (e.g. Module 1 "1 Hour" vs "1 Hour 30 Minutes" on the
  module page), because `curriculumItemRow()` in `portal/app.js` shows
  `durationMinutes`, which is theory; showing lesson totals there needs a
  shared `app.js` change, and the check marks that comparison as skipped.
- Not changed: the already-applied seed `supabase/migrations/20260828140000_seed_catalogue.sql`
  still has the old description with the year (the portal reads `data.js`,
  not that row).

**2026-10-21 (Megan; PR #81 "Help Desk: capstone ranked by priority band, no answer giveaways, answers locked while waiting for review"; Help Desk files plus shared `portal/index.html` version lines and `portal/it-support-shared.js` — please review those):**
The Help Desk capstone (Module 12) now scores the queue ranking by priority
band: each ticket has a hidden `priority` (P1–P4), and a rank earns the
triage credit when it falls inside its band's positions (P1 = 1, P2 = 2–3,
P3 = 4–5, P4 = 6), so any order inside a band scores the same. The exact
SLA order inside a band of two or more (the existing `correctRank`) shows
as "Exceeds" on the instructor sheet and doesn't change the score. Tickets
no longer show a priority/category tag. The `feedback` saved with an
attempt (and in the capstone report artifact) is now seven domain lines
only, e.g. "Triage 10/15"; no `explain` text or hints. Critical errors name
the ticket only. A first step earns technical credit only when it is at
least 15 characters and matches an action pattern (decision-only words such
as "escalate" or "report" were removed from the patterns). Submit refuses
two tickets with the same rank. While an attempt is submitting or waiting
for review, every answer field is disabled and Submit/Reset look disabled;
a return unlocks them. No score weight, migration, grading or completion
change.
- `portal/it-support-module-12.js` (Megan's): new helpers
  `its12BandPositions()`, `its12RankInBand()`, `its12BandExceeds()`,
  `its12FirstStepOk()` and `its12RepeatedRank()`, used by both the scorer
  and the instructor sheet so the two agree. Ticket `tag` removed. A ticket
  can set an optional `rejectStepPattern` that refuses a first step even if
  it matches; SEC-2114 uses it to refuse a negated containment action
  ("do not isolate", "never disconnect"). Known gap: a negation separated
  from the verb (e.g. 'Do not attempt to isolate the device') still earns
  SEC-2114 first-step credit; instructor review catches it, and the
  replacement capstone tickets should handle it.
- `portal/admin-sheets/hdesk.js` (Megan's): the capstone priority check
  expects the band (e.g. "P3 band, rank 4–5"), adds "Exceeds: SLA order
  inside the P3 band" or "Only ticket in the P1 band" to the given text, and
  its red-pen note no longer names a rank (it prefills the teacher note the
  student receives).
- `portal/it-support-shared.js` (Help Desk shared): `itswTicketQueue()`
  takes an optional `locked` setting that disables the answer fields but
  leaves the ticket list clickable. Off by default; output without it is
  byte-identical to before. Only Module 12 calls this widget.
- `portal/it-support-module-12.css` (Megan's): disabled look for the
  capstone buttons and locked fields, matching `.m01-submit:disabled`.
- `portal/index.html` (shared): version bumps for `it-support-shared.js`,
  `it-support-module-12.js`, `it-support-module-12.css` and
  `admin-sheets/hdesk.js` only.
- `tests/hdesk-capstone-review.test.js`: 9 new cases (18 in total), already
  run by `bin/ci-check.sh`.
- Student marked lab (`renderStudent`, unchanged): it shows no answer key,
  expected values or `explain` text, but the per-ticket "Pass"/"Needs work"
  chips together with the domain scores can hint at which ticket's decision
  was wrong. Worth handling in the replacement capstone or with server-side
  scoring.
- Older capstone attempts are synthetic test data only, and the sheet
  re-checks them with the new rules (their saved score and feedback stay as
  they were).
- Staging: attempt manually returned on Oct 21 to re-run the capstone checks; undo in .claude/work/.

**2026-10-20 (Megan; PR #80 "Help Desk: failed capstones reach instructor review; no score shown before review"; Help Desk files plus shared `portal/index.html` version lines, `bin/ci-check.sh` one test line, and `portal/it-support-shared.js` — please review those):**
The Help Desk capstone (Module 12) now sends every submitted attempt to the
instructor's Lab Attempts queue. Before, a failed attempt was saved as
`in_progress`, so it never reached a grader. It now goes through
`itsSubmitLabAttempt()` with `state: 'complete'`, so `recordLabAttempt()`
saves a below-70 score as `submitted` (the same as SOC's below-pass Prove
Its). The student no longer sees a score, pass/fail heading, domain
breakdown or explanation text after submitting, only "Submitted to your
instructor for review" (owner rule, Oct 20: students see Prove It results
only after an instructor finalizes them). The automated score is still saved
on the attempt for the instructor's sheet. While an attempt waits, Submit
and Reset are disabled, matching the database's one-pending-attempt rule;
after a return the existing notice shows and one resubmission is allowed;
after approval the page links to the marked lab.
- `portal/it-support-module-12.js` (Megan's): submit logic moved into
  `its12Submit()`; page state now comes from `user.latestLabAttemptByKey`
  (server) instead of browser storage; the `capstone_reviews` read on the
  student page is removed. The attempt's `result` now also carries
  `critical_errors` (snake_case, alongside the existing `criticalErrors`),
  so `student_verified_module_progress` never counts an attempt with a
  critical error, even one scoring 70 or more. A pass still writes the
  portfolio artifact, `capstone_submissions` and the local lab marker, now
  only after the attempt saves.
- `portal/it-support-shared.js` (Help Desk shared): `itsSubmitLabAttempt()`
  now lets a caller's own `rubricVersion` / `scoringEngineVersion` override
  the Help Desk defaults (it used to be the other way round). No existing
  caller passes either, so Modules 1–11 save exactly as before; the
  capstone keeps `it-support-capstone-v1`.
- `portal/index.html` (shared): version bumps for `it-support-shared.js`
  and `it-support-module-12.js` only.
- `bin/ci-check.sh` (shared): runs the new
  `tests/hdesk-capstone-review.test.js` (9 cases) after the existing Help
  Desk tests.
- Instructors: a failing capstone should be returned for revision, not
  approved. An approved failing attempt never counts toward completion, and
  the one-pending rule then refuses a new attempt, so the student would be
  stuck until an admin intervenes.
- Known gap, not fixed here (adversarial review, Oct 20): a student can
  still read the saved score before review. `lab_attempts_own_read`,
  `capstone_own_read` and `portfolio_own_read` return their own rows with
  `score` and `result`, and the capstone is scored in the browser with its
  answer keys in this public file. Closing it needs server-side scoring and
  a read that withholds unreviewed scores; to be planned with Alex.

**2026-10-19 (Megan; PR #78 "Shared: stop the module rail covering Help Desk controls and switch off night mode"; shared `portal/module-labs.css`, `portal/theme.js`, `portal/index.html` version lines — please review those):**
Two shared changes. (1) On Help Desk module pages the floated left rail
covered buttons, file pickers and checkboxes at 1,280–1,512 px wide: the
rail floats at the main column's left edge, but `<main>` kept its fixed
`min(1180px, …)` width and centred margins, so its left part sat under the
rail. A new rule makes `<main>` sit beside the rail instead, taking only
the width left over. (2) Night mode is switched off on every page that
loads `theme.js`, including SOC, M360, range-tool and imported-lab pages:
they always show day mode and no longer show the Night mode button. The
night-mode code and `theme.css` night styles are kept.
- `portal/module-labs.css` (shared): inside the existing `min-width: 961px`
  block that floats the rail, one new rule for
  `.itss-shell`, `.its01-shell`, `.its02-shell` and `.its12-shell`
  `> .munified-nav ~ main`: `display: flow-root; width: auto; margin-left:
  0; margin-right: max(20px, calc((100vw - 1180px) / 2))`. Help Desk only.
  The same float rule still applies to `.aim-shell`, `.eee01-shell` and
  `.m02-shell`…`.m12-shell`; this PR doesn't change them.
- `portal/theme.js` (shared): new `NIGHT_MODE_ENABLED = false`. While it's
  false, `readTheme()` returns `'day'`, and the script returns before
  mounting the toggle or adding the `storage` listener. A saved
  `mission-next-theme = night` value stays in localStorage untouched, so
  setting the flag back to `true` restores it and the toggle.
- `portal/index.html` (shared): version bumps for `module-labs.css`,
  `theme.js`, `it-support-module-01.css`, `it-support-module-02.css` and
  `it-support-shared.js`. The other pages that load `theme.js` (M360,
  range tools, imported labs, the simulator) keep `?v=20261005-theme`;
  GitHub Pages serves it with `max-age=600`, so they pick up the new script
  within 10 minutes of deploy.
- Simulator theme path (not changed here): `ui/index.html` loads
  `../portal/theme.css` and `../portal/theme.js`, but the deploy puts the
  portal at the site root and the simulator at `/sim/`, so both return 404
  on staging and production (checked: `/portal/theme.js` 404,
  `/theme.js` 200). Under `bin/dev.sh` the simulator is served on its own
  port, so the path doesn't resolve there either. The simulator has never
  loaded the theme, so this PR changes nothing there.
- Help Desk-only (Megan's): the Module 1 and 2 heroes always stack, with
  the description first and the stats box underneath at every width; the
  stats box is at most 520 px wide and its text wraps. The hero
  label (`itsLabCounterText()` in `portal/it-support-shared.js`) now reads
  e.g. "4 labs · 1 waiting for review · 1 passed · 1 returned"; expected
  strings updated in `tests/hdesk-module-page-states.test.js`.
- No migration, no data or grading change.

**2026-10-19 (Megan; PR #77 "Help Desk: full-width work notes box in the simulator ticket view"; `ui/helpdesk.js`, `ui/styles.css`, `ui/index.html` — all three fall under the `*` CODEOWNERS rule, please review those):**
The Work notes box on a Help Desk simulator ticket was an unstyled
3-row textarea (its `textarea` class had no CSS rule). It now uses the
simulator's `ipt` input style, is full width, 7 rows tall, and resizes
vertically only, with a gap above the "Add work note" button. Behaviour is
unchanged: the box keeps `id="hd-note-input"`, `hdAddNote()` still reads it
by id, and the button is still its next sibling, so the coach targets
`#hd-note-input, #hd-note-input ~ button` in `ui/helpdesk-coaches.js` still
match.
- `ui/helpdesk.js`: the textarea's class changed from `textarea` to
  `ipt hd-note-input` and `rows` from 3 to 7. Nothing else in the ticket
  view changed.
- `ui/styles.css` (shared stylesheet): one new rule after the
  `.hd-note-list` rules, `textarea.hd-note-input { display: block;
  font-family: inherit; line-height: 1.5; margin-bottom: 10px; min-height:
  80px; resize: vertical; }`. It matches only this one element, so SOC and
  other simulator screens are unaffected. `font-family: inherit` overrides
  the monospace font that `textarea.ipt` sets, so notes are typed in the
  same font they're shown in.
- `ui/index.html` (shared): version bumps, `styles.css?v=20261019-work-notes`
  (it was still `20260818`, although `styles.css` last changed on Sep 21)
  and `helpdesk.js?v=20261019-work-notes`. Every SOC simulator page loads
  `styles.css` again once, from the new URL.
- No migration, no data or grading change.

**2026-10-16 (Megan; PR #64 "Correct Supabase staging instructions and tidy agent rules"; shared docs and one workflow message: `CLAUDE.md`, `AGENTS.md`,
`docs/operations/AI_AGENT_RULES.md`, `docs/operations/STAGING_AUTOMATION.md`,
`.github/workflows/supabase-change-reminder.yml` — please review those):**
Corrected the Supabase staging instructions. `supabase db push`, `db reset`
and `migration repair` have no `--project-ref` option (only commands such as
`functions deploy` do), so the documented commands failed with an unknown-flag
error, and dropping the flag would act on whichever project the CLI happens to
be linked to. The docs now say to confirm `cat supabase/.temp/project-ref`
prints the staging ref, then use `supabase db push --linked --dry-run` and
`--linked`; the Supabase change reminder comment on PRs says the same. The
`functions deploy`/`delete --project-ref` lines are unchanged (they were
correct). Also: the local-testing paragraph at the top of `CLAUDE.md` is now a
bullet list with the same rules, and `AI_AGENT_RULES.md` is in backticks in
`CLAUDE.md` and `AGENTS.md`. No code or behaviour changes beyond the reminder's
wording.

**2026-10-15 (Megan; PR #63 "L-007: Store Help Desk evidence files and let
instructors open them"; Help Desk files plus shared `portal/app.js`, a new
`supabase/` migration, `tests/portal-vm.js`, `bin/ci-check.sh` and the
`portal/index.html` version lines — please review those):** Help Desk
evidence labs (1.1, 2.1, 2.2) now store each student's screenshots in a new
private Storage bucket, and instructors and admins can open them from the Lab
Attempts tab, including after the student has signed out. The student picks
files and presses Submit; the browser uploads each file, then saves the lab
attempt with the same id it used for the upload folder. A failed upload saves
no attempt; a refused attempt (for example, one already waiting for review)
removes the uploaded files. Picked files stay in page memory only, so after a
reload the student chooses them again. The file picker now offers only PNG,
JPEG and WebP, and files must be 10 MB or smaller (checked in the browser,
enforced by the bucket). Lab 1.1's second tile now asks for a screenshot of
the student's own dashboard. `score: 100` on evidence attempts is unchanged.
- Files: `portal/it-support-shared.js`, `-shared.css`, `-module-01.js`,
  `-module-02.js` (Megan's).
- New migration (`supabase/`, yours by CODEOWNERS default):
  `supabase/migrations/20261015120000_lab_evidence_storage.sql`. Creates the
  private `lab-evidence` bucket (10 MB per file; PNG/JPEG/WebP only), four
  functions (`lab_evidence_attempt_id`, `can_read_lab_evidence`,
  `can_write_lab_evidence`, `can_delete_lab_evidence`) and three
  `storage.objects` policies (`lab_evidence_read`, `_insert`, `_delete`; no
  update policy). Path:
  `<track_code>/<user_id>/<module_key>/<lab_key>/<attempt_id>/<field>.<ext>`.
  Read: the student whose user folder it is, or an admin or the course's
  assigned instructor (`is_admin()` / `can_manage_course_messages()`) only
  when a `lab_attempts` row with that id exists and its `user_id`,
  `track_code` and `lab_key` match the path. Insert: own folder only, with
  `has_module_write_access()` and `has_valid_site_session()`, into a lab that
  `course_module_labs` lists for that module, and refused once an attempt
  with that id exists (files can't be added or swapped after submitting).
  Delete: owner only, while no attempt with that id exists (cleanup after a
  failed submit). It doesn't alter `storage.objects` itself; rollback note is
  in the file. Megan applies it to staging first, then to production after
  the staging browser tests pass and before merging.
- Shared `portal/app.js`: (1) `recordLabAttempt()` takes an optional `id`;
  when given, the insert uses it. Every existing call is unchanged. (2)
  `adminAttemptReviewCard()` and the decided-attempt row in
  `adminLabAttemptsPanel()` include
  `typeof itsEvidenceReviewPanel === 'function' ? itsEvidenceReviewPanel(row) : ''`.
  The panel draws only when `row.result.evidence_files` is a list, offers
  Open only for paths inside that attempt's own folder, and opens files
  through a 5-minute signed link under the reviewer's own session.
- Tests (`tests/`, yours by default): new `tests/hdesk-evidence-upload.test.js`
  and `tests/lab-attempt-evidence-panel.test.js`; updated
  `tests/hdesk-module-page-states.test.js` and
  `tests/hdesk-returned-lab-resubmit.test.js` (their fake file now includes a
  File-like object, and a few checks expect files to be chosen again after a
  reload); `tests/portal-vm.js` gains a `mntSupabase.storage.from()` stub
  (`upload` / `remove` / `createSignedUrl`, recorded in `supabaseCalls` as
  `storage:<bucket>`) and `crypto`; nothing existing in the stub changed.
- `bin/ci-check.sh`: one added section, `echo '== Lab evidence files =='`
  plus `node tests/hdesk-evidence-upload.test.js` and
  `node tests/lab-attempt-evidence-panel.test.js`.
- `portal/index.html`: version bumps for `it-support-shared.css/js`,
  `it-support-module-01/02.js` and `app.js`.
- Decision recorded: the evidence list lives in
  `lab_attempts.result.evidence_files`, one entry per file:
  `{ field, label, path, name, size, type }`. It's not in
  portfolio_artifacts; the files belong to the attempt they were submitted
  with. Each resubmission gets its own folder; earlier attempts' files are
  kept.
- SOC / other programs: no behavior change. The panel draws only for rows
  with `evidence_files`, which SOC rows don't have (a test checks a SOC review
  card has no panel). `recordLabAttempt()` callers that pass no `id` behave
  exactly as before. The migration touches only the storage schema and adds
  new functions; no existing table, policy or function changes.
- Your workflow: `bin/ci-check.sh` runs two more fast Node tests. Help Desk
  attempts in Lab Attempts now show a "Student evidence files" box with Open
  buttons; older Help Desk attempts show only the count, as before. Tests
  that need Storage can use the new stub in `tests/portal-vm.js`. Known
  limitation: files uploaded without a saved attempt aren't limited or
  cleaned up yet, and staff can't open them. This includes files left after
  a failed cleanup or a page closed mid-submit. Megan is tracking this for
  after launch.
- Fixes of yours in this PR: none.
- Please review: the migration's functions and policies, the two `app.js`
  changes, the `tests/portal-vm.js` stub, the `bin/ci-check.sh` lines, and
  the `portal/index.html` version lines.

**2026-10-14 (Megan; PR #62 "Help Desk: module pages show lab status from the
database (L-013)"; Help Desk files plus one
`bin/ci-check.sh` line and the `portal/index.html` version lines — please
review those):** Help Desk module pages
(Modules 1–11) now take every lab status, the "N of M submitted · P passed"
counter and the rail ticks from the database (your `requiredLabStatus()` on
`user.latestLabAttemptByKey`), never from browser storage. This fixes ISSUE-028
from Megan's Student Portal — Code Issues Log. Evidence labs (1.1, 2.1, 2.2) no
longer submit automatically when the last file is added: the student presses
"Submit Lab X.Y". Status tiles say "Added" instead of "Uploaded" until evidence
files are stored on the server. A walkthrough that comes back by the
`?coachComplete=` link (instead of the simulator's popup message) now saves
nothing and tells the student it wasn't recorded. Start now shows a message if
the browser blocks the popup (ISSUE-041 from Megan's Student Portal — Code
Issues Log).
- Files: `portal/it-support-shared.js`, `-shared.css`, `-module-01.js`,
  `-module-02.js` (Megan's); new `tests/hdesk-module-page-states.test.js` and
  updated `tests/hdesk-returned-lab-resubmit.test.js` (both under `tests/`,
  which CODEOWNERS gives you by default); `bin/ci-check.sh`: one added line,
  `node tests/hdesk-module-page-states.test.js`; portal/index.html: stylesheet
  and script version bump (shared file). No changes to `app.js`,
  `data.js`, `ui/`, `supabase/` or any SOC file.
- SOC / other programs: no behavior change. Only Help Desk pages call the
  changed code, and the SOC card snapshot test still passes.
- Your workflow: `bin/ci-check.sh` runs one more fast Node test (11 checks).
  Help Desk students who previously saw "complete" from browser storage alone,
  with no saved attempt, now correctly show "not submitted". They have to
  submit, which may add Help Desk attempts to the instructor Lab Attempts tab.
- Fixes of yours in this PR: none.
- Please review: the `bin/ci-check.sh` line and the two test files, and the
  portal/index.html version lines.

**2026-10-14 (Megan; PR #61 "Help Desk: returned labs can be resubmitted once,
with instructor notes (L-003, L-013)", merged Oct 14; Help Desk files plus one
`bin/ci-check.sh` line):** Returned Help Desk labs can now be resubmitted once
(ISSUE-029 from Megan's Student Portal — Code Issues Log). A returned lab shows
"Returned for revision" with the instructor's notes (Modules 1–12). Evidence
labs (1.1, 2.1, 2.2) get a "Resubmit Lab X.Y" button that works only after a
file is added or replaced. A walkthrough redo resubmits only the labs that were
returned, not approved or waiting ones. Repeat clicks save one attempt.
- Files: `portal/it-support-shared.js`, `-module-01.js`, `-module-02.js`,
  `-module-12.js` (Megan's); new `tests/hdesk-returned-lab-resubmit.test.js`
  (yours by default under CODEOWNERS); `bin/ci-check.sh`: one added section,
  `echo '== Help Desk returned-lab resubmit =='` plus
  `node tests/hdesk-returned-lab-resubmit.test.js`. No changes to `app.js`,
  `data.js`, `ui/`, `supabase/` or SOC files.
- SOC / other programs: no behavior change.
- Your workflow: resubmissions arrive as new attempts in the instructor Lab
  Attempts tab, read through your existing grading queue. The notes shown to
  students come from your existing `lab_attempt_feedback` rows (read only, no
  new writes). `bin/ci-check.sh` runs one more fast Node test.
- Fixes of yours in this PR: none.
- Please review: the `bin/ci-check.sh` lines and the test file, if not already
  done at merge.

**2026-10-12 (Megan; shared portal/app.js and portal/data.js — action needed
from Alex):** Module card states are rebuilt behind an opt-in program flag
`truthfulModuleStates` (portal/data.js), on for Help Desk only. For opted-in
programs, card state comes only from the database (course_module_labs,
lab_attempts, module_progress, the verified record), reflects every required
lab, shows per-lab status, and uses the labels Not Started, In Progress,
Practice Submitted, Submitted for Faculty Review, Passed, Returned for
Revision. Every other program's card is unchanged, pinned by a snapshot of
master's card HTML in `tests/module-card-state.test.js` (now run by
`bin/ci-check.sh`). The "opened" write now saves on any device for every
program. Randy approved this (Oct 12) on the condition that you validate the
shared logic. Please: (1) review PR #60 and the shared logic in
moduleCardState() / markModuleContentOpened(); (2) decide whether SOC opts in
(one line: `truthfulModuleStates: true` on the SOC program). Opting in would
fix two current SOC card issues: attempts recorded for labs that
course_module_labs doesn't require (today, as far as the code shows, only
from the synthetic-completion script) would show "Awaiting Approval" though
nobody reviews them, and states that can differ by device. Before deciding,
check the six SOC modules where data.js LABS lists a lab that
course_module_labs doesn't require (soc-01, 05, 06, 09, 10, 11; table in the
PR), and whether those labs are practice labs. Today's portal code has no
submit path for soc-06's lab-threat-hunt, but a code comment says it submits
and bin/synthesize-soc-m360-completion.js writes attempts for it. Alex,
please confirm which is intended.

**2026-09-23 (lab-wiring session, out-of-queue, not a `ROADMAP.md` item):**
if you are touching anything related to Mission Next / imported labs / the
Guided Lab / Assessment Lab wiring for Modules 2–11, read
`docs/handoffs/HANDOFF_2026-09-23_MISSION_NEXT_LAB_WIRING.md` FIRST. It supersedes every
other Mission Next/lab-migration doc in this repo. The previously reported
lab-launch crash and login-redirect-on-exit bug are fixed there; re-run the
imported-app smoke checks before student release.

# Next session — use the canonical roadmap

`ROADMAP.md` is the single active delivery queue. Read it first, select one
unblocked roadmap item, then read only that item's governing specification.
Do not use the historical notes below as an independent plan; some describe
superseded Module 1 directions.

**2026-10-03 (committed and deployed to `master`/Pages: 8393c88, 219f22a, and the
test/check follow-up after them):** Learn It cards use a shared horizontal carousel
across SOC Modules 01–12 (`docs/workstreams/LEARN_IT_CARDS_ROLLOUT.md`,
`LEARN_IT_DECKS_REVIEW.md`). Console Guide is now one course-wide standard: per-step
`target` highlighting, card placed beside the evidence, centered on Next/Minimize,
labelled Minimize/Show guide, last step wraps to step 1 (see
`docs/specs/MODULE_STANDARD.md` §7.3 and
`docs/workstreams/LAB_CLICK_RESPONSIVENESS_FINDINGS.md` → Implementation status).
Rail lock explains itself; program page has 01–12 module jump buttons (PR #42).
Real-browser checks: `bin/lab-click-sweep.js` and `bin/console-tab-sweep.js`
(see memory/README for the NODE_PATH Playwright invocation).

**2026-09-21:** `archive/historical-plans/HANDOFF_2026-09-21_EVIDENCE_LOG_SIFT_FINDINGS.md` scoped a
masked-input, read-the-real-log evidence mechanic for ALT-1001. **Superseded
later the same day** by `docs/specs/MODULE_01_CASE_CONSOLE_SPEC.md`'s simpler,
now-shipped mechanic: click a real log row, it expands a raw structured
record. That satisfies the same underlying ask (real evidence reading, not
instant-click review) without the masked-input form — don't build that form
on top of this; it would be redundant.

**2026-09-21, same day, superseded again:** roadmap item 1 (orientation
tour) was fixed for reachability, which surfaced that `1add6d6`'s move of
Prove It off the simulator looked like an unresolved discrepancy. It
wasn't — `docs/specs/MODULE_01_CASE_CONSOLE_SPEC.md` landed the same day and confirms
that pivot was correct: **Module 1 does not use the full SOC range at all,
for either Practice It or Prove It.** Read that spec first, then
`ROADMAP.md`'s "Locked Module 1 sequence" (corrected in place) and
`docs/handoffs/HANDOFF.md`'s "Module 1 case console — Practice It built" entry.

**Done, same day:** Prove It (`viewModuleOneProveItCaseConsole()`, NST-2407)
was ported to the same `?console=prove`-driven, new-tab case-console
pattern as Practice It, with its own `logEvents` (identity/endpoint/proxy
sources). Both consoles live-verified in Chrome.

**Naming correction, same day:** Module 1 calls the Practice It surface
**Guided Lab** and the Prove It surface **Assessment Lab** throughout the
learner rail, progress summary, card headers, and launch/resume actions. The
Assessment Lab LMS card is intentionally concise; the independent work is
completed in its separate case-console tab.

**Feedback and gating correction, same day:** Guided Lab gives immediate
coaching feedback after submission. Assessment Lab remains teacher-graded and
does not expose evaluative feedback or a score to the learner. Completing
Guided Lab now unlocks Assessment Lab immediately in the originating LMS tab.

**Assessment approval refresh, same day:** returning to a program/module
dashboard re-fetches the authoritative completion and redo state, so a faculty
approval clears a stale redo notice and turns the completion dot green. Open
redo records are available in the appropriate admin/faculty Grading tab for
reversal of an accidental return.

**Also done, same day, cross-course:** "Sources & Further Reading" got a
fully detached "Reference" nav panel (own card, real gap, never touching
the graded-phase menu) rolled out to every module across SOC Analyst,
IT Support, and AI-ML that has reference content — not just Module 1. See
`docs/handoffs/HANDOFF.md`'s "Sources & Further Reading — detached 'Reference' panel,
platform-wide" entry. IT Support had no references content at all before
this; real citations were written per module. Excluded: SOC 12 (capstone)
and the still-unauthored Electrical track.

Module 1 begins with the required LMS orientation tour, reachable from the
module's hero section and live-verified in Chrome. It is followed by
Practice It and Prove It, both worked in Module 1's own focused case console
(not the full SOC range) per `docs/specs/MODULE_01_CASE_CONSOLE_SPEC.md` — both built
and live-verified.

---

# Historical session notes — reference only

## Submit button moved to the floating corner dock, later same day (2026-09-18)

Owner feedback on the pass below: submission shouldn't be tied to one page —
"it should feel like an open range." Moved "Submit Module Lab" out of the
NST-2407 incident view's inline callout and into `ui/coach.js`'s existing
`mnt-corner-dock` (the same always-present bottom-left dock that already had
"🧭 Take the tour" and "← Coursework") as a third floating button, shown
whenever `?case=NST-2407` is in the URL regardless of which page of the
console you're on. Escalate stays inline (that's a real incident-specific
action); submit is module-level work, so it now follows you anywhere —
queue, assets, hunting, wherever. Updated the tour's last step and the
portal-side help copy to match. Live-verified the button persists across
unrelated routes (confirmed on Advanced hunting, nowhere near the incident
page). `node --check` clean; no console errors.

## Module 1 / NST-2407 polish pass, later same day (2026-09-18)

Continued directly on top of the nav-rail pass above, same session:

- **Branding**: "Northstar Finance" → "Mission Next Labs" and the fictional
  identity's domain `a.chen@northstar.example` → `a.chen@missionnextlabs.example`,
  scoped to the NST-2407 case only (`portal/soc-analyst-module-01.js`,
  `portal/data.js`, `ui/data.js`, `ui/app.js`). Also dropped the raw case ID
  from user-facing copy per owner direction ("publications are not
  necessary") — the button now reads "Open Mission Next SIEM", the lab
  heading reads "Mission Next Labs: investigate the correlated incident",
  `ui/views.js`'s banner no longer says "Open NST-2407." **Deliberately not
  touched:** Module 7's `northstar-suppliers.example` / lookalike-domain
  content (that's an intentional phishing/typosquat teaching device, unrelated
  company) and the IT Support track's much larger "Northstar Distribution
  Group" fixture set (`ui/helpdesk-data.js`, `ui/helpdesk.js`,
  `portal/it-support-module-12.js`) — separate program, out of scope, owner
  didn't ask for that one and it's a much bigger blast radius (AD OUs, DNS
  records, PowerShell branding threaded through many exercises).
- **Bug fix**: the simulator-submission panel's paragraph text was invisible
  (white-on-white) — `.m01-siem p { color: rgba(255,255,255,.82) }` (meant
  for text sitting directly on the dark card) was leaking into the nested
  white `.m01-score-empty` card via inheritance/specificity. Fixed in
  `portal/module-labs.css`. Also replaced the flat "Still required: A; B;
  C" sentence with a real checklist (`.m01-requirements-list`, all 8 items
  shown with done/pending state) and gave the submit button a real disabled
  style instead of staying vivid orange when nothing was done yet.
- **Submit from inside the simulator**: added a "Submit Module Lab" button
  directly in the NST-2407 incident view (`ui/views.js`, next to "Escalate
  to incident response"), wired through the existing
  `recordAssignedCaseAction` postMessage channel to a new
  `'submit_for_faculty'` action. Extracted the finalization logic (mark
  submitted, `recordLabAttempt`, `markModuleLabComplete`, sync completion)
  into a shared `moduleOneFinalizeSimulatorSubmission()` in
  `portal/soc-analyst-module-01.js` so both the simulator button and the
  portal-side fallback button call the same path. Portal button stays as a
  secondary/fallback, per-owner request the simulator button is now primary.
- **Orientation tour, reused not rebuilt**: discovered `coach.js` /
  `coach-data.js` already had exactly the "floating icon → click Next
  through spotlighted steps" mechanism this was about to be built from
  scratch (`ui/coach.js`'s `mnt-corner-dock`, bottom-left "🧭 Take the tour"
  button, already used by `m01-orientation`). Root cause it wasn't showing
  up on the NST-2407 flow: that launch link (`incidentRoute` in
  `soc-analyst-module-01.js`) never passed `?module=soc-1`, so
  `courseworkModuleNumber()` couldn't resolve which module's tour to offer
  (Module 12 already passes this param on its own launch link — Module 1's
  NST-2407 link was the one missing it). Fixed the link, then extended
  `m01-orientation` (`ui/coach-data.js`) from 5 steps to 12: three new
  framing-only steps first (Your first day / Rules of engagement / Your
  assigned scope — real Day-1-supervisor content, matches the "labs as
  supervised procedure" framing below), then the existing 5 Lab-1
  tool-tour steps unchanged, then 4 new steps covering Lab 2's NST-2407
  incident view (queue → assigned-case banner → Escalate button → Submit
  Module Lab button, using the new `#m01-assigned-case-callout` /
  `#m01-escalate-btn` / `#m01-submit-lab-btn` ids added to `ui/views.js`).
  Live-verified all 12 steps end to end, including the finish flow closing
  the simulator tab and returning focus to the portal tab. No console
  errors. One real side effect confirmed live: stepping through the tour's
  "This one is yours" step genuinely ticked the portal's "Open the assigned
  incident" requirement checkbox — the tour exercises real telemetry, not a
  disconnected demo.
- `node --check` clean on every touched `.js` file. Not yet committed —
  adds to the same already-large uncommitted working tree described below.

## Design framing to keep in mind — labs as supervised on-the-job procedure (2026-09-18)

Owner framing, worth preserving for anyone touching lab/assessment design:
**each hands-on lab is a procedure the L1 analyst follows based on what their
supervisor (the module's briefing/case framing) tells them to do, and the
graded portion is that analyst's performance "on the job"** — not a separate
worksheet, quiz, or self-report about the work. This is exactly the same
principle behind the 2026-09-17 "work performed in the simulated SIEM is the
assignment" decision above; it's the general rule that decision is one
instance of. When designing or reviewing any module's lab, ask "would a real
supervisor accept this as evidence the analyst did the job," not "did the
student fill out the form correctly."

## Nav rail consistency pass, same day (2026-09-18)

Standardized the module nav rail across all 12 SOC Analyst modules per live
owner feedback while looking at Module 1:

- Renamed every module's hands-on-lab nav section to **"Module Lab"**
  (singular), replacing whatever it said before: M01 "Guided Labs", M02/M03
  "Guided Lab", M04 "Detection Lab", M05 "Endpoint Lab", M06 "Threat Hunt
  Labs", M07 "Investigation Lab", M08 "Prioritization Labs", M10 "Evidence &
  Incident Labs", M11 "Operations & Reporting Labs". M09 previously listed
  its guided lab and independent drill as two separate top-level nav rows
  ("Guided ransomware response" / "Independent response drill") even though
  they render inside one page section — merged into one "Module Lab" row,
  gated on both sub-states completing, matching the pattern already used by
  M06/M08/M10/M11 (multiple internal completion flags, one visible row).
  M12 (capstone) left alone — its Mission Requirements / Investigation
  Consoles / Assessment rows are phases of one integrated capstone, not
  parallel labs, and it was already the outlier that's *right*.
- Module 1 was the only module with Knowledge Check placed *after* the lab
  in both the nav order and the rendered page order. Every other module
  (M02-M11) already orders Lecture/Foundations → Knowledge Check → Lab →
  Review. Reordered M01 to match: Foundations → Knowledge Check → Module Lab
  → Module Review → Sources & Further Reading. Did **not** touch
  `moduleOneProgress()`'s completion formula or `moduleOneSyncCompletion()` —
  those still require knowledge-check-passed AND both lab flags before
  self-certifying complete to the backend, same as before. Changing that
  crediting logic is a bigger, riskier change than a reorder and wasn't part
  of what was asked; flagging it here in case a future session wants to
  revisit whether Module 1 should stop self-certifying client-side the way
  modules 2-11 don't.
- Module 1's hero stat block showed a raw "Labs complete 0/2" fraction that
  read as broken/inconsistent (every other module's hero shows a single
  Complete/In progress/Not started status, never a lab count). Replaced it
  with the same single-status format. Did not touch M07/M08/M10's hero
  blocks, which have their own different-but-also-fractional lab-count
  phrasing ("Labs: N", "Practical labs X/Y passed", "Independent labs Y /
  Completed X/Y") — those weren't what was on screen when this was flagged,
  and rewriting bespoke hero copy across those files is a separate,
  larger pass if the owner wants full consistency there too.
- Also moved Module 1's "How activity becomes analyst work" /
  "Incident response lifecycle" / "Your five-step triage loop" widgets from
  three standalone nav sections into inline companion reading inside
  Foundations, positioned right after the lesson each one illustrates
  (L5, L6, L8 respectively) — they were previously separate top-level
  sections despite being pure supplementary reading with no completion
  state of their own.
- `node --check` clean on all 11 touched module files; live-verified via
  browser on `9334491415-SOCAN` (Module 1, freshly-enrolled/untouched) and
  `4437023872-SOCAN` (100%-complete, capstone-ready — used to view modules
  02/09/10 fully unlocked). No console errors.
- **Heads up, unrelated to this pass:** while verifying Module 1 still
  rendered correctly, noticed `moduleOneLab2Score()` / `moduleOneLab2ScorePanel()`
  and a submit handler referencing `lab2Data.handoffFields` /
  `handoffMissing` (around the old `#m01-lab2-form` submit path) are still
  defined in `portal/soc-analyst-module-01.js`, but the `<form
  id="m01-lab2-form">` markup they operated on was removed as part of the
  NST-2407 simulator rework described above — looks like orphaned dead code
  from that same uncommitted change, not something this session touched or
  fixed. Worth a look during the "review the local diff before shipping"
  pass already planned above.

## Current owner direction — SIEM performance assessment (2026-09-17)

The owner has made a firm design decision for the six-week SOC internship
experience: **work performed in the simulated SIEM is the assignment.** Do not
reintroduce a parallel LMS worksheet, duplicate alert queue, copied timeline,
or mandatory handoff-note card as the assessed artifact.

This session removed Module 1's entire “Independent decision record / Work the
case across three handoffs” card and added the NST-2407 fixture to the simulator
as a four-alert Sentinel incident (identity, endpoint, proxy, and user callback).
Module 1 now launches `NST-2407` directly in the simulator. Changed files:

- `portal/soc-analyst-module-01.js` — removed the duplicate Lab 2 card;
- `ui/data.js` and `ui/views.js` — added and identified the assigned
  simulator case;
- `portal/data.js` — reframed Lab 2 as simulator-first;
- `archive/module-enhancement-records/MODULE_01_ENHANCEMENT_BRIEF.md` and `docs/specs/ASSESSMENT_REPORTING_SPEC.md` —
  contain the approved assessment and faculty-review model.

**Implementation now in the working tree (2026-09-18, not yet committed):**
NST-2407 now reports allow-listed incident, alert, identity/device-pivot, and
escalation actions back to its portal opener. “Complete Module” submits that
simulator-performance record to the existing grading queue as **pending faculty
review**. The faculty card shows overall/per-competency pass percentages,
completed/missed/unsafe actions, and editable generated recommendations; its
actions read **Return for remediation** and **Approve submission**. New
`20260918100000_module_one_faculty_performance_gate.sql` makes Module 1
ineligible for verified completion until its submitted attempts are faculty
approved (reviewer and timestamp present, no redo), so Module 2 remains locked.

Before shipping: review the local diff, apply that migration to the linked
Supabase project, then run a live student-to-faculty approval/remediation pass.
The migration was deliberately written but not deployed in this session.

## New workstream queued for a fresh session (owner: run via Codex)

`docs/workstreams/module-completion-integrity/BRIEF.md` — spec only, NOT STARTED. Modules
2-12 trust the coarse `module_progress.state === 'complete'` flag directly
in `moduleCompletion()`; only Module 1 requires the stricter per-field
detail-beacon corroboration it was given 2026-09-16. Same class of bug,
not yet generalized. Confirmed safe to do freely right now: no real
students enrolled yet, this environment is pre-launch staging despite
being deployed to the production GitHub Pages repo — re-confirm that's
still true before shipping if picked up much later. Read that file's
"Reference implementation" section before writing any code; it points at
the exact working Module 1 pattern to replicate.

## Just shipped, same day (2026-09-16), later session

Sprint 3 and a new Sprint 4 from `archive/completed-feature-notes/MODULE_NAV_SIDEBAR_SPRINT.md`, committed
as `7c59e22` — **committed but NOT pushed**, push auto-deploys to the live
GitHub Pages site and needs explicit confirmation first:

- Sprint 3: removed the now-redundant per-module hero CTAs (modules 01-04,
  08, 09 — the other 5 SOC modules never had one, module 12's is a
  different, functional simulator-launch button and was left alone) now
  that the quick-nav rail covers the same "jump to current position" job.
  Also removed the shared `.mnav-continue` "Continue to X" chip-bar link
  from `moduleProgressShell()` — the original spec said keep it, but live
  owner testing of Module 01 this session asked for it to go too, now that
  the rail replaces it across all 12 modules.
- Sprint 4 (new, from the same live owner-testing pass): Module 01's
  "Module progress checklist" section (duration/status per item, a
  running total) is now collapsible, closed by default, using the same
  toggle pattern as the module's other sections — it was always fully
  expanded and duplicated what the rail already shows. Checked: no other
  SOC module has this section, so this was Module-01-only.
- `node --check` on every touched file, `node bin/portal-check.js` (38/38
  clean), and live DOM verification via `javascript_tool` on Module 01 as
  `4437023872-SOCAN` (screenshot capture was intermittently timing out
  this session — verified via direct DOM state checks instead, plus one
  clean screenshot once the flakiness cleared).
- One open judgment call, not yet resolved: the owner's live phrasing was
  "nest it into an outer menu that says Foundations" — the checklist kept
  its own "Module progress checklist" heading (accurate, since it lists
  the 2 labs too, not just lessons) rather than being renamed/merged into
  the "Foundations" section. Confirm with the owner whether that reading
  was right, or whether they wanted it literally folded into/relabeled as
  Foundations.
- **Push confirmation still needed** before this reaches the live site,
  and a live visual re-check of Module 01 (rail, collapsed checklist,
  hero) plus a spot check of one other edited module (e.g. 08) once
  screenshot capture is reliably working again.

## Just shipped, same day (2026-09-16)

A separate session (browser-available) did a module UX pass, all pushed to
`master`:

- `c8c2c78` — a locked/not-yet-unlocked module's own "evidence recall"
  fill-in-the-blank widget was rendering on top of its lock screen,
  leaking real incident details for content the student hadn't unlocked.
  Fixed: gated behind the same `hasModuleAccess()` check as the module body.
- `941d3f8` / `archive/completed-feature-notes/MODULE_NAV_SIDEBAR_SPRINT.md` (now DONE, Sprints 1-2) —
  owner feedback: module duration read as lecture length ("8 Hours"), and
  there was too much scrolling to reach current progress. Shipped across
  all 12 SOC modules: `formatHandsOnDuration()` reframes the hero-kicker/
  program-card duration as hands-on time; `moduleQuickNavRail()` adds a
  persistent sticky left rail (desktop) / slide-out drawer (≤920px) listing
  every lesson and lab with click-to-jump and current-position highlight.
  **Sprint 3 (remove the now-redundant `.mXX-hero-action` "Begin with the
  foundations" buttons) is the one piece left** — see that doc's Sprint 3
  section for exactly what to remove and why it's safe now that the rail
  covers the same "resume" affordance.
- `a100be4` — fixed the `.mnav-chips` pill-overflow bug a concurrent
  session had in progress, and a real regression it exposed: a same-day
  "always show the loading takeover immediately" change to
  `beginRouteLoading()` broke the pre-existing in-page-anchor guard in
  `render()`, so clicking "Continue to Foundations" (or any mnav-chip
  target, or a lesson anchor) stranded the student on the branded loading
  spinner forever instead of scrolling to the section. Fixed by making
  `beginRouteLoading()` recognize the same in-page-anchor condition and
  skip the takeover for it.

**Two things flagged, not fixed — need an owner decision, not more code:**

1. Training account `8987495051-SOCAN` (previously the one fully-backfilled
   Module 1 beacon account) is now showing **Disenrolled, since
   2026-09-16** in the admin Enrollment Planning table. Not from the
   cohort-archival cron (`Archived Students` list is empty — no snapshot
   was created), so it looks like a manual toggle flip, plausibly from a
   concurrent session. Confirm whether that was intentional before
   re-enrolling it.
2. Live-testing modules beyond Module 1 is still blocked on every other
   SOC training account (`4437023872`, `9334491415`, `5520852787`) by the
   pre-existing Module 1 completion-beacon gap (see
   `docs/workstreams/lab-grading-notification-system/STATE.md`'s last section for the exact
   backfill values) — this is the same permission-blocked admin batch
   write flagged before, not new. Until it's resolved, a full live
   walkthrough of the new rail on modules 2-12, and the still-outstanding
   Module 09 ticket-panel / Module 06 hunt-framing live sanity check below,
   can only be done on Module 1.

## Active workstream: SOC Analyst track reimagining

Read `docs/workstreams/soc-analyst-track-reimagining/STATE.md`, then `REBUILD_PLAN.md`.

The next implementation candidate is **Arc A (Modules 02 → 03)**. It needs
content reconciliation—not just linking copy—so the identity and
lateral-movement evidence agrees across both modules. Use an owner
content-review checkpoint before shipping it.

**Arc B is not ready:** the previously proposed Modules 07 + 04 pairing was
rejected as too forced. Agree a different pairing with the owner before
planning or coding that arc.

## Verification to schedule when a browser is available AND account access is unblocked

- Live-sanity-check the Module 09 ticket-assignment panel and Module 06
  Module-05-to-06 hunt framing — still not done; every account that could
  reach them is either beacon-gapped (see above) or disenrolled.
- Live-check the new quick-nav rail (Sprint 2 above) on a module past 01
  once an account can reach one, plus the mobile slide-out drawer at a
  real narrow viewport (this session's `resize_window` calls didn't
  actually resize the underlying browser window in this environment).
- If reporting work resumes, run the authenticated PDF edge-case matrix;
  server-side reporting migration/storage remains a deployment concern.

## What is not an active task

The grading/notification system is complete. The full chronological handoff,
including completed September sessions and prior open-item context, is at
`archive/session-logs/NEXT_SESSION_THROUGH_2026-09-16.md`.


**UAT stopping checkpoint (2026-10-21):** the M05 below-pass attempt is still pending faculty return, so do not continue into M06 until the existing authenticated faculty interface is reachable and the attempt is returned. Playwright currently has one signed-in student tab at M03; the former faculty origin at 127.0.0.1:8769 redirects to login with no saved auth session. No faculty decision was made. Continue from the exact attempt ID, score, and evidence in `STUDENT_LIFECYCLE_RUN_2026-10-21.md`. The global status fix now includes the Assessment Lab hero summary as well as navigation; browser lifecycle verification for other modules/states remains open.


**Latest UAT resume evidence (2026-10-21):** after restarting the already-authorized local pre-launch portal server on 8768, the student session loaded again. M02–M04 show approved green status; M05 remains yellow/in review, with the summary fixed. A full student localStorage clear preserved M02's saved approved work and M05's Learn It completion, Guided Lab completion, and pending review state. See the latest section in `STUDENT_LIFECYCLE_RUN_2026-10-21.md` for control counts, values, and limits. The loader disappeared after startup completed; that initial snapshot was not a confirmed bug. The exact old faculty origin on 8769 now serves the portal but redirects to login with no existing session storage. No credentials were entered; M05 cannot progress until Alex restores the authenticated faculty session.


**Latest continuation: M01 recovery check (2026-10-21):** after the recent full student-localStorage clear, Module 01 reopened as 100% complete with Assessment Lab Approved. The page restored 40/40 checked Learn It radio groups with Correct feedback, plus saved/read-only ticket fields and notes (134 controls total). Attempt ordinal/score and full per-input exercise remain gaps. This does not unblock the student: M05 is still pending at 10% / 70% and no authenticated faculty session is available. See the latest M01 section in `STUDENT_LIFECYCLE_RUN_2026-10-21.md`; do not proceed to M06 until an authorized faculty return and passing redo/approval are verified.


**Local UAT harness note (2026-10-21):** `bin/serve.py` on port 8768 stalled twice on a Chrome full-page navigation (single-threaded server accepted one open request and queued others). The Playwright navigation timeout did not mean the browser tab ended. The same server command was restarted only after confirming the port did not answer; HTTP 200 and the existing signed-in page returned. See the latest run-log section. This is a local harness limitation, not a confirmed portal loader defect.


**Pause checkpoint file (2026-10-21):** see [`SOC_UAT_PROGRESS_CHECKPOINT_2026-10-21.md`](SOC_UAT_PROGRESS_CHECKPOINT_2026-10-21.md) for the current per-module status, M03 DOM inventory baseline, known gaps, environment state, and exact next actions. The UAT remains open; do not pass the M05 10% attempt.
