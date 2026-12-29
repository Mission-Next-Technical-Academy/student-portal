-- Undo for supabase/migrations/20261219065625_prove_note_check_invisible_chars.sql.
-- Not a migration: nothing runs this folder. A person runs it by hand in the
-- SQL Editor (staging or production) only to take that migration back.
--
-- What it does: puts back public.prove_note_missing exactly as
-- 20261119070547_prove_note_check_dash_labels.sql defined it (no step that
-- turns U+FEFF, U+0085 and U+001C to U+001F into a space), and repeats the
-- revoke line. Same signature, so grants are kept.
--
-- After it, also take back the browser side (ui/helpdesk.js,
-- hdNoteMissingParts) or the two checks disagree again on those characters.
-- Recommendations saved in between stay as they are.

begin;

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
  v_text text := left(coalesce(p_text, ''), 8000);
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

revoke all on function public.prove_note_missing(text, text[]) from public, anon, authenticated;

commit;
