# 05-doctor.sh - doctor's checks and the exit tier each lands in: a registry file that is a
# folder, skill frontmatter, EXTENDED shape, the prose scope, the sub-section budget and its
# LOAD_BEARING exemption, the journal's shape, the reconcile downgrade, dispatch drift, and the
# warnings that never gate.

echo "=== T7: doctor does not crash (EISDIR) when a registry file resolves to a directory ==="
DP="$BASE/doctorproj"
DPENG="$(mk_proj "$DP" DocProj)"
mv "$DP/AIDOCS/DocProj_BACKLOG.md" "$BASE/doctorproj-backlog.md" && mkdir "$DP/AIDOCS/DocProj_BACKLOG.md"
DOUT="$(node "$DPENG" doctor 2>&1)"; DCODE=$?
echo "$DOUT" | grep -q 'is not a regular file' && pass "doctor reports 'is not a regular file'" || fail "doctor did not report the dir-as-file"
[ "$DCODE" = "20" ] && pass "doctor exits 20 (graceful), not 99 (crash)" || fail "doctor exit code was $DCODE (expected 20)"
echo "$DOUT" | grep -qi 'EISDIR' && fail "doctor output contains EISDIR (crash)" || pass "no EISDIR in doctor output"
rmdir "$DP/AIDOCS/DocProj_BACKLOG.md" && mv "$BASE/doctorproj-backlog.md" "$DP/AIDOCS/DocProj_BACKLOG.md"

echo "=== T10: doctor flags a skill body missing frontmatter description ==="
SK="$DP/AIDOCS/SKILL/SKILL_UPDATE-SESSION.md"
cp "$SK" "$SK.bak"
grep -v '^description:' "$SK.bak" > "$SK"
node "$DPENG" doctor 2>&1 | grep -q "frontmatter missing description" && pass "doctor flags missing skill description" || fail "missing skill description not flagged"
mv "$SK.bak" "$SK"

echo "=== T11: doctor flags a fenced code block in EXTENDED (direct-edit hole) ==="
EXT="$DP/AIDOCS/DocProj_MEMORY_EXTENDED.md"
cp "$EXT" "$EXT.bak"
printf '\n### Stray Code\n```js\nconst x = 1\n```\n' >> "$EXT"
node "$DPENG" doctor 2>&1 | grep -q "fenced code block" && pass "doctor flags code fence in EXTENDED" || fail "code fence in EXTENDED not flagged"
mv "$EXT.bak" "$EXT"

echo "=== T19: doctor scans core authored prose only, never WDDOCS, which is the user's own ==="
TP="$BASE/prosetier"
TPENG="$(mk_proj "$TP" ProseTier)"
node "$TPENG" doctor >/dev/null 2>&1 && pass "fresh project doctor clean (baseline)" || fail "fresh project doctor not clean at baseline"
mkdir -p "$TP/WDDOCS/DESIGN"
printf '# Design notes\n\nA user design line with a semicolon; in it.\nAnd one with an em dash \xe2\x80\x94 here.\n' > "$TP/WDDOCS/DESIGN/notes.md"
WOUT="$(node "$TPENG" doctor 2>&1)"; WCODE=$?
echo "$WOUT" | grep -q "notes.md" && fail "doctor named a WDDOCS file (user authorship never gates)" || pass "doctor names no WDDOCS file, semicolon and em dash alike"
[ "$WCODE" = "0" ] && pass "WDDOCS prose ignored, doctor exits 0" || fail "doctor wrongly failed on WDDOCS prose (exit $WCODE)"
printf '\nA capture line with a semicolon; here.\n' >> "$TP/AIDOCS/ProseTier_MEMORY.md"
CCODE=0; node "$TPENG" doctor >/dev/null 2>&1 || CCODE=$?
[ "$CCODE" = "10" ] && pass "core authored semicolon is content-tier (doctor exits 10, structure intact)" || fail "core authored semicolon exit was $CCODE (expected 10)"
node "$TPENG" doctor 2>&1 | grep -A3 "\[Banned prose\]" | grep -q "ProseTier_MEMORY" && pass "core semicolon listed under Banned prose (error)" || fail "core semicolon not under Banned prose"

