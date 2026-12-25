# 14-sync-judgment.sh - the punch lists -UpdateSync hands the AI: compare's version and
# pending-op delta, and merge-status's classes and the --auto-drop-clean trim.

echo "=== T67: merge-status classifies customizations[] entries against the fetched upstream (AI merge punch list) ==="
# Three entries cover three representative classes of the five-class taxonomy
# (identical, diverged, upstream-absent). T73 covers the other two (both-absent,
# local-absent). The script provides the punch list, the AI walks it during
# -UpdateSync to drop / merge / delete per entry.
MS="$BASE/merge-status"
MSENG="$(mk_proj "$MS" MsProj)"
MSSRC="$BASE/merge-status-src"
mk_src "$MSSRC" --empty-manifest
# Identical case: local matches upstream verbatim (no customization in practice).
# Diverged case: local has an extra marker the upstream lacks.
printf '\nDIVERGED_LOCAL_MARKER\n' >> "$MS/.claude/skills/321-DevAudit/SKILL.md"
# Upstream-absent case: local has a file the upstream tree never shipped.
mkdir -p "$MS/.claude/skills/321-NeverUpstream"; printf 'project-only canonical edit\n' > "$MS/.claude/skills/321-NeverUpstream/SKILL.md"
set_custom "$MS" ".claude/skills/321-AutoPush/SKILL.md" ".claude/skills/321-DevAudit/SKILL.md" ".claude/skills/321-NeverUpstream/SKILL.md"
# Refuses cleanly when fetch was not run
MSREFUSE="$(cd "$MS" && rm -rf INSTALL/engine && node "$MSENG" merge-status 2>&1)"; MSREFCC=$?
echo "$MSREFUSE" | grep -q "no fetched engine" && pass "merge-status reports no fetched engine when INSTALL/engine missing" || fail "no missing-fetch message"
[ "$MSREFCC" = "20" ] && pass "merge-status exits 20 when fetch is missing" || fail "merge-status exit code on missing fetch was $MSREFCC (expected 20)"
# Fetch for the real run
node "$MSENG" fetch-engine --from "$MSSRC" >/dev/null 2>&1
MSOUT="$(node "$MSENG" merge-status 2>&1)"
echo "$MSOUT" | grep -q "identical (1)" && pass "merge-status reports the identical case (321-AutoPush untouched locally)" || fail "merge-status missed the identical case (output: $MSOUT)"
echo "$MSOUT" | grep -q ".claude/skills/321-AutoPush/SKILL.md" && pass "merge-status names the identical entry" || fail "merge-status did not name the identical entry"
echo "$MSOUT" | grep -q "diverged (1)" && pass "merge-status reports the diverged case (local has the extra marker)" || fail "merge-status missed the diverged case"
echo "$MSOUT" | grep -q ".claude/skills/321-DevAudit/SKILL.md" && pass "merge-status names the diverged entry" || fail "merge-status did not name the diverged entry"
echo "$MSOUT" | grep -q "upstream-absent (1)" && pass "merge-status reports the upstream-absent case (local file with no upstream)" || fail "merge-status missed the upstream-absent case"
echo "$MSOUT" | grep -q ".claude/skills/321-NeverUpstream/SKILL.md" && pass "merge-status names the upstream-absent entry" || fail "merge-status did not name the upstream-absent entry"
echo "$MSOUT" | grep -q "MANIFEST.json names in a delete, retire or move op" && pass "merge-status says which upstream-absent files the next upgrade deletes" || fail "no word on what the next upgrade deletes"
# Empty customizations[]: clean no-op
set_custom "$MS"
EMPTY="$(node "$MSENG" merge-status 2>&1)"
echo "$EMPTY" | grep -q "nothing to merge" && pass "merge-status no-ops cleanly on empty customizations[]" || fail "merge-status did not report nothing-to-merge"

