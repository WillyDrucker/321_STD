# 01-install.sh - a fresh install: the engine's command surface, init's guards, names, and
# scaffold, the .gitignore tier each privacy mode writes and its runtime flips, doctor's drift
# check between the two, and fetch-engine recreating INSTALL/ after a graduation.

echo "=== T162: an unknown command exits 2 and lists the commands, and help names every one ==="
UCOUT="$(node "$RENG" no-such-command 2>&1)"; UCCC=$?
[ "$UCCC" = "2" ] && pass "an unknown command exits 2" || fail "an unknown command exit was $UCCC (expected 2)"
UCLIST="$(echo "$UCOUT" | sed -n 's/^Unknown command: no-such-command\. Commands: //p')"
echo "$UCLIST" | grep -q "sync-skills" && pass "the refusal lists the commands" || fail "the refusal lists no commands (output: $UCOUT)"
HELPOUT="$(node "$RENG" help 2>&1)"; HMISS=""
for c in $UCLIST; do echo "$HELPOUT" | grep -qE "^  $c( |$)" || HMISS="$HMISS $c"; done
[ -n "$UCLIST" ] && [ -z "$HMISS" ] && pass "help names every command the engine dispatches" || fail "help omits:$HMISS"

echo "=== T14: init --privacy generates a tier-aware .gitignore (public gates, private tracks) ==="
PUB="$BASE/pub"; PRIV="$BASE/priv"
mk_proj "$PUB" PubProj --privacy public >/dev/null
mk_proj "$PRIV" PrivProj --privacy private >/dev/null
grep -q '"privacy": "public"' "$PUB/AIDOCS/_index.json" && pass "public install records privacy public" || fail "public privacy not recorded"
grep -q 'Privacy gate (public) - BEGIN' "$PUB/.gitignore" && pass "public .gitignore carries the gate" || fail "public .gitignore missing the gate"
grep -q 'AIDOCS/automemory/\*' "$PUB/.gitignore" && pass "public gates auto-memory" || fail "public does not gate auto-memory"
grep -q 'AIDOCS/\*_ARCHIVE\.md' "$PUB/.gitignore" && pass "public gates pruned <doc>_ARCHIVE.md" || fail "public does not gate the pruned archive files"
grep -qE '^AIDOCS/ENV/\*$' "$PUB/.gitignore" && pass "public gates ENV docs" || fail "public does not gate ENV docs"
[ -f "$PUB/AIDOCS/automemory/.gitkeep" ] && pass "public lays automemory/.gitkeep skeleton" || fail "no automemory/.gitkeep on public"
grep -q '"privacy": "private"' "$PRIV/AIDOCS/_index.json" && pass "private install records privacy private" || fail "private privacy not recorded"
grep -q 'Privacy gate (public) - BEGIN' "$PRIV/.gitignore" && fail "private .gitignore wrongly carries the gate" || pass "private .gitignore has no gate"
grep -qE '^TEMP/$' "$PRIV/.gitignore" && pass "private still ignores TEMP (Tier C)" || fail "private dropped the Tier C TEMP ignore"
grep -qE '/WDDOCS/RELEASES/\*' "$PRIV/.gitignore" && pass "private keeps RELEASES always-local" || fail "private dropped the always-local RELEASES ignore"
grep -qE '^AIDOCS/ENV/\*$' "$PRIV/.gitignore" && fail "private ignores its ENV docs" || pass "private tracks its ENV docs (Tier B)"
grep -qF 'AIDOCS/ENV/*_ENV_CODE.md' "$PRIV/.gitignore" && pass "private still keeps the code page ENV doc local" || fail "private dropped the code page ENV doc ignore"
# The pruned-archive rule ignores contents, not the folder, so the setup archive's skeleton
# .gitkeep (re-included one line later) stays publishable. A folder rule would swallow it.
git -C "$PUB" init -q
git -C "$PUB" check-ignore -q --no-index AIDOCS/PubProj_SETUP_ARCHIVE/.gitkeep && fail "the public gate swallows the setup archive's .gitkeep (folder rule, not contents)" || pass "the setup archive's .gitkeep publishes under the public gate"
git -C "$PUB" check-ignore -q --no-index AIDOCS/PubProj_SESSION_ARCHIVE/20260101-0000_PubProj_SESSION.md && pass "a pruned archive file is gated public" || fail "a pruned archive file is not gated"