echo "=== T30: doctor reports sub-sections over the 10-line soft cap as advisory (sub-section budget) ==="
SB="$BASE/subbudget"
SBENG="$(mk_proj "$SB" SubBudget)"
{ printf '# SubBudget - MEMORY (Extended)\n\n**Purpose:** subsection budget test.\n\n## LIFO\n\n### Big Entry\n'; for n in $(seq 1 15); do printf -- 'body line %s\n' "$n"; done; } > "$SB/AIDOCS/SubBudget_MEMORY_EXTENDED.md"
DOUT="$(node "$SBENG" doctor 2>&1)"
echo "$DOUT" | grep -q "Sub-section budget" && pass "doctor reports the Sub-section budget category" || fail "no Sub-section budget category in doctor output"
echo "$DOUT" | grep -qi "Big Entry" && pass "doctor names the offending sub-section" || fail "offending sub-section not named in advisory"
echo "$DOUT" | grep -q "advisory warning" && pass "sub-section budget is advisory tier (not reconcile)" || fail "sub-section budget not advisory"
# Body-line counting (the user-facing metric is non-blank body lines, not heading + blanks + body)
echo "$DOUT" | grep -q "body has 15 lines" && pass "doctor reports body-line count (15), not total-line count" || fail "doctor not using body-line count in message"

echo "=== T66: a <!-- LOAD_BEARING --> marker exempts a sub-section from the body cap ==="
LB="$BASE/loadbearing"
LBENG="$(mk_proj "$LB" LbProj)"
# Two over-cap sub-sections, one marked and one not, so doctor warns on the unmarked entry
# alone.
{ printf '# LbProj - MEMORY (Extended)\n\n**Purpose:** load-bearing exemption test.\n\n## LIFO\n\n### Marked Catalog\n<!-- LOAD_BEARING -->\n'; for n in $(seq 1 15); do printf -- 'catalog row %s\n' "$n"; done; printf '\n### Unmarked Bloat\n'; for n in $(seq 1 15); do printf -- 'narrative line %s\n' "$n"; done; } > "$LB/AIDOCS/LbProj_MEMORY_EXTENDED.md"
LBOUT="$(node "$LBENG" doctor 2>&1)"
echo "$LBOUT" | grep -qi "Unmarked Bloat" && pass "doctor still warns on the unmarked over-cap entry" || fail "doctor missed the unmarked over-cap entry"
echo "$LBOUT" | grep -qi "Marked Catalog" && fail "doctor wrongly warned on the LOAD_BEARING-marked entry" || pass "LOAD_BEARING marker exempts the entry from the cap (no warning)"
# The marker can appear anywhere in the body, not just on the first line
{ printf '# LbProj - MEMORY (Extended)\n\n**Purpose:** load-bearing mid-body test.\n\n## LIFO\n\n### Mid Marker Entry\n'; for n in $(seq 1 7); do printf -- 'narrative line %s\n' "$n"; done; printf '<!-- LOAD_BEARING -->\n'; for n in $(seq 8 15); do printf -- 'narrative line %s\n' "$n"; done; } > "$LB/AIDOCS/LbProj_MEMORY_EXTENDED.md"
LBOUT2="$(node "$LBENG" doctor 2>&1)"
echo "$LBOUT2" | grep -qi "Mid Marker Entry" && fail "doctor wrongly warned when marker appears mid-body" || pass "LOAD_BEARING marker works anywhere in the body"

echo "=== T35: doctor flags malformed engine.operations_applied (non-array) ==="
BD="$BASE/baddoctor"
mk_proj "$BD" BdProj >/dev/null
reg_set "$BD" engine.operations_applied '"not-an-array"'
BDOUT="$(node "$BD/AIDOCS/tools/engine.mjs" doctor 2>&1)"; BDCC=$?
echo "$BDOUT" | grep -q "operations_applied is not an array" && pass "doctor reports malformed operations_applied" || fail "doctor missed malformed operations_applied"
[ "$BDCC" = "20" ] && pass "doctor exits 20 (error) on malformed schema" || fail "doctor did not exit 20 on malformed schema (exit $BDCC)"

echo "=== T60: doctor downgrades historical banned prose while reconcile_pending is set ==="
DC="$BASE/doctorhist"
DCENG="$(mk_proj "$DC" DcProj)"
# Lay a semicolon in CHANGELOG (a restored historical file) - normally a doctor error
echo "Some history; with a semicolon." >> "$DC/CHANGELOG.md"
# Steady state: doctor sees the semicolon as a content error and exits 10 (structure intact)
node "$DCENG" doctor >/dev/null 2>&1; DC1=$?
[ "$DC1" = "10" ] && pass "doctor content-errors on CHANGELOG semicolon in steady state (exit 10, gate on)" || fail "doctor did not content-error on steady-state semicolon (exit $DC1)"
# Set reconcile_pending: doctor downgrades CHANGELOG semicolon to reconcile warning, exits 0
node "$DCENG" state --set-reconcile >/dev/null 2>&1
node "$DCENG" doctor >/dev/null 2>&1; DC2=$?
[ "$DC2" = "0" ] && pass "doctor passes (exit 0) on CHANGELOG semicolon during reconcile_pending" || fail "doctor still errored during reconcile_pending (exit $DC2)"
# Semicolon in an AI-authored file (MEMORY.md) is STILL an error during reconcile - not a historical file
echo "Some current state; with a semicolon." >> "$DC/AIDOCS/DcProj_MEMORY.md"
node "$DCENG" doctor >/dev/null 2>&1; DC3=$?
[ "$DC3" = "10" ] && pass "doctor still content-errors on MEMORY semicolon during reconcile (exit 10, only historical files downgrade)" || fail "doctor wrongly downgraded MEMORY semicolon (exit $DC3)"