echo "=== T72: merge-status --auto-drop-clean trims identical only, leaving diverged and upstream-absent to the AI ==="
# The mechanical half of -UpdateSync -FULL: only identical and both-absent drop without the
# AI. Diverged, local-absent, and upstream-absent stay, since dropping one would let the next
# upgrade restore, delete, or overwrite a file the user has a position on.
AD="$BASE/auto-drop"
ADENG="$(mk_proj "$AD" AdProj)"
ADSRC="$BASE/auto-drop-src"
mk_src "$ADSRC" --empty-manifest
# Same shape as T67: identical / diverged / upstream-absent
printf '\nDIVERGED_LOCAL_MARKER\n' >> "$AD/.claude/skills/321-DevAudit/SKILL.md"
mkdir -p "$AD/.claude/skills/321-NeverUpstream"; printf 'project-only canonical edit\n' > "$AD/.claude/skills/321-NeverUpstream/SKILL.md"
set_custom "$AD" ".claude/skills/321-AutoPush/SKILL.md" ".claude/skills/321-DevAudit/SKILL.md" ".claude/skills/321-NeverUpstream/SKILL.md"
node "$ADENG" fetch-engine --from "$ADSRC" >/dev/null 2>&1
ADOUT="$(node "$ADENG" merge-status --auto-drop-clean 2>&1)"
echo "$ADOUT" | grep -q "dropped 1 entry" && pass "auto-drop-clean reports the one clean drop (identical only - upstream-absent now retained for AI judgment)" || fail "auto-drop-clean did not report 1 drop (output: $ADOUT)"
echo "$ADOUT" | grep -q "identical to upstream" && pass "auto-drop-clean labels the identical drop" || fail "no identical-to-upstream label"
echo "$ADOUT" | grep -q "2 entries left for AI judgment" && pass "auto-drop-clean reports the two-entry remainder grouped by class" || fail "no AI-judgment remainder summary"
echo "$ADOUT" | grep -q "1 diverged" && pass "auto-drop-clean reports the diverged remainder count" || fail "no diverged count in summary"
echo "$ADOUT" | grep -q "1 upstream-absent" && pass "auto-drop-clean reports the upstream-absent remainder count" || fail "no upstream-absent count in summary"
# _index.json keeps both diverged AND upstream-absent (safety: upstream-absent no longer auto-drops)
ADREMAIN="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).customizations.sort().join(","))' "$AD/AIDOCS/_index.json")"
[ "$ADREMAIN" = ".claude/skills/321-DevAudit/SKILL.md,.claude/skills/321-NeverUpstream/SKILL.md" ] && pass "_index.json customizations[] retained both judgment-required entries (diverged + upstream-absent)" || fail "customizations[] left as: $ADREMAIN"
# Re-fetch (engine cleanup) for idempotency check
node "$ADENG" fetch-engine --from "$ADSRC" >/dev/null 2>&1
ADRERUN="$(node "$ADENG" merge-status --auto-drop-clean 2>&1)"
echo "$ADRERUN" | grep -q "no clean entries to drop" && pass "auto-drop-clean idempotent: second pass reports no clean drops left" || fail "second auto-drop-clean pass did not no-op cleanly (output: $ADRERUN)"
# Empty customizations[] short-circuits even with the flag
set_custom "$AD"
ADEMPTY="$(node "$ADENG" merge-status --auto-drop-clean 2>&1)"
echo "$ADEMPTY" | grep -q "nothing to merge" && pass "auto-drop-clean honors the empty-customizations short-circuit" || fail "auto-drop-clean did not short-circuit on empty array"

echo "=== T73: merge-status --auto-drop-clean five-class safety (both-absent drops, local-absent survives) ==="
# The safety check for the two new classes split out of the old "absent" bucket.
# both-absent: customization is a dead reference, auto-drop is safe.
# local-absent: upstream has the file, project does not. Dropping the customization
# would let the next upgrade restore the file. Survives auto-drop for AI judgment.
SC="$BASE/safety-classes"
SCENG="$(mk_proj "$SC" ScProj)"
SCSRC="$BASE/safety-classes-src"
mk_src "$SCSRC" --empty-manifest
# both-absent: no file in project, no file in upstream (the source repo never had it either)
# local-absent: upstream has the file, project deleted it
rm "$SC/.claude/skills/321-DevAudit/SKILL.md"
set_custom "$SC" ".claude/skills/321-BothAbsent/SKILL.md" ".claude/skills/321-DevAudit/SKILL.md"
node "$SCENG" fetch-engine --from "$SCSRC" >/dev/null 2>&1
SCSTATUS="$(node "$SCENG" merge-status 2>&1)"
echo "$SCSTATUS" | grep -q "both-absent (1)" && pass "merge-status surfaces the both-absent class for 321-BothAbsent" || fail "no both-absent class in read-only output"
echo "$SCSTATUS" | grep -q "local-absent (1)" && pass "merge-status surfaces the local-absent class for 321-DevAudit" || fail "no local-absent class in read-only output"
SCOUT="$(node "$SCENG" merge-status --auto-drop-clean 2>&1)"
echo "$SCOUT" | grep -q "dropped 1 entry" && pass "auto-drop-clean drops both-absent without AI judgment" || fail "auto-drop-clean did not drop both-absent (output: $SCOUT)"
echo "$SCOUT" | grep -q "both-absent" && pass "auto-drop-clean labels the both-absent drop" || fail "no both-absent label"
# local-absent must survive: dropping would let upgrade copy the file back
[ "$(reg_get "$SC" customizations)" = '[".claude/skills/321-DevAudit/SKILL.md"]' ] && pass "local-absent customization survived auto-drop-clean (safety: upgrade would restore the file otherwise)" || fail "local-absent class wrongly dropped (customizations[] left as: $(reg_get "$SC" customizations))"

