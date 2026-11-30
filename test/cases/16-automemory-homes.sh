# 16-automemory-homes.sh - where the rules live: init seeds both homes and a migration snapshots
# the runtime, automemory_add reaches a missing home, a relative or escaping registry path is
# refused, the indexes point only at real files, and the AGENTS mirror is opt-in.

echo "=== T26: init seeds Claude's external memory from the seed and records auto_memory.path ==="
SE="$BASE/seedext"
mk_proj "$SE" SeedExt >/dev/null
grep -q '"seed": "./AIDOCS/automemory"' "$SE/AIDOCS/_index.json" && pass "auto_memory.seed recorded (the shippable seed)" || fail "auto_memory.seed missing"
grep -qE '"path": ".+"' "$SE/AIDOCS/_index.json" && pass "auto_memory.path recorded (the external home)" || fail "auto_memory.path empty or missing"
[ -f "$SE/AIDOCS/automemory/feedback_code_comments.md" ] && pass "in-project seed kept (rides in the repo)" || fail "in-project seed missing"
SEDIR="$(ls -d "$BASE"/home/.claude/projects/*seedext*/memory 2>/dev/null | head -1)"
[ -n "$SEDIR" ] && [ -f "$SEDIR/feedback_code_comments.md" ] && pass "canonical rules seeded into Claude's external memory" || fail "external memory not seeded"
[ -f "$SEDIR/MEMORY.md" ] && pass "external memory index (MEMORY.md) seeded" || fail "external MEMORY.md not seeded"

echo "=== T27: migrate-archive snapshots the external memory (source of truth) into SETUP_ARCHIVE ==="
ME="$BASE/memext"
mk_proj "$ME" MemExt >/dev/null
MEDIR="$(ls -d "$BASE"/home/.claude/projects/*memext*/memory 2>/dev/null | head -1)"
printf 'a project-only external rule\n' > "$MEDIR/feedback_project_custom.md"
node "$ME/AIDOCS/tools/engine.mjs" migrate-archive --name MemExt >/dev/null 2>&1
SNAP="$ME/AIDOCS/MemExt_SETUP_ARCHIVE/external-automemory"
[ -f "$SNAP/feedback_project_custom.md" ] && pass "external custom rule snapshotted into the archive" || fail "external memory not snapshotted"
[ -f "$MEDIR/feedback_project_custom.md" ] && pass "external memory left in place (copy, not move - live global state)" || fail "external memory was moved/deleted"

echo "=== T45: automemory_add writes the runtime when the seed already carries the rule ==="
AM="$BASE/automemextonly"
AMENG="$(mk_proj "$AM" AmProj)"
AMSRC="$BASE/automemextonly-src"
mk_src "$AMSRC" >/dev/null 2>&1
AMRULE='---\nname: feedback-new-rule\ndescription: A brand-new canonical rule for the test.\nmetadata:\n  type: feedback\n---\n\nbody\n'
printf -- "$AMRULE" > "$AMSRC/AIDOCS/automemory/feedback_new_rule.md"
cat > "$AMSRC/AIDOCS/MANIFEST.json" <<'EOF'
{
  "operations": [
    { "name": "add_feedback_new_rule", "type": "automemory_add", "file": "feedback_new_rule.md" }
  ]
}
EOF
# The seed has the rule already, as after a manual add or a partial run. Only the runtime lacks it.
printf -- "$AMRULE" > "$AM/AIDOCS/automemory/feedback_new_rule.md"
AMEXT="$(ls -d "$BASE"/home/.claude/projects/*automemextonly*/memory 2>/dev/null | head -1)"
rm -f "$AMEXT/feedback_new_rule.md"
node "$AMENG" fetch-engine --from "$AMSRC" >/dev/null 2>&1
AMOUT="$(node "$AMENG" upgrade 2>&1)"; AMCC=$?
[ "$AMCC" = "0" ] && pass "automemory_add seed-present + external-missing succeeds" || fail "automemory_add failed (exit $AMCC): $AMOUT"
[ -f "$AMEXT/feedback_new_rule.md" ] && pass "external runtime got the new rule even though seed already existed" || fail "external runtime missing the new rule"
echo "$AMOUT" | grep -q "external runtime" && pass "report names external runtime as written" || fail "no external runtime in report"

echo "=== T28: the AGENTS mirror is OPT-IN. Default off, on when asked, dangling link always caught ==="
LG="$BASE/agentsmirror"
mk_proj "$LG" AgentsMirror >/dev/null
# Default (template AGENTS.md carries no rules inventory): the "no pointer" direction is
# silent, so a lean AGENTS.md does not fail once per rule file forever.
node "$LG/AIDOCS/tools/engine.mjs" doctor 2>&1 | grep -A1 "Auto-memory pointers" | grep -q "ok" && pass "mirror off by default: a lean AGENTS.md is clean" || fail "lean AGENTS.md still reports missing pointers"
# Opt in, and every rule file without a pointer is now reported.
reg_set "$LG" auto_memory '{"seed":"./AIDOCS/automemory","path":"","agents_mirror":true}'
node "$LG/AIDOCS/tools/engine.mjs" doctor 2>&1 | grep -q "has no AGENTS pointer" && pass "mirror opt-in: missing pointers are reported" || fail "agents_mirror:true did not activate the mirror check"
# The reverse direction is unconditional: a link to a rule file that does not exist is a
# real bug whether or not the mirror is in use.
reg_set "$LG" auto_memory '{"seed":"./AIDOCS/automemory","path":""}'
printf '\n- [Ghost](feedback_ghost_rule.md) - points at nothing.\n' >> "$LG/AGENTS.md"
node "$LG/AIDOCS/tools/engine.mjs" doctor 2>&1 | grep -q 'link "feedback_ghost_rule.md" has no rule file' && pass "dangling AGENTS link caught even with the mirror off" || fail "dangling link went unreported with the mirror off"