echo "=== T14b: init with no --privacy defaults to private ==="
DEF="$BASE/def"
mk_proj "$DEF" DefProj >/dev/null
grep -q '"privacy": "private"' "$DEF/AIDOCS/_index.json" && pass "no-flag install defaults private" || fail "default privacy is not private"

echo "=== T15: privacy --set flips the gate, preserves custom ignores, updates the registry ==="
printf '\nCUSTOM_USER_IGNORE/\n' >> "$PRIV/.gitignore"
node "$PRIV/AIDOCS/tools/engine.mjs" privacy --set public >/dev/null 2>&1
grep -q 'Privacy gate (public) - BEGIN' "$PRIV/.gitignore" && pass "privacy --set public adds the gate" || fail "set public did not add the gate"
grep -q '"privacy": "public"' "$PRIV/AIDOCS/_index.json" && pass "set public updates the registry" || fail "set public did not update the registry"
node "$PRIV/AIDOCS/tools/engine.mjs" privacy --set private >/dev/null 2>&1
grep -q 'Privacy gate (public) - BEGIN' "$PRIV/.gitignore" && fail "set private left the gate behind" || pass "privacy --set private removes the gate"
grep -q 'CUSTOM_USER_IGNORE' "$PRIV/.gitignore" && pass "custom ignore survived the flip" || fail "custom ignore lost on flip"

echo "=== T16: public-without-gate is a leak ERROR; private-with-gate is a drift warning ==="
DRIFT="$BASE/drift"
mk_proj "$DRIFT" DriftProj --privacy private >/dev/null
# leak: registry says public but the .gitignore has no gate, so Tier B would track
reg_set "$DRIFT" privacy '"public"'
DR="$(node "$DRIFT/AIDOCS/tools/engine.mjs" doctor 2>&1)"; DRC=$?
echo "$DR" | grep -qi "no public gate" && pass "doctor flags public-without-gate" || fail "doctor missed the public leak"
[ "$DRC" = "20" ] && pass "public-without-gate is an ERROR (leak fails doctor)" || fail "public leak did not fail doctor (exit $DRC)"
# drift: registry says private but a public gate lingers, so it over-gates (no leak)
mk_proj "$BASE/drift2" Drift2 --privacy public >/dev/null
reg_set "$BASE/drift2" privacy '"private"'
D2="$(node "$BASE/drift2/AIDOCS/tools/engine.mjs" doctor 2>&1)"; D2C=$?
echo "$D2" | grep -qi "still carries the public gate" && pass "doctor warns on private-with-gate drift" || fail "doctor missed the private drift"
[ "$D2C" = "0" ] && pass "private-with-gate drift is a warning, doctor still passes" || fail "private drift wrongly failed doctor (exit $D2C)"

echo "=== T17: a 'full' project (the template repo) is exempt from the drift check and refuses --set ==="
FULLP="$BASE/fullp"
mk_proj "$FULLP" FullProj --privacy private >/dev/null
reg_set "$FULLP" privacy '"full"'
node "$FULLP/AIDOCS/tools/engine.mjs" doctor 2>&1 | grep -A1 "Privacy gate" | grep -q "ok" && pass "full project: Privacy gate ok (exempt)" || fail "full project flagged by the privacy check"
node "$FULLP/AIDOCS/tools/engine.mjs" privacy --set public >/dev/null 2>&1 && fail "privacy --set wrongly flipped a full project" || pass "privacy --set refused on a full project"
grep -q '"privacy": "full"' "$FULLP/AIDOCS/_index.json" && pass "full registry unchanged after the refusal" || fail "full registry was modified"