echo "=== T79: compare reports the version delta and pending manifest ops (the read-only is-there-anything-to-sync check) ==="
# Answers "do I need to sync" without a hand-rolled manifest diff: the local version and
# journal against the fetched upstream's version and MANIFEST.json.
CMP="$BASE/compare"
CMPENG="$(mk_proj "$CMP" CmpProj)"
CMPSRC="$BASE/compare-src"
mk_src "$CMPSRC" --version 9.9.9
# Lay a one-op manifest upstream (the project's operations_applied[] is empty after init).
cat > "$CMPSRC/AIDOCS/MANIFEST.json" <<'JSON'
{ "operations": [ { "name": "demo_pending_op", "type": "file_delete", "file": "AIDOCS/tools/nonexistent.md" } ] }
JSON
# Refuses cleanly without a fetch
CMPNF="$(node "$CMPENG" compare 2>&1)"; CMPNFCC=$?
echo "$CMPNF" | grep -q "no fetched engine" && pass "compare reports no fetched engine when INSTALL/engine is missing" || fail "no missing-fetch message (output: $CMPNF)"
[ "$CMPNFCC" = "20" ] && pass "compare exits 20 when fetch is missing" || fail "compare exit on missing fetch was $CMPNFCC (expected 20)"
node "$CMPENG" fetch-engine --from "$CMPSRC" >/dev/null 2>&1
# Version delta + pending op surfaced, exit 0 (read-only)
CMPOUT="$(node "$CMPENG" compare 2>&1)"; CMPCC=$?
[ "$CMPCC" = "0" ] && pass "compare exits 0 (read-only check)" || fail "compare exit was $CMPCC (expected 0)"
echo "$CMPOUT" | grep -q "upstream 9.9.9" && pass "compare prints the local-vs-upstream version delta" || fail "no version delta (output: $CMPOUT)"
echo "$CMPOUT" | grep -q "1 operation(s) pending" && pass "compare counts the pending manifest op" || fail "no pending-op count (output: $CMPOUT)"
echo "$CMPOUT" | grep -q "demo_pending_op (file_delete)" && pass "compare names the pending op with its type" || fail "pending op not named (output: $CMPOUT)"
# Apply the op: pending drops to 0 but the version still differs -> engine-only refresh
reg_set "$CMP" engine.operations_applied '["demo_pending_op"]'
CMPDONE="$(node "$CMPENG" compare 2>&1)"
echo "$CMPDONE" | grep -q "no structural operations are pending" && pass "compare reports engine-only refresh when ops are applied but version differs" || fail "no engine-only-refresh message (output: $CMPDONE)"
# Match the version too -> fully up to date
set_version "$CMP" 9.9.9
CMPUTD="$(node "$CMPENG" compare 2>&1)"
echo "$CMPUTD" | grep -q "up to date" && pass "compare reports up-to-date when version matches and no ops pending" || fail "no up-to-date message (output: $CMPUTD)"
echo "$CMPUTD" | grep -q "both 9.9.9" && pass "compare prints the matched-version line" || fail "no matched-version line (output: $CMPUTD)"

echo "=== T181: merge-status reads a project-named data file against upstream's PROJECTNAME template ==="
# The ops substitute the project's name into a PROJECTNAME path, so a customized DEV-AUDIT read
# as upstream-absent would advise dropping the very entry that shields it from section_text_diff.
MN="$BASE/merge-named"
MNENG="$(mk_proj "$MN" MnProj)"
mk_src "$BASE/merge-named-src" --empty-manifest >/dev/null 2>&1
cp "$REAL/AIDOCS/PROJECTNAME_DEV-AUDIT.md" "$BASE/merge-named-src/AIDOCS/" # a real fetch carries the template
node "$MNENG" fetch-engine --from "$BASE/merge-named-src" >/dev/null 2>&1
set_custom "$MN" "./AIDOCS/MnProj_DEV-AUDIT.md"
MNOUT="$(node "$MNENG" merge-status 2>&1)"
echo "$MNOUT" | grep -q "upstream-absent" && fail "a customized DEV-AUDIT read as upstream-absent (output: $MNOUT)" || pass "a project-named data file finds its PROJECTNAME template"
echo "$MNOUT" | grep -q "diverged (1)" && pass "the customized DEV-AUDIT classes as diverged" || fail "the customized DEV-AUDIT is not diverged (output: $MNOUT)"