echo "=== T108: a relative auto_memory.path is REFUSED, never resolved against cwd ==="
# A stale or hand-edited relative value would otherwise write a project's memory into
# whatever directory the engine was launched from, which under --root is another repo.
RP="$BASE/relpath"
RPENG="$(mk_proj "$RP" RelPath)"
reg_set "$RP" auto_memory '{"seed":"./AIDOCS/automemory","path":".claude-memory"}'
SRC_RP="$BASE/relpath-src"
mk_src "$SRC_RP" --version 9.9.9 --empty-manifest >/dev/null 2>&1
mkdir -p "$RP/INSTALL"; cp -r "$SRC_RP" "$RP/INSTALL/engine"
RPOUT="$(cd "$BASE" && node "$RPENG" upgrade --root "$RP" 2>&1)"
echo "$RPOUT" | grep -q "refusing to guess" && pass "a relative auto_memory.path is refused with a warning" || fail "a relative auto_memory.path was silently resolved"
[ ! -d "$BASE/.claude-memory" ] && pass "nothing was written into the caller's cwd" || fail "the runtime mirror wrote into the CALLER's directory, not the project's"

echo "=== T133: an auto_memory.seed that escapes the project root is refused, since the registry is data ==="
ESC="$BASE/seedescape"
ESCENG="$(mk_proj "$ESC" SeedEscape)"
mkdir -p "$BASE/escape-target"
reg_set "$ESC" auto_memory '{"seed":"../escape-target","path":""}'
node "$ESCENG" sync-automemory 2>&1 | grep -q "escapes the project root" && pass "a seed outside the root is refused with its path named" || fail "a seed outside the root was synced"
[ -z "$(ls -A "$BASE/escape-target")" ] && pass "nothing was written outside the root" || fail "files were written outside the project root"

echo "=== T119: the reconciled index carries no pointer to the placeholder profile a project renamed ==="
PP="$BASE/profileptr"
PPENG="$(mk_proj "$PP" ProfilePtr)"
PPRT="$BASE/profileptr-runtime"; mkdir -p "$PPRT"
set_runtime "$PP" "$PPRT"
rm -f "$PP/AIDOCS/automemory/user_name.md"
printf -- '---\nname: user-profile-real\ndescription: real\n---\n\nREAL USER\n' > "$PP/AIDOCS/automemory/user_real.md"
cp "$PP/AIDOCS/automemory/user_real.md" "$PPRT/user_real.md"
printf -- '- [User profile](user_real.md) - the real one.\n' > "$PPRT/MEMORY.md"
grep -v "user_name.md" "$PP/AIDOCS/automemory/MEMORY.md" > "$PP/AIDOCS/automemory/MEMORY.tmp" && printf -- '- [User profile](user_real.md) - the real one.\n' >> "$PP/AIDOCS/automemory/MEMORY.tmp" && mv "$PP/AIDOCS/automemory/MEMORY.tmp" "$PP/AIDOCS/automemory/MEMORY.md"
SRC_PP="$BASE/profileptr-src"
mk_src "$SRC_PP" --version 9.9.9 --empty-manifest >/dev/null 2>&1
mkdir -p "$PP/INSTALL"; cp -r "$SRC_PP" "$PP/INSTALL/engine"
node "$PPENG" upgrade >/dev/null 2>&1
grep -q "user_name.md" "$PPRT/MEMORY.md" && fail "the RUNTIME index points at the placeholder profile the project renamed" || pass "runtime index carries no placeholder-profile pointer"
grep -q "user_name.md" "$PP/AIDOCS/automemory/MEMORY.md" && fail "the SEED index points at the placeholder profile" || pass "seed index carries no placeholder-profile pointer"
grep -q "user_real.md" "$PPRT/MEMORY.md" && pass "the project's own profile pointer survived" || fail "the project's profile pointer was lost"
grep -q "feedback_code_comments.md" "$PPRT/MEMORY.md" && pass "upstream rule pointers still arrive" || fail "upstream pointers did not arrive"
node "$PPENG" doctor 2>&1 | grep -q "rule index points at" && fail "doctor reports a dangling index pointer on the clean reconcile" || pass "doctor reads the reconciled index as clean"
FR="$BASE/freshidx"
FRENG="$(mk_proj "$FR" FreshIdx)"
grep -q "user_name.md" "$FR/AIDOCS/automemory/MEMORY.md" && pass "a fresh project keeps its placeholder-profile pointer (the file is there)" || fail "a fresh project lost its placeholder-profile pointer"

echo "=== T120: doctor reports a rule-index pointer to a missing file ==="
printf -- '- [Ghost](feedback_ghost_rule.md) - points at nothing.\n' >> "$FR/AIDOCS/automemory/MEMORY.md"
node "$FRENG" doctor 2>&1 | grep -q 'seed rule index points at "feedback_ghost_rule.md"' && pass "a dangling seed index pointer is reported" || fail "a dangling seed index pointer went undetected"
