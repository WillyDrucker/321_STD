# 16-automemory-homes.sh - where the rules live: init seeds both homes and a migration snapshots
# the runtime, automemory_add reaches a missing home, a bad registry path is refused, the indexes
# point only at real files, the settle reads line endings and git's stamps right, and the AGENTS
# mirror is opt-in and kept in step by the sync.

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

echo "=== T174: two bodies that differ only in line endings are one body to the settle ==="
LE="$BASE/lineEnds"
LEENG="$(mk_proj "$LE" LineEnds)"
LERT="$BASE/lineEnds-runtime"; mkdir -p "$LERT"
set_runtime "$LE" "$LERT"
mk_src "$BASE/lineEnds-src" --version 9.9.9 --empty-manifest >/dev/null 2>&1
mkdir -p "$LE/INSTALL"; cp -r "$BASE/lineEnds-src" "$LE/INSTALL/engine"
NR=AIDOCS/automemory/feedback_naming.md
cp "$LE/INSTALL/engine/$NR" "$LERT/feedback_naming.md"
sed 's/$/\r/' "$LE/INSTALL/engine/$NR" > "$LE/$NR" # the seed as a CRLF checkout writes it, newer
touch -d "2020-01-01 00:00:00" "$LE/INSTALL/engine/$NR" "$LERT/feedback_naming.md"
LEOUT="$(node "$LEENG" upgrade 2>&1)"
echo "$LEOUT" | grep -q "kept this project's newer" && fail "a CRLF copy of upstream's body read as a project edit (output: $LEOUT)" || pass "a body differing only in line endings is no project edit"
node -e 'process.exit(require("fs").readFileSync(process.argv[1], "utf8").includes("\r") ? 0 : 1)' "$LERT/feedback_naming.md" && fail "the settle wrote CRs into the LF runtime" || pass "the runtime keeps its LF endings"

echo "=== T175: a seed rule git rewrote reads at its last commit, so a newer upstream body still wins ==="
GA="$BASE/gitAge"
GAENG="$(mk_proj "$GA" GitAge)"
reg_set "$GA" auto_memory '{"seed":"./AIDOCS/automemory","path":""}'
printf '\nAN OLDER UPSTREAM LINE\n' >> "$GA/$NR"
GIT_COMMITTER_DATE="2020-01-01T00:00:00Z" GIT_AUTHOR_DATE="2020-01-01T00:00:00Z" git_baseline "$GA"
mk_src "$BASE/gitAge-src" --version 9.9.9 --empty-manifest >/dev/null 2>&1
mkdir -p "$GA/INSTALL"; cp -r "$BASE/gitAge-src" "$GA/INSTALL/engine"
touch -d "2021-01-01 00:00:00" "$GA/INSTALL/engine/$NR"
touch "$GA/$NR" # a checkout stamps the unchanged file with its own time
GAOUT="$(node "$GAENG" upgrade --dry-run 2>&1)"
echo "$GAOUT" | grep -q "kept this project's newer.*feedback_naming" && fail "a checkout's file time outranked a newer upstream body (output: $GAOUT)" || pass "a clean seed rule reads at its last commit"
echo "$GAOUT" | grep -q "upstream rule(s) refreshed in the seed" && pass "the newer upstream body refreshes the seed" || fail "the newer upstream body did not refresh the seed (output: $GAOUT)"

