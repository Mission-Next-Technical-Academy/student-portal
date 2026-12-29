-- Prove It work-note check: six invisible characters count as a space, so the
-- server and the simulator's Practice check (ui/helpdesk.js,
-- hdNoteMissingParts) agree on notes that contain them.
--
-- What changes: only public.prove_note_missing, used by the note_parts check
-- in prove_check. Its first step now turns U+FEFF, U+0085 and U+001C to
-- U+001F into a space. Everything else is the body from
-- 20261119070547_prove_note_check_dash_labels.sql, unchanged: the same
-- signature, the same 8,000-character cut, the same label rule. One character
-- becomes one space, so the cut and the part boundaries do not move.
--
-- Why: JavaScript's \s counts U+FEFF as white space and Postgres's does not;
-- Postgres's \s (ICU, as on staging) counts U+0085 and U+001C to U+001F and
-- JavaScript's does not. A note with one of them between a label and its
-- colon, inside "Next action", or in the 8-character count got different
-- answers in Practice and in the Prove It recommendation. The browser makes
-- the same change in the same pull request. On staging (2026-12-19) these six
-- were the only space characters where the two engines differed; a database
-- with another locale provider may differ on others (for example U+00A0).
--
-- Recommendations already saved do not change: the note is checked when the
-- attempt is scored, at submit or on a staff rescore of an undecided attempt.
-- The automatic score is a staff-only recommendation; the instructor's
-- approval is the grade of record.
--
-- Rollback: run supabase/rollbacks/20261219065625_prove_note_check_invisible_chars_undo.sql
-- in the SQL Editor. It re-runs the body from 20261119070547 and the revoke
-- line. Nothing else depends on the new body.

create or replace function public.prove_note_missing(p_text text, p_parts text[])
returns text[]
language plpgsql
immutable
set search_path = public
as $$
declare
  v_labels constant jsonb := '{"reported":"Reported","tried":"Tried","checked":"Checked","done":"Done","result":"Result","next":"Next action"}';
  v_keys text[] := array(select k from unnest(p_parts) k where v_labels ? k);
  v_alt text;
  v_pattern text;
  -- JavaScript's \s counts U+FEFF, Postgres's counts U+0085 and U+001C-U+001F:
  -- a space first, here and in the browser, so both checks agree on them.
  v_text text := regexp_replace(left(coalesce(p_text, ''), 8000), '[\u001c-\u001f\u0085\ufeff]', ' ', 'g');
  v_marks text[][];
  v_pieces text[];
  v_found jsonb := '{}'::jsonb;
  v_key text;
  v_part text;
  n integer;
  i integer;
begin
  if coalesce(array_length(v_keys, 1), 0) = 0 then
    return '{}';
  end if;
  v_alt := (select string_agg(replace(v_labels->>k, ' ', '\s+'), '|') from unnest(v_keys) k);
  -- Group 1: the . ; or , before a dash/stop/line-break label (it stays with
  -- the part before); group 2: that label. Group 3: a label before a colon.
  -- The start of the note or of a line is a look-behind, so a label that ends
  -- in a line break leaves that line break for the next label. The colon form
  -- does not start at a line start when the label is followed by a line break
  -- (JavaScript takes the first form there; Postgres would take the longer).
  v_pattern := '(?:^|(?<=\n)|([.;,]))[ \t]*(' || v_alt || ')[ \t]*(?:[-\u2013\u2014.]|\r?\n)'
    || '|(?:(?<=[^\n])(?<![A-Za-z0-9_])|(?:^|(?<=\n))(?!(?:' || v_alt || ')[ \t]*\r?\n))(' || v_alt || ')\s*:';
  v_marks := array(select array[coalesce(m[1], ''), lower(regexp_replace(coalesce(m[2], m[3]), '\s+', ' ', 'g'))]
                   from regexp_matches(v_text, v_pattern, 'gi') m);
  v_pieces := regexp_split_to_array(v_text, v_pattern, 'i');
  n := coalesce(array_length(v_marks, 1), 0);
  for i in 1 .. n loop
    select k into v_key from unnest(v_keys) k where lower(v_labels->>k) = v_marks[i][2] limit 1;
    v_part := coalesce(v_pieces[i + 1], '') || case when i < n then v_marks[i + 1][1] else '' end;
    if v_key is not null then
      v_found := jsonb_set(v_found, array[v_key], to_jsonb(coalesce(v_found->>v_key, '') || v_part));
    end if;
  end loop;
  return array(
    select v_labels->>k from unnest(v_keys) k
    where length(regexp_replace(coalesce(v_found->>k, ''), '\s', '', 'g')) < 8
  );
end;
$$;


-- The engine helper is not part of the API (create or replace keeps the
-- existing grants; repeated here so the rule is visible in this file).
revoke all on function public.prove_note_missing(text, text[]) from public, anon, authenticated;
