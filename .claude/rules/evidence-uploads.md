---
paths:
  - "portal/it-support-shared.js"
  - "portal/app.js"
  - "supabase/migrations/*evidence*"
  - "supabase/migrations/*storage*"
---

# Evidence uploads and Storage (media)

Updated 2027-01-01 (files upload when picked, as a draft; no policy changed). Design: header of `supabase/migrations/20261015120000_lab_evidence_storage.sql`.
The portal has no SCORM packages; this is the only media path.

- Store lab evidence only in the private `lab-evidence` bucket.
- Use the path `<track_code>/<user_id>/<module_key>/<lab_key>/<attempt_id>/<field>.<ext>`.
- Upload a file when the student picks it, into a draft folder whose id becomes the attempt id at Submit.
- Save the draft id and each file's path in the lab's `case_state`, so every device shows the draft.
- Students upload only into their own folder, while enrolled, with a valid site session.
- Never allow uploads or swaps after the attempt row exists.
- Never allow updates to stored evidence objects. Replace a draft file with delete, then add.
- Let only admins and the course's assigned instructor read evidence, and only after the attempt row exists.
- Submit uploads nothing: it checks Storage holds every file, then inserts the attempt row with the draft folder's id.
- Turn a tile's picker off while its file is saving or being removed, and while the lab is submitting.
- If the attempt write fails, keep the draft files so the student can submit again.
- Show a failed upload on its tile with Try Again, and list it in the Sign Out box.
- Never keep file bytes in browser storage; keep only name, size, type, time and path.
- Never make a bucket public.