echo "=== T176: with the AGENTS mirror on, the sync adds a new rule's pointer and drops a gone one ==="
MR="$BASE/mirrorSync"
MRENG="$(mk_proj "$MR" MirrorSync)"
reg_set "$MR" auto_memory '{"seed":"./AIDOCS/automemory","path":"","agents_mirror":true}'
{ printf '\n## Hard rules\n\n'; grep '^- ' "$MR/AIDOCS/automemory/MEMORY.md" | grep -v "feedback_naming.md"; printf -- '- [Ghost](feedback_ghost_rule.md) - gone upstream.\n\nAfter the mirror.\n'; } >> "$MR/AGENTS.md"
MROUT="$(node "$MRENG" sync-automemory 2>&1)"
echo "$MROUT" | grep -q "the AGENTS mirror gained 1 pointer(s) and dropped 1" && pass "the sync reports the mirror's change" || fail "no mirror report (output: $MROUT)"
grep -q "](feedback_naming.md)" "$MR/AGENTS.md" && pass "the new rule's pointer joined the mirror" || fail "the new rule's pointer is missing"
grep -q "feedback_ghost_rule.md" "$MR/AGENTS.md" && fail "the gone rule's pointer stayed" || pass "the gone rule's pointer left"
tail -1 "$MR/AGENTS.md" | grep -q "After the mirror." && pass "the text after the mirror stays in place" || fail "the text after the mirror moved"
node "$MRENG" doctor 2>&1 | grep -q "has no AGENTS pointer\|has no rule file" && fail "doctor still reads the mirror out of step" || pass "doctor reads the mirror as complete"

echo "=== T179: the index reconcile works in place: a title, a note and headings stay, lines update where they stand ==="
IX="$BASE/indexInPlace"
IXENG="$(mk_proj "$IX" IndexInPlace)"
IXRT="$BASE/indexInPlace-runtime"; mkdir -p "$IXRT"
set_runtime "$IX" "$IXRT"
mk_src "$BASE/indexInPlace-src" --version 9.9.9 --empty-manifest >/dev/null 2>&1
mkdir -p "$IX/INSTALL"; cp -r "$BASE/indexInPlace-src" "$IX/INSTALL/engine"
for r in feedback_code_comments feedback_lean_docs feedback_loop_arming; do cp "$IX/INSTALL/engine/AIDOCS/automemory/$r.md" "$IXRT/"; done
printf -- '---\nname: project-mine\ndescription: ours\n---\n\nOURS\n' > "$IXRT/project_mine.md"
# One upstream rule filed among the project's own, as a project may, must not pull new ones there.
printf -- '# Memory Index\n\nKeep these lean.\n\n## Shared\n\n- [Code comments](feedback_code_comments.md) - AN OLD HOOK.\n- [Lean docs](feedback_lean_docs.md) - lean.\n\n## Ours\n\n- [Mine](project_mine.md) - our own rule.\n- [Loop arming](feedback_loop_arming.md) - filed here by us.\n' > "$IXRT/MEMORY.md"
node "$IXENG" upgrade >/dev/null 2>&1
IXLOST=""
for kept in "# Memory Index" "Keep these lean." "## Shared" "## Ours" "our own rule."; do grep -qF "$kept" "$IXRT/MEMORY.md" || IXLOST="$IXLOST [$kept]"; done
[ -z "$IXLOST" ] && pass "the title, the note, both headings and the project's line stay" || fail "the reconcile dropped:$IXLOST"
grep -q "AN OLD HOOK" "$IXRT/MEMORY.md" && fail "a shipped rule's line kept its stale words" || pass "a shipped rule's line takes upstream's words"
IXNEW="$(grep -n "feedback_naming.md" "$IXRT/MEMORY.md" | cut -d: -f1)"; IXOURS="$(grep -n "^## Ours" "$IXRT/MEMORY.md" | cut -d: -f1)"
[ -n "$IXNEW" ] && [ "$IXNEW" -lt "$IXOURS" ] && pass "a new shipped pointer joins the shipped ones, above the project's heading" || fail "the new shipped pointer landed at line '$IXNEW', heading at '$IXOURS'"