echo "=== T18: init --force is refused on an existing 321 project (data-loss guard), allowed on fresh ==="
FRC="$BASE/forced"
mk_proj "$FRC" ForcedProj >/dev/null            # fresh -> becomes a 321 project
FOUT="$(node "$RENG" init "$FRC" --name ForcedProj --force 2>&1)"; FCODE=$?
[ "$FCODE" != "0" ] && pass "init --force refused on existing-321 (exit $FCODE)" || fail "init --force wrongly accepted on existing-321"
echo "$FOUT" | grep -qi "data-loss path" && pass "refusal explains the data-loss reason" || fail "refusal message unclear"
FRF="$BASE/forcefresh"; mkdir -p "$FRF"
node "$RENG" init "$FRF" --name FreshForce --force >/dev/null 2>&1 && pass "init --force still accepted on a fresh target" || fail "init --force wrongly refused on a fresh target"

echo "=== T51: validName accepts leading digit, rejects leading separator ==="
# Leading digit: 321DONE-web, 9to5
node "$RENG" init "$BASE/n321" --name "321DONE-web" >/dev/null 2>&1 && pass "init accepts name starting with a digit (321DONE-web)" || fail "init rejected name starting with a digit"
node "$RENG" init "$BASE/n9to5" --name "9to5" >/dev/null 2>&1 && pass "init accepts name 9to5" || fail "init rejected 9to5"
# Leading separator still rejected
NSOUT="$(node "$RENG" init "$BASE/nbad1" --name "_foo" 2>&1)"; NSCC=$?
[ "$NSCC" = "5" ] && echo "$NSOUT" | grep -q "start with a letter or digit" && pass "init rejects name starting with underscore" || fail "init wrongly accepted _foo or wrong error (exit $NSCC)"
NSOUT2="$(node "$RENG" init "$BASE/nbad2" --name "-foo" 2>&1)"; NSCC2=$?
[ "$NSCC2" = "5" ] && pass "init rejects name starting with hyphen" || fail "init wrongly accepted -foo (exit $NSCC2)"

echo "=== T68: PATTERN-STAGING.md ships in a fresh init (engine-class refresh on -UpdateSync) ==="
# The staging contract lives once in AIDOCS/tools/, so the routine -Update path never
# re-reads it.
PS="$BASE/patternstaging"
mk_proj "$PS" PsProj >/dev/null
[ -f "$PS/AIDOCS/tools/PATTERN-STAGING.md" ] && pass "PATTERN-STAGING.md present after init (engine-class file copies in)" || fail "PATTERN-STAGING.md missing after init"
grep -q '^# Staging contract' "$PS/AIDOCS/tools/PATTERN-STAGING.md" && pass "PATTERN-STAGING.md has the canonical H1" || fail "PATTERN-STAGING.md wrong H1"
# Each update skill body points at it rather than restating it.
grep -q 'PATTERN-STAGING.md' "$PS/AIDOCS/SKILL/SKILL_UPDATE-SESSION.md" && pass "SKILL_UPDATE-SESSION.md references PATTERN-STAGING.md" || fail "SKILL_UPDATE-SESSION.md missing reference"
grep -q 'PATTERN-STAGING.md' "$PS/AIDOCS/SKILL/SKILL_UPDATE-MEMORY.md" && pass "SKILL_UPDATE-MEMORY.md references PATTERN-STAGING.md" || fail "SKILL_UPDATE-MEMORY.md missing reference"

echo "=== T21: fetch-engine recreates INSTALL/ after a graduation-style removal ==="
FE21="$BASE/fetchgrad"
mk_proj "$FE21" FetchGrad >/dev/null
rm -rf "$FE21/INSTALL"
mkdir -p "$BASE/fesrc"; printf 'x' > "$BASE/fesrc/marker.txt"
node "$FE21/AIDOCS/tools/engine.mjs" fetch-engine --from "$BASE/fesrc" >/dev/null 2>&1
[ -d "$FE21/INSTALL/engine" ] && pass "fetch-engine recreated INSTALL/engine (post-graduation -UpdateSync)" || fail "fetch-engine did not recreate INSTALL/"
