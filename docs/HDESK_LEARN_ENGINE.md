# Help Desk Learn It engine: the data contract

Updated 2027-01-02 ("Flashcards": a link to another module's deck; checked against the engine source and `tests/hdesk-m12-practice-exams.test.js`). Earlier 2026-12-27 ("Load order": the deploy writes the `?v=` tags; checked against `bin/stamp-asset-tags.py`, `.github/workflows/pages.yml` and `tests/stamp-asset-tags.test.js`). Earlier 2026-12-27 (Module 1's page: the flashcard viewer and a page's `warm` question, see "Flashcards" and "Pages"; checked against the engine source, `tests/hdesk-flashcards.test.js` and `tests/hdesk-m01-lessons.test.js`). Earlier 2026-12-27 (the database half of the Prove It lock; checked against the migration and `supabase/tests/hdesk_prove_labs_gate.sql`). Earlier 2026-12-27 (the Prove It lock and the tasks-left box in Your Modules; checked against the engine source and `tests/hdesk-tasks-left-prove-lock.test.js`). Earlier 2026-12-17 (Module 4, merged after Module 8: `onPart` and a page title from an `h` block; `headingReadings` for Lesson 4.2, which has no "Reading N" heading because the capstone gate has no reading 1b; its readings' own What You'll Learn lines now sit on their heading blocks, so the old `learnOf` was removed). Earlier 2026-12-17 (Module 11, merged after Module 10: a `ul` or `ol` item may be a list of lines, one line each; its heading-block, caption and explorer changes use Module 9 and 10's mechanisms. Review fixes: Knowledge Check choices, answer lines and why lines show inline code and bold; one rule for a below-pass approval on Module Home and the Prove It screen. Module 10, merged after Module 9: "What You'll Learn" items, explorer names and cells, and Knowledge Check questions show inline code and bold; the explorer count drops its noun when `noun` is empty; a diagram's `caption` is optional. Module 9: a reading's own learn and comingUp on its heading block, multi-paragraph notes, markup in explorer and hub text). Earlier, 2026-12-16 (reading IDs, `placeVersions`, a check's resend without answers; Module 5: inline code, `comingUpOnLast`, `prove.pendingText`, shuffled checks). Code: `portal/it-support-learn-engine.js` and
`portal/it-support-learn-engine.css`. Tests: `tests/hdesk-learn-engine.test.js`
(an invented fixture module) and the Module 2 tests (`tests/hdesk-m02-*.test.js`).
How the 2026-12-17 changes were checked: read against the engine source, and
`bash bin/ci-check.sh` passed with the tests named above. How the 2026-12-26
changes were checked: read against the engine source, and `bash bin/ci-check.sh`
passed with `tests/hdesk-tasks-left-prove-lock.test.js` added.

The engine draws a Help Desk module's Learn It: Module Home, the lesson player,
the Knowledge Check screens, the Prove It instructions screen and the shared
interactive parts. A module keeps its own content, labs and lab handlers, and
registers once. Module 2 (`its-10`) is the first module on the engine.

This repo is public. Never put answer keys or Prove It content in this doc.

## Load order

In `portal/index.html`: `lab-runtime.js`, then `it-support-shared.js`, then
`it-support-learn-engine.js`, then the module's files. The engine CSS link goes
before the module CSS. Write every new tag as `?v=auto` and never edit it
again: the deploy writes the real tag (`bin/stamp-asset-tags.py`, 2026-12-27).

## Register a module

```js
const its10Learn = HdeskLearn.register({
  moduleKey: 'its-10', moduleNumber: 2, program: 'it-support',
  keepPrefix: 'its10-player-',  // saved-place key prefix (never rename it)
  lessons: ITS10_LESSONS,       // the filed lessons, unchanged
  player: ITS10_PLAYER,         // { <readingId>: [pages] }
  parts: ITS10_PARTS,           // the module's own parts, by name
  diagrams: { data, draw, words },
  steps: ITS10_STEPS,           // Module Home rows, in order
  objective: '…',               // the header's one line
  checks: { check: { data: ITS10_CHECK, saved: ['checkCompleted', 'checkCompletedAt', 'checkPicks'], passTenths: 7 } },
  prove: { labKey, prepLabKey, prepLabName: 'Lab 2.9', summary: '…', nextModule: 3 },  // 2026-12-28
  state: { id: 'its10-page-v1', load: its10Load, save: its10Save, get: () => its10State },
  // Optional: sources, gates, lock, sections, idPrefix (below).
});
itsReadingsRegister('its-10', () => its10Learn.user, () => its10Learn.refreshHome());
```

Then the module's page calls `its10Learn.view(user, program, { after })` and
its wiring calls `its10Learn.wire(onClick)`. `after` is HTML drawn under Module
Home (labs, practice, further reading). `onClick(event)` gets the clicks the
engine does not handle. `HdeskLearn.get(moduleKey)` returns the module object.

The module calls `itsReadingsRegister` itself, after `register`.

## The keys

### Required

| Key | What it is |
| --- | --- |
| `moduleKey` | The module key, for example `'its-10'`. Never rename it. |
| `moduleNumber` | The number students see. It builds the page address and lesson numbers. |
| `program` | The program slug, `'it-support'`. |
| `keepPrefix` | The prefix of the saved-place key in the browser. Sign Out clears it. |
| `lessons` | The filed lessons. Each reading starts at a block `{ h: 'Reading N · Title' }`. |
| `player` | Pages per lesson: `{ <lessonId>: [page, …] }`. A filed reading's ID is its number from the `Reading N` heading: digits, with at most one lowercase letter after them (`2`, `'2b'`; never `'2B'`). A `sources` lesson uses its `sources` key as its ID (`'start'`). |
| `steps` | Module Home rows (see Steps). |
| `state` | The module's saved state (see State). |

### Optional

| Key | What it is |
| --- | --- |
| `idPrefix` | The prefix of element IDs and history keys. Default: the module key without dashes (`its10`). |
| `objective` | The header's objective line. |
| `sections` | Step groups: `[{ id, title, icon, verb }]`. Default: Learn It, Practice It, Prove It. |
| `parts` | The module's own interactive parts: `{ name: (blocks, kit) => html }`. |
| `diagrams` | `{ data: { key: { title, caption } }, draw: { key: (layout) => svg }, words: (key) => text }`. `draw` is called with `'wide'` and `'narrow'`. |
| `checks` | Knowledge Checks (see Checks). |
| `prove` | The Prove It instructions screen (see Prove It). |
| `sources` | Lessons built from a whole filed lesson (see Sources). |
| `gates` | Page gates (see Gates). |
| `lock` | A module lock (see Lock). |
| `placeVersions` | `{ <lessonId>: n }`. Raise a lesson's number when its answer options move: saved picks are option positions, so older saved places for that lesson are dropped. |
| `comingUpOnLast` | `true` shows a filed lesson's `comingUp` only on the Done card of its last reading. Default: on every reading's Done card (Module 2). |
| `headingReadings` | `{ <readingId>: '<exact heading text>' }` (2026-12-17). A heading block `{ h }` with that exact text starts that reading, though it has no `Reading N` number (Module 4's Lesson 4.2, reading 1b; the capstone gate lists it since 2027-01-02). Students see `Lesson <step> · <heading>`. |
| `onPart` | `(key, value, ui) => void` (2026-12-17). Called after a `data-hdl-set` or `data-hdl-add` click records its pick, so a module can act on it (Module 4 saves its finished cloud card sort). |
| `flashcards` | The module's flashcard deck (2026-12-27, see Flashcards). |
| `newPages` | `{ <lessonId>: { before, text } }` (2026-12-30). A lesson marked done before the date `before` shows `text` on its row and under its title, because it has pages the student has not seen. |

A "Reading N" heading block may carry its own `learn` (the What You'll Learn list on that reading's first page) and `comingUp` (that reading's Done card). When present, they win over the filed lesson's (Module 11, 2026-12-17). Module 8 uses it too, for Lessons 8.3 and 8.4, which share one filed lesson; its old `learnFor` and `comingUpFor` were removed (2026-12-17). A diagram's `caption` is optional: with none, no caption line shows. `kit.explorer` draws labels and detail cells with inline `**bold**` and backtick markup; an empty noun shows "N of M explored".

Module 11 registers four checks (`security`, `escalation`, `measures`, `threats`); the two A+ Checks pass at 70% and keep the student's picks across a reload (2026-12-30, checked against `portal/it-support-module-09.js` and `tests/hdesk-m11-page.test.js`). The engine did not change.

## Pages

A page is `{ title, at, check?, more?, swap?, after?, parts? }`. (`parts`, added 2026-12-17 for Module 3: part names drawn after the page's blocks, for a page with `at: []`, such as Module 3's practice pages and Module 1's orientation check.)

- `title` or `h`: the page title. `h` is the index of an `h5` (or `h`) block in the reading, used as the title instead of showing in the page (2026-12-17: an `h` block works too). Leave that block's index out of `at`, or the heading shows twice (Module 4's Lesson 4.2 page 1: `h: 0, at: [1, 2, 3]`; 2026-12-17).
- `at`: the indexes of the reading's blocks on this page.
- `check`: one question `{ q, options: [[text, feedback], …], answer }`. `more` adds more questions. A page may have no questions.
- `swap: { <index>: 'partName' }` draws a part in place of that block. `after: { <index>: 'partName' }` draws a part after it.

A wrong pick shows its own feedback line. Feedback for a wrong pick never names
the right answer.

`warm` (2026-12-27) is one more question, in the same shape as `check`, drawn
above the page's blocks under "Warm-Up: From an Earlier Lesson". Use it for a
question from an earlier lesson. It works like a page check: Next waits for it,
it is not graded, and the saved place keeps its picks. It counts in the Done
card's "All N checks answered."

Page checks shuffle (2026-12-16). Each time a page opens, its questions and
each question's choices show in a new random order. The order stays while the
student retries a wrong pick on that page. Picks and saved places keep the
written question and choice numbers, so older saved places still restore.

Two readings in one filed lesson (Modules 9 and 10, 2026-12-17): put a reading's own
"What You'll Learn" and "Coming up" on its heading block,
`{ h: 'Reading 2 · …', learn: [...], comingUp: '…' }`. They win over the filed
lesson's. Without them, the filed lesson's `learn` shows on its first reading
only, and its `comingUp` shows on every reading, or only on the last one when
`comingUpOnLast` is true. A `learn` item takes `**bold**` and `` `code` ``. A note's `text` may be
one string or a list of paragraphs, and each paragraph takes inline code.

Blocks: `h`, `h5`, `p`, `ul`, `ol`, `note: { title, text }`,
`table: { caption, head, rows }`, `diagram: key` and `quote: [lines]` (a worked
example, 2026-12-30). In `p`, `ul`, `ol` and
table cells, `**text**` is emphasized and `` `text` `` is inline code. Page
questions, options and feedback lines show inline code too.

## Steps

A step is `{ num, section, icon, target, short, title }` plus one of:

- `reading: id`: a lesson in the player.
- `start: id`: a lesson from `sources`. It opens like a reading.
- `check: id`: a Knowledge Check screen.
- `labKey`: a lab or the Prove It. Its state comes from the lab attempts. An
  approval below the pass mark counts as returned, unless the lab takes an
  official grade (a Prove It rubric), whose approval is a pass. Module Home and
  the Prove It screen use this one rule, the module cards' rule
  (`helpDeskProveStates` in `portal/app.js`), 2026-12-17.

Students see `num` as the lesson number, also in the reading headings. No
step shows a time (2026-12-20): every Module Home shows the same progress
card. Every Prove It step's `short` and `title` are "Assessment Lab", and a
program check's `short` is "Knowledge Check" (2026-12-20).

The Module Home path is one row for up to 13 steps. With 14 or more it is two
rows of equal columns, each with its own section headings (2026-12-27, Module
5's 16 steps; checked by `tests/hdesk-m05-page.test.js`).

## State

- `state.id`: the case-state ID in `LabRuntime`. Never rename it.
- `state.load(user, options)`: loads and returns the state. Pass `options` on to `LabRuntime.loadCaseState`. Its `onResult` tells the engine when a resent save lands.
- `state.save(onResult)`: saves the state and calls `onResult(ok)`.
- `state.get()`: returns the loaded state.

After a reload, a pass that this browser saved but the server did not confirm
shows "Saving…". Then it shows Done, or Try Again if the resend fails. A check
with no `picksField` has no answers to show: its intro shows the status, and Try
Again sends the same pass again.

## Checks

`checks: { <id>: { data, saved, passTenths, isDone? } }`. One or more checks (Module 4 has five, 2026-12-28).

- `data`: `{ title, questions: [{ q, choices, answer, why, ifWrong }] }`. `ifWrong` has `null` on the right answer.
- `saved`: the fields the check writes, `[doneField, atField, picksField?]`. A list of these sets writes each set. The check is done when every set's done field is true, or when `isDone(state)` says so.
- `passTenths`: 7 means 70%. 10 means every answer right.
- A question may carry `topic` and `lesson` (2026-12-30). Its result then shows
  the topic and "Review Lesson N.M". A lesson that is a step of this module
  opens here; one from another module is a link to that module's page.

A lower retake never undoes a saved pass. A failed save keeps the results on
screen and goes back to the last saved values.

Checks shuffle (2026-12-16). Every attempt (Start, and every Retake) shows the
questions and each question's choices in a new random order. The order stays
fixed within the attempt and on its results, which list the questions as they
were shown. A saved pass reopened later shows its results in the written order.
Saved picks keep the written question and choice numbers, so older saves still
read correctly. Never write a choice that depends on its place ("All of the
above", "Both A and B"): name the choices in words.

The one random source is `HdeskLearn.random` (`Math.random` by default). Tests
replace it: a seeded function for the shuffle tests, or `() => 0.999999`
to keep the written order.

## Prove It

`prove: { labKey, prepLabKey, prepLabName, summary, nextModule, pendingText?, name?, needsAll?, facts? }`.
`name` (2026-12-30, "Capstone") replaces the words "Prove It" on the lock line,
the screen's heading, the status line and the start button. `facts` adds lines under the summary. `needsAll: true`
closes the step until every step before it is done, Learn It included; a failed
read of the lab attempts does not lift that lock.
The screen shows the summary and the steps to start. `pendingText`
is the status line before a submit (default: "…when you finish the queue.").
`nextModule` drives the "what opens next" line (updated 2026-12-26): while an
earlier module's Prove It is returned, it says the student must resubmit that
one first.

The Prove It lock (2026-12-26). The Prove It step opens only when every step
with `section: 'practice'` is done or submitted. The engine reads the module's
own steps, so a module that gains a lab needs no change here. Until then the
step is closed like a `lock` step: on Module Home, by link, by a saved place, by
a history entry and by Back. Its row and path node read "Locked" with "Finish
Lab N.x and Lab N.y to unlock your Prove It." (only the labs still open; three
or more take the serial comma). The path node shows a lock in its circle and
carries the line in its tooltip and screen-reader label. Up Next says so too,
whichever step is next (2026-12-27). Asking for the
closed Prove It shows that line on Module Home once, with a link to the first
open lab. These never lock: a Prove It already submitted, returned or passed;
staff (admins and instructors); a module with an admin override
(`remoteVerifiedModuleProgress[moduleKey]`). A `lock` (Module 1's Start Here)
speaks first.

The database half (2026-12-27, `20261227182503_hdesk_prove_labs_gate.sql`). The
page cannot close the simulator's own `?prove=` link, so a trigger on
`lab_attempts` refuses the Prove It (Modules 1 to 11) while a practice lab has no
submitted attempt. It reads the labs from `hdesk_capstone_gate_items`, not from
the module's steps: **a module that gains or loses a practice lab also needs its
row in that table changed**, or the database and the page will disagree. The
refusal carries the hint `prove_labs_left`; the simulator and the course page
show its message, which names the labs without numbers. `prepLabKey` and
`prepLabName` are no longer read: the old "Work Lab N.x, the guided lab,
first" line is gone (2026-12-26).

## Your Modules: the tasks-left box (2026-12-26)

Every module not passed shows a box under its status on hover (where the
device can hover), keyboard focus or a phone tap: "N Tasks to Complete:" ("1
Task" for one), then one chip per part with steps: "Learn It · N left", or a
green "Learn It · Done". A task left is a step not started or returned; a step
submitted and waiting for review is not. A locked row takes keyboard focus
(`tabindex="0"`); each row points at its box with `aria-describedby`. Escape
closes the box first, then the menu. On a phone the first tap on an open
module shows its box and a second tap follows the link. On a device that can
hover, the box floats over the rows below; when the open list has no room
below the row, it opens above the row instead (`is-up`, 2026-12-27).

- `module.tasksLeft(user)`: `[{ title, steps, left }]` per part. When the module
  isn't loaded for that student, it reads `HdeskLearn.savedCopy` and
  `HdeskLearn.savedReadings` (read only: no load, no save, no "opened" mark).
  A `sources` lesson's `isDone(saved, user)` then gets that copy, so it must
  read the state it is given (Module 1's Start Here does).
- Module 12 is on the engine (2026-12-30), so it counts like the others.
- A locked capstone row is a button (2026-12-30): it opens the list of every
  task left (`showCapstoneGateAlert` in `portal/app.js`), as the program card's
  "Open Capstone" button does.
- Tests: `tests/hdesk-tasks-left-prove-lock.test.js`.

## Sources

`sources: { <id>: { lesson, isDone, doneTitle?, doneText?, eyebrow?, heading?,
crumb?, noCount? } }`. The lesson is every block of `lessons[lesson]`. The
engine never saves it: `isDone(state, user)` says when it is done, from the
module's own saved state.

Added 2026-12-17 (Module 1's Start Here, which is not a numbered lesson):

- `eyebrow`, `heading` and `crumb` replace "Learn It · Lesson N", "N · Title" and the breadcrumb's last item.
- `noCount: true` leaves "All N checks answered." off the Done card.
- A step may set `circle: 'ri-…'`: the icon in its Module Home path circle (default: its `num`).
- A page with no blocks may set `parts: ['partName']` (see Lesson pages): the parts are drawn after the page's blocks. Such a page has no Check Your Understanding box. Module 1 used `body` until 2026-12-17; `parts` replaces it.
- In text, `[label](https://…)` and `[label](mailto:…)` are links (https opens in a new tab), and `[label](jump:id)` is a button that opens that Module Home item. No other address becomes a link.
- A check drawn inside a lesson page (a part) uses `module.checkBegin(id)` (starts one attempt), `module.checkSet(id, q, choice)` (records an answer), and `module.checkAction`. Results and saves redraw the open lesson page.

## Gates

`gates: { '<readingId>.<pageIndex>': (state, user, module) => boolean }`. Next
waits for the page's questions and its gate. When the module's own save changes
what a gate reads, call `module.refresh()`. Reaching a last page with no
questions saves the lesson.

## Lock

`lock: { isOpen: (state, user) => boolean, message, startStep }`. While
`isOpen` is false, every step but `startStep` is closed: on Module Home, by
link, by a saved place, by a history entry and by Back. Home shows the message
and a button to the start step. The lock reads saved state only. Admins and
instructors are never locked.

A module without `lock` still has the Prove It lock (see Prove It, 2026-12-26).
`module.locked(step)` covers both.

The lock closes the engine's steps only. Links the module draws itself (in
`after`, such as lab launch buttons) are not closed: the module must check
`module.locked(step)` for those.

## Flashcards

Added 2026-12-27. One viewer for every module. A module gives it a deck; the
engine draws it. Flashcards are optional study: no score, no completion, no
instructional minutes, no step, and nothing sent to the server.

To add a deck (Modules 2 to 12):

1. Put the deck in its own file, `portal/it-support-module-NN-cards.js`, and
   load it in `portal/index.html` before the module's page file.
2. Register it: `flashcards: ITSNN_CARDS`.
3. Place `${moduleLearn.flashcards()}` in the view's `after` HTML, just before
   Sources & Further Reading. `it-support-module-01.js` shows both lines.

Module Home then links to the section, and the module card shows
"1 Flashcard Deck" (`homeFacts(…).decks`).

```js
const ITS01_CARDS = {
  sets: [{ id: 's01', title: 'The Company and the Tiers', lesson: '1.1' }],
  cards: [{ id: 's01-1', set: 's01', lesson: '1.1', front: 'Endpoint', back: '…', exam: '…' }],
};
```

- `lesson` is the step number students see. The set picker groups sets under it
  and titles the group from the step.
- `exam` is optional: CompTIA's name when it differs from `front`. It shows as
  "On the Exam:" on the term side only.
- A card id is its set and number. Never change or reuse an id: the student's
  marks are kept under it.
- Keep a set to 10 cards or fewer. Mixed Review draws 10 from the whole deck.
- When a lesson fact changes, change its card in the same pull request.

What the student gets: a set picker with Mixed Review; Flip Card, Got It, Still
Learning, Shuffle, Swap Sides and Back to Sets; a count at the end and a re-run
of the Still Learning cards. Left and Right arrows move between cards while
focus is inside the deck. Only the side on screen is in the page.

Got It and Still Learning marks are kept in the browser, per student and module
(`LabRuntime`, `<idPrefix>-flashcards`). Sign Out removes them.

The deck is locked while the module's `lock` is closed. It is not locked by the
Prove It lock.

A link to another module's deck (2027-01-02, used by Module 12's Resources) is a
plain link to that module with `data-hdl-other-deck="<module number>"`. The
engine opens the module and moves focus to its `<idPrefix>-flashcards` section.

## Shared parts

A part gets `(blocks, kit)`. The kit has `text`, `table`, `blocks`, `ui`,
`seen`, `button`, `toggle`, `cards`, `explorer`, `finder`, `ticket`,
`sorter`, `walk`, and these:

- `pipeline(key, heading, steps, loop?)`: steps `{ name, detail }`. A click shows the detail. `loop: { from, label }` adds a note under one step.
- `verifyFlow(heading, nodes)`: nodes `{ title?, block | text, tone? }`, every word shown. `tone` is `'go'` or `'stop'`.
- `hub(key, heading, groups)`: groups `{ name, owns, row, col, hub?, label? }` on a three-column grid. One column on a phone. The detail reads "Owns: …"; `label` changes the word, and `label: ''` drops it. `owns` takes `**bold**` and `` `code` ``.
- `explorer(key, table, hint, noun, samples?)`: cells take `**bold**` and `` `code` `` (2026-12-17). An empty cell is left out of the detail.
- `checklist(key, heading, items)`: items the student ticks. `kit.ticked(key)` counts them, for a gate.
- `rowFinder(blocks, at, key, prompt, finds)` (2026-12-28, moved from Module 5): the tables `blocks[at]` with a button for each `[label, row's first cell]`. A click highlights that row. Count the clicks with `kit.seen(key)`.
- `pickLines(key, heading, lines)` (2026-12-28, moved from Module 5): lines answered one at a time, each with its own buttons, `[line, [choice, ...], right choice, why]`. A pick says Right or Not quite. The choices show in the order given, so don't list the right one first every time.
- `order(key, heading, lines, { after }?)` (2026-12-29, "Put in Order", Module 6): the student sorts `lines` with each tile's Move Up and Move Down buttons, then presses Check Order. Give `lines` in their right order; the kit shuffles them and never starts solved. A wrong order says how many lines are in the right place, never which. A right order locks the list and shows `after[i]` beside line `i`. A second use on one page needs its own `key`. It gates nothing.

Part memory lives only in the page. It is not saved.