echo "=== T180: a rule whose project body won keeps its winning home's index line in both homes ==="
KH="$BASE/keptHook"
KHENG="$(mk_proj "$KH" KeptHook)"
KHRT="$BASE/keptHook-runtime"; mkdir -p "$KHRT"
set_runtime "$KH" "$KHRT"
mk_src "$BASE/keptHook-src" --version 9.9.9 --empty-manifest >/dev/null 2>&1
mkdir -p "$KH/INSTALL"; cp -r "$BASE/keptHook-src" "$KH/INSTALL/engine"
touch -d "2020-01-01 00:00:00" "$KH/INSTALL/engine/$NR"
{ cat "$KH/INSTALL/engine/$NR"; printf '\nOUR NEWER LINE\n'; } > "$KHRT/feedback_naming.md"
grep -v "feedback_naming.md" "$KH/AIDOCS/automemory/MEMORY.md" > "$KHRT/MEMORY.md"
printf -- '- [Naming](feedback_naming.md) - OUR OWN HOOK.\n' >> "$KHRT/MEMORY.md"
KHOUT="$(node "$KHENG" upgrade 2>&1)"
echo "$KHOUT" | grep -q "kept this project's newer feedback_naming.md" && pass "the runtime's newer body is kept" || fail "the newer runtime body was not kept (output: $KHOUT)"
grep -q "OUR OWN HOOK" "$KHRT/MEMORY.md" && pass "the runtime index keeps the project's own line" || fail "the runtime index lost the project's line"
grep -q "OUR OWN HOOK" "$KH/AIDOCS/automemory/MEMORY.md" && pass "the seed index takes the winning home's line" || fail "the seed index kept upstream's line for a rule the project won"

echo "=== T182: a project's own sync on demand lends the seed index's words to no runtime line ==="
# After an upgrade removes the fetched engine, the seed index is no upstream, so the runtime's
# own line for the profile stays, and doctor reads the homes as in step.
OD="$BASE/onDemandIndex"
ODENG="$(mk_proj "$OD" OnDemandIndex)"
ODRT="$BASE/onDemandIndex-runtime"; mkdir -p "$ODRT"
set_runtime "$OD" "$ODRT"
printf -- '---\nname: user-x\ndescription: me\n---\n\nME\n' | tee "$OD/AIDOCS/automemory/user_x.md" > "$ODRT/user_x.md"
printf -- '- [User profile](user_x.md) - THE SEED LINE.\n' >> "$OD/AIDOCS/automemory/MEMORY.md"
node "$ODENG" sync-automemory >/dev/null 2>&1
grep -v "user_x.md" "$ODRT/MEMORY.md" > "$ODRT/MEMORY.tmp"; printf -- '- [Me](user_x.md) - THE RUNTIME LINE.\n' >> "$ODRT/MEMORY.tmp"; mv "$ODRT/MEMORY.tmp" "$ODRT/MEMORY.md"
node "$ODENG" sync-automemory >/dev/null 2>&1
grep -q "THE RUNTIME LINE" "$ODRT/MEMORY.md" && pass "the runtime keeps its own line for a project entry" || fail "the seed index's words replaced the runtime's line"
node "$ODENG" sync-automemory --dry-run 2>&1 | grep -q "already in step" && pass "a second sync on demand has nothing left to do" || fail "the sync on demand is not idempotent"

echo "=== T186: doctor names the index lines a dry sync would reword before it suggests the sync ==="
# With a fetched engine present, upstream's index lends its words, so a runtime line worded its
# own way would change. The advice names that line and asks for a read first.
RW="$BASE/rewordGuard"
RWENG="$(mk_proj "$RW" RewordGuard)"
RWRT="$BASE/rewordGuard-runtime"; mkdir -p "$RWRT"
set_runtime "$RW" "$RWRT"
node "$RWENG" sync-automemory >/dev/null 2>&1
grep -v "(feedback_naming.md)" "$RWRT/MEMORY.md" > "$RWRT/MEMORY.tmp"; printf -- '- [Naming](feedback_naming.md) - THE RUNTIME WORDS.\n' >> "$RWRT/MEMORY.tmp"; mv "$RWRT/MEMORY.tmp" "$RWRT/MEMORY.md"
mk_src "$RW/INSTALL/engine" >/dev/null 2>&1
RWOUT="$(node "$RWENG" doctor 2>&1)"
echo "$RWOUT" | grep -q "index line(s) reworded: the runtime's feedback_naming.md" && pass "the advisory names the runtime line the sync would reword" || fail "the advisory did not name the reworded line (output: $RWOUT)"
echo "$RWOUT" | grep -q "read those lines before you run" && pass "the advice asks for a read before the sync" || fail "the advice still says to run the sync plainly"
grep -q "THE RUNTIME WORDS" "$RWRT/MEMORY.md" && pass "doctor's dry sync wrote nothing" || fail "doctor rewrote the runtime index"
