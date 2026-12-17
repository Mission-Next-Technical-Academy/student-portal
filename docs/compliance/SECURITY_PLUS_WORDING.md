# CompTIA Security+ wording (TD-001)

**Status:** TD-001 approved wording per Alex, 2026-12-17. Follow-up to PR #83.
**Applies to:** every learner-facing or reviewer-facing mention of CompTIA Security+ (portal UI, module reference lists, specs, README).
**Consistent with:** `docs/specs/CURRICULUM_ALIGNMENT_ARCHITECTURE.md` and `docs/FORM301_CHECKLIST_ALIGNMENT_REVIEW.md` (item 6): Security+ alignment is secondary only, never defines or authorizes a syllabus item, Mission Next is independent of CompTIA, and Security+ is not required for completion. `securityPlusTags` stay empty until a curriculum reviewer supplies a crosswalk.

## CompTIA guidance captured

Primary source: https://www.comptia.org/en-us/legal/trademarks/ ("Using CompTIA Trademarks"), read 2026-12-17.

| Topic | CompTIA text |
|---|---|
| Ownership | "CompTIA and CompTIA's certification program names and logos are CompTIA's registered trademarks." |
| Full name | "The name of any CompTIA certification must not be without the word "CompTIA"." (example: "CompTIA A+ certified, NOT A+ certified") |
| Notice symbols | Notice requirements include "affixing SM, TM, or ® adjacent to all Marks in any and all uses thereof." |
| Altering the mark | Adding any other words to a Mark requires CompTIA's prior written consent. |
| Affiliation | "DON'T make statements suggesting that you are affiliated with or endorsed by CompTIA or its products or services." |
| Course naming | "DON'T name your training course: "CompTIA A+ Certification"." (same rule applies to Security+) |
| Alignment claims | Permitted example form: "This training program is aligned with the objectives validated by CompTIA [certification name]." Also permitted: "We create our own training materials and courses to help students prepare for the CompTIA A+ certification." |
| Misleading use | "DON'T make misleading or untrue statements with the Trademarks." / "DON'T name or promote your product using the Trademarks in a misleading way." |
| Third-party products | "You may not use CompTIA's trademarks to promote any products or services not created by CompTIA." |

Exam version: https://www.comptia.org/en-us/certifications/security/ names "Security+ V8 (New Version)"; V7 (exam code SY0-701) retires 2027-06-11 (English) and 2027-08-13 (Spanish, Japanese, Portuguese, Thai) per https://www.comptia.org/en-us/certifications/security/v7/. The V8 exam code was not published on the pages read; do not state one. The trademarks page does not prescribe an attribution sentence and does not address "adjective use"; the attribution line below is the standard form and the noun-after-name pattern follows CompTIA's own examples ("CompTIA Security+ certification").

Caveat: the trademarks page requires a mark symbol and treats non-licensed use narrowly. This wording is a good-faith alignment with the public page, not legal advice. Raise any CompTIA licensing question with compliance.

## Approved wording

**Mark form.** "CompTIA Security+" with the full name, always followed by a noun ("CompTIA Security+ certification", "CompTIA Security+ exam objectives"). Never bare "Security+" in titles or headings. Put the (R) symbol on the most prominent use per page/screen where space allows: "CompTIA Security+®".

**Canonical short note (UI, reference lists):**
> Supplementary public reference only. Not an approval, affiliation, endorsement, or pass guarantee. Mission Next is independent of CompTIA.

**Canonical long note (program page, `portal/app.js`):**
> Some SOC concepts may overlap with CompTIA Security+ certification objectives. Any future crosswalk is secondary metadata only and does not define this syllabus. Mission Next is independent of CompTIA and is not affiliated with, endorsed by, or authorized by CompTIA. CompTIA Security+ certification is not required for program completion.

**Trademark attribution line:**
> CompTIA and CompTIA Security+ are registered trademarks of CompTIA, Inc.

**Exam code.** Mention SY0-701 only where a specific objective/domain is cited, written "CompTIA Security+ (SY0-701)", and re-check against comptia.org before the 2027-06-11 retirement. Prefer "CompTIA Security+ exam objectives" when no domain number is needed.

## Do / Don't

Do
- Use "CompTIA Security+" in full, then a noun.
- Say "secondary", "supplementary", "public reference", "developer draft pending review" for crosswalks.
- Say Mission Next is independent of CompTIA and Security+ is not required.
- Link to comptia.org pages as references only.

Don't
- Write bare "Security+" in a title, heading, or link label.
- Imply affiliation, endorsement, authorization, partnership, approval, or a pass guarantee.
- Name a course or module "CompTIA Security+ ..." or use CompTIA logos.
- Add words to the mark (e.g. "Security+ Prep(TM)").
- Claim a lesson is "required by" or "authorized by" Security+, or that content "covers" the exam.
- Cite a V8 exam code that CompTIA has not published on its site.

## Sources
- https://www.comptia.org/en-us/legal/trademarks/
- https://www.comptia.org/en-us/certifications/security/
- https://www.comptia.org/en-us/certifications/security/v7/
- https://www.comptia.org/en-us/resources/test-policies/comptia-candidate-agreement/