echo "=== T78: doctor exit code splits structural (20) from content-only (10) so a sync wrapper can tell them apart ==="
# Integrity errors exit 20 (the engine surface is wrong, so a sync stops), content-only errors
# with the structure intact exit 10, and a clean project exits 0, so a wrapper tells a broken
# structure from content debt by the exit code alone.
SPLIT="$BASE/exit-split"
SPLITENG="$(mk_proj "$SPLIT" SplitProj)"
node "$SPLITENG" doctor >/dev/null 2>&1 && pass "clean project exits 0 (baseline)" || fail "clean project did not exit 0"
# Content-only error: a banned semicolon in an AI-authored file, structure intact -> exit 10
printf '\nA content line with a semicolon; here.\n' >> "$SPLIT/AIDOCS/SplitProj_MEMORY.md"
CONTENT=0; node "$SPLITENG" doctor >/dev/null 2>&1 || CONTENT=$?
[ "$CONTENT" = "10" ] && pass "content-only error exits 10 (structure intact)" || fail "content error exit was $CONTENT (expected 10)"
# Structural error on top (remove a registered file): integrity dominates -> exit 20
rm "$SPLIT/AIDOCS/SplitProj_BACKLOG.md"
STRUCT=0; node "$SPLITENG" doctor >/dev/null 2>&1 || STRUCT=$?
[ "$STRUCT" = "20" ] && pass "a structural error dominates the exit code (20, even with content debt present)" || fail "structural error exit was $STRUCT (expected 20)"

echo "=== T106: a dispatch description that drifts from its skill body is reported ==="
DD="$BASE/dispdrift"
DDENG="$(mk_proj "$DD" DispDrift)"
DDDOC="$(node "$DDENG" doctor 2>&1)"
echo "$DDDOC" | grep -q "^doctor:" || fail "doctor reached no verdict on a fresh project (output: $DDDOC)"
echo "$DDDOC" | grep -q "has drifted from its skill body" && fail "a fresh project already reports description drift" || pass "a freshly synced project reports no description drift"
reg_set "$DD" skills.dispatch.devaudit.description '"a stale description nobody updated"'
node "$DDENG" doctor 2>&1 | grep -q 'dispatch "devaudit" description has drifted' && pass "registry description drift is caught" || fail "description drift went undetected"
node "$DDENG" sync-skills >/dev/null 2>&1
node "$DDENG" doctor 2>&1 | grep -q "has drifted from its skill body" && fail "sync-skills did not repair the drift" || pass "sync-skills repairs the drift and doctor goes quiet"

echo "=== T163: a customizations[] entry naming a missing file warns and never gates ==="
DW="$BASE/doctorwarn"
DWENG="$(mk_proj "$DW" DoctorWarn)"
set_custom "$DW" "AIDOCS/SKILL/SKILL_GONE.md"
DWOUT="$(node "$DWENG" doctor 2>&1)"; DWCC=$?
echo "$DWOUT" | grep -q 'customizations entry "AIDOCS/SKILL/SKILL_GONE.md" names a missing file' && pass "doctor names the entry and its missing file" || fail "the missing customization went unreported (output: $DWOUT)"
[ "$DWCC" = "0" ] && pass "a deliberate deletion kept in customizations[] passes doctor" || fail "a missing customization gated doctor (exit $DWCC)"
set_custom "$DW"

echo "=== T164: a skill body the dispatch never registered warns, and sync-skills registers it ==="
printf -- '---\nname: extra\ndescription: A project skill nobody registered.\n---\n\n# Extra\n\n**Purpose:** test.\n' > "$DW/AIDOCS/SKILL/SKILL_EXTRA.md"
DWOUT="$(node "$DWENG" doctor 2>&1)"; DWCC=$?
echo "$DWOUT" | grep -q "AIDOCS/SKILL/SKILL_EXTRA.md is not registered" && pass "doctor names the unregistered body" || fail "the unregistered body went unreported (output: $DWOUT)"
[ "$DWCC" = "0" ] && pass "an unregistered body never gates" || fail "an unregistered body gated doctor (exit $DWCC)"
node "$DWENG" sync-skills >/dev/null 2>&1
node "$DWENG" doctor 2>&1 | grep -q "is not registered" && fail "sync-skills left the body unregistered" || pass "sync-skills registers it and doctor goes quiet"
