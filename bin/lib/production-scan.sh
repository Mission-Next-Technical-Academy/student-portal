# Production-reference scan, shared by bin/dev.sh and bin/ci-check.sh.
# Sourced, not executed.
#
# production_ref_hits <root> <ref>
#   Prints, one per line, every file under <root>/portal and <root>/ui that
#   contains <ref>, except <root>/portal/supabase-config.js (the one file
#   allowed to name production; the launcher swaps it for staging locally).
#   Prints nothing when the tree is clean. Always returns 0.
production_ref_hits() {
  local root="$1" ref="$2"
  grep -rIl "$ref" "$root/portal" "$root/ui" 2>/dev/null \
    | grep -Fvx -- "$root/portal/supabase-config.js" || true
}
