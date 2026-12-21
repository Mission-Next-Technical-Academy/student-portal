#!/usr/bin/env bash
# Fails when a migration creates a table or view in the public schema and no
# migration grants it or revokes all on it. Supabase no longer exposes new
# tables and views to the API roles by itself (supabase/config.toml), so a
# table with RLS and policies but no grant gives "permission denied" in the
# portal. A `revoke all` counts too: that is the explicit choice to keep a
# table private (for example the *_gate_backup tables). Read-only: it only
# reads the migration files.
#
# Usage: bin/ci/check-table-grants.sh [<migrations folder>]
#   Default: supabase/migrations in this checkout.
# Exit 0: every table and view has one. Exit 1: one has not, or no migration
# was found (an empty folder must never look like a pass).
set -euo pipefail

dir="${1:-$(cd "$(dirname "$0")/../.." && pwd)/supabase/migrations}"

node - "$dir" <<'JS'
const fs = require('node:fs');
const path = require('node:path');

const dir = process.argv[2];
const files = fs.existsSync(dir)
  ? fs.readdirSync(dir).filter((name) => name.endsWith('.sql')).sort()
  : [];
if (files.length === 0) {
  console.error(`Table grants could not be checked: no .sql migration in ${dir}.`);
  process.exit(1);
}

// "public.name", "name" or a quoted form; null for another schema.
const publicName = (ref) => {
  const parts = ref.replace(/"/g, '').trim().toLowerCase().split('.');
  if (parts.length === 1) return parts[0];
  return parts.length === 2 && parts[0] === 'public' ? parts[1] : null;
};

const created = new Map(); // name -> first migration that creates it
const covered = new Set();
const CREATE = /\bcreate\s+(?:or\s+replace\s+)?(?:unlogged\s+)?(?:materialized\s+)?(?:table|view)\s+(?:if\s+not\s+exists\s+)?([a-z0-9_."]+)/gi;
const DROP = /^drop\s+(?:materialized\s+)?(?:table|view)\s+(?:if\s+exists\s+)?(.+?)(?:\s+(?:cascade|restrict))?$/;
const GRANT = /^(grant|revoke)\s+(.+?)\s+on\s+(?:table\s+)?(.+?)\s+(?:to|from)\s/;

for (const file of files) {
  const sql = fs.readFileSync(path.join(dir, file), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ')
    // Function bodies run later, not as this migration's DDL.
    .replace(/\$([a-z_]*)\$[\s\S]*?\$\1\$/gi, ' ');
  for (const statement of sql.split(';')) {
    const text = statement.replace(/\s+/g, ' ').trim().toLowerCase();
    for (const match of text.matchAll(CREATE)) {
      const name = publicName(match[1]);
      if (name && !created.has(name)) created.set(name, file);
    }
    // A dropped table or view needs no grant, and loses the grants it had:
    // if it is created again, it needs a new grant.
    const drop = DROP.exec(text);
    if (drop) {
      for (const ref of drop[1].split(',')) {
        created.delete(publicName(ref));
        covered.delete(publicName(ref));
      }
      continue;
    }
    const grant = GRANT.exec(text);
    if (!grant) continue;
    const [, verb, privileges, targets] = grant;
    if (/^(function|procedure|routine|schema|sequence|all|type|domain|large|foreign)\s/.test(targets)) continue;
    if (verb === 'revoke' && !/^all( privileges)?$/.test(privileges)) continue;
    for (const ref of targets.split(',')) {
      const name = publicName(ref);
      if (name) covered.add(name);
    }
  }
}

const missing = [...created].filter(([name]) => !covered.has(name));
for (const [name, file] of missing) {
  console.log(`public.${name} is created in ${path.join(dir, file)}, but no migration grants it (grant ... on public.${name} to authenticated) or revokes all on it.`);
}
if (missing.length) {
  console.log('Table grants check failed. New tables and views get no API access by themselves: add the grant the portal needs, or `revoke all on public.<name> from public, anon, authenticated;` for a private table.');
  process.exit(1);
}
console.log(`Table grants OK: ${created.size} public tables and views, each with a grant or a revoke all.`);
JS
