# 11-upgrade-ops.sh - each manifest operation upgrade applies, one project per kind, with its
# journal and a re-run's idempotency, the manifest-less engine, and the shipped manifest's rule
# that a retired path stays retired.

echo "=== T31: upgrade applies missing manifest operations (registry_extend, file_add_template), records names, bumps version ==="
UP="$BASE/upgrade"
UPENG="$(mk_proj "$UP" UpProj)"
UPSRC="$BASE/upgradesrc"
mk_src "$UPSRC" --version 9.9.9
cat > "$UPSRC/AIDOCS/MANIFEST.json" <<'EOF'
{
  "operations": [
    { "name": "extend_test_key", "type": "registry_extend", "path": "sizes.test_key", "value": { "cap": 100, "prune_to": 50 } },
    { "name": "add_template_file", "type": "file_add_template", "file": "AIDOCS/PROJECTNAME_TEST.md", "body": "# PROJECTNAME - TEST\n\n**Purpose:** test template.\n" }
  ]
}
EOF
node "$UPENG" fetch-engine --from "$UPSRC" >/dev/null 2>&1
UCOUT="$(node "$UPENG" upgrade 2>&1)"; UCC=$?
[ "$UCC" = "0" ] && pass "upgrade exits 0" || fail "upgrade failed (exit $UCC): $UCOUT"
[ "$(reg_get "$UP" sizes.test_key.cap)" = "100" ] && pass "registry_extend op set sizes.test_key" || fail "registry_extend op did not set sizes.test_key"
[ -f "$UP/AIDOCS/UpProj_TEST.md" ] && pass "file_add_template wrote AIDOCS/UpProj_TEST.md" || fail "file_add_template did not write the file"
grep -q 'UpProj - TEST' "$UP/AIDOCS/UpProj_TEST.md" 2>/dev/null && pass "PROJECTNAME substituted to UpProj in template body" || fail "PROJECTNAME not substituted"
UPAPPLIED="$(reg_get "$UP" engine.operations_applied)"
echo "$UPAPPLIED" | grep -q '"extend_test_key"' && echo "$UPAPPLIED" | grep -q '"add_template_file"' && pass "operations_applied[] records both op names" || fail "operations_applied missing op names ($UPAPPLIED)"
[ "$(reg_get "$UP" engine.version)" = "9.9.9" ] && pass "engine.version bumped to source value (9.9.9)" || fail "engine.version not bumped"

echo "=== T32: upgrade is idempotent (a re-run applies no new ops) ==="
APPLIED_BEFORE="$(reg_get "$UP" engine.operations_applied)"
node "$UPENG" upgrade >/dev/null 2>&1
APPLIED_AFTER="$(reg_get "$UP" engine.operations_applied)"
[ "$APPLIED_BEFORE" = "$APPLIED_AFTER" ] && pass "re-run upgrade did not duplicate ops" || fail "ops changed on re-run (before=$APPLIED_BEFORE after=$APPLIED_AFTER)"

echo "=== T34: upgrade without a source MANIFEST.json runs the copy step cleanly (manifest-less engine is supported) ==="
NM="$BASE/nomanifest"
NMENG="$(mk_proj "$NM" NmProj)"
UPSRC2="$BASE/nomanifestsrc"
mk_src "$UPSRC2"
node "$NMENG" fetch-engine --from "$UPSRC2" >/dev/null 2>&1
NMOUT="$(node "$NMENG" upgrade 2>&1)"; NMCC=$?
[ "$NMCC" = "0" ] && pass "upgrade with no source MANIFEST.json exits 0" || fail "upgrade with no manifest failed (exit $NMCC): $NMOUT"
echo "$NMOUT" | grep -q '0 applied' && pass "upgrade reports 0 applied on a manifest-less source" || fail "upgrade did not report 0 applied"

echo "=== T38: registry_rename moves a dotted-path key and is idempotent on re-run ==="
RN38="$BASE/rename"
RNENG="$(mk_proj "$RN38" RnProj)"
# Project carries the legacy auto_memory.source field (a project laid by an older engine).
node -e 'const f=process.argv[1],fs=require("fs");const j=JSON.parse(fs.readFileSync(f));j.auto_memory={source:"./AIDOCS/automemory",path:""};j.engine.operations_applied=(j.engine.operations_applied||[]).filter(n=>n!=="rename_auto_memory_source_to_seed");fs.writeFileSync(f,JSON.stringify(j,null,2)+"\n")' "$RN38/AIDOCS/_index.json"
RNSRC="$BASE/renamesrc"
mk_src "$RNSRC"
cat > "$RNSRC/AIDOCS/MANIFEST.json" <<'EOF'
{
  "operations": [
    { "name": "rename_auto_memory_source_to_seed", "type": "registry_rename", "from": "auto_memory.source", "to": "auto_memory.seed" }
  ]
}
EOF
node "$RNENG" fetch-engine --from "$RNSRC" >/dev/null 2>&1
RNOUT="$(node "$RNENG" upgrade 2>&1)"; RNCC=$?
[ "$RNCC" = "0" ] && pass "registry_rename upgrade exits 0" || fail "upgrade failed (exit $RNCC): $RNOUT"
[ "$(reg_get "$RN38" auto_memory.seed)" = "./AIDOCS/automemory" ] && [ -z "$(reg_get "$RN38" auto_memory.source)" ] && pass "registry_rename moved auto_memory.source to .seed" || fail "registry_rename did not move the key"
reg_get "$RN38" engine.operations_applied | grep -q '"rename_auto_memory_source_to_seed"' && pass "registry_rename op name recorded in operations_applied[]" || fail "op name not in operations_applied"
# Re-run: from-absent + to-present is the post-migration state, should no-op clean.
node "$RNENG" fetch-engine --from "$RNSRC" >/dev/null 2>&1
RN2OUT="$(node "$RNENG" upgrade 2>&1)"; RN2CC=$?
[ "$RN2CC" = "0" ] && pass "registry_rename re-run exits 0" || fail "re-run failed (exit $RN2CC): $RN2OUT"
echo "$RN2OUT" | grep -q '0 applied' && pass "registry_rename re-run reports 0 applied (idempotent)" || fail "registry_rename re-run reported a non-zero applied count"

echo "=== T39: registry_rename no-ops when from is absent and to is absent ==="
RNAB="$BASE/renameabsent"
RNABENG="$(mk_proj "$RNAB" RnAbProj)"
# Strip auto_memory entirely so both from and to are absent.
node -e 'const f=process.argv[1],fs=require("fs");const j=JSON.parse(fs.readFileSync(f));delete j.auto_memory;j.engine.operations_applied=(j.engine.operations_applied||[]).filter(n=>n!=="rename_auto_memory_source_to_seed");fs.writeFileSync(f,JSON.stringify(j,null,2)+"\n")' "$RNAB/AIDOCS/_index.json"
node "$RNABENG" fetch-engine --from "$RNSRC" >/dev/null 2>&1
RNABOUT="$(node "$RNABENG" upgrade 2>&1)"; RNABCC=$?
[ "$RNABCC" = "0" ] && pass "registry_rename with both keys absent exits 0" || fail "upgrade failed on both-absent (exit $RNABCC): $RNABOUT"
echo "$RNABOUT" | grep -q "nothing to rename" && pass "registry_rename reports 'nothing to rename' on both-absent" || fail "registry_rename did not report nothing-to-rename"

echo "=== T40: rename manifest end-to-end (skill bodies + registry keys, idempotent on re-run) ==="
LEG="$BASE/legacy-rename"
LEGENG="$(mk_proj "$LEG" LegProj)"
# Synthesize a legacy project: plant bodies under the old target-first names and one under its
# newer name, a reference doc the engine no longer ships, and a SKILL_SYNC.md, revert the
# _index.json file/bucket/size keys, and clear operations_applied so every op runs.
cat > "$LEG/AIDOCS/SKILL/SKILL_SESSION-UPDATE.md" <<'EOF'
---
name: sessionupdate
description: legacy sessionupdate body for the rename test.
---

# /321 -SessionUpdate

**Purpose:** legacy.
EOF
cat > "$LEG/AIDOCS/SKILL/SKILL_MEMORY-UPDATE.md" <<'EOF'
---
name: memoryupdate
description: legacy memoryupdate body for the rename test.
---

# /321 -MemoryUpdate

**Purpose:** legacy.
EOF
cat > "$LEG/AIDOCS/SKILL/SKILL_UPDATE-REVIEW.md" <<'EOF'
---
name: updatereview
description: legacy updatereview body for the rename test.
---

# /321 -UpdateReview

**Purpose:** legacy.
EOF
printf '# Staging contract\n' > "$LEG/AIDOCS/tools/PATTERN-STAGING.md"
cat > "$LEG/AIDOCS/SKILL/SKILL_SYNC.md" <<'EOF'
---
name: sync
description: legacy sync body for the rename test.
---

# /321 -SYNC

**Purpose:** legacy.
EOF
node -e '
const f=process.argv[1],fs=require("fs");
const j=JSON.parse(fs.readFileSync(f));
const remap=(obj)=>{if(!obj)return;for(const k of Object.keys(obj)){let nk=k;if(k.startsWith("updatememory."))nk="memoryupdate."+k.slice("updatememory.".length);else if(k.startsWith("updatesession."))nk="sessionupdate."+k.slice("updatesession.".length);if(nk!==k){obj[nk]=obj[k];delete obj[k]}}};
for(const sec of ["files","buckets","sizes"]) remap(j[sec]);
j.engine={version:"0.1.1",upstream:"",operations_applied:[]};
fs.writeFileSync(f,JSON.stringify(j,null,2)+"\n");
' "$LEG/AIDOCS/_index.json"
# Source carries the current REAL engine plus the repo's live manifest.
LEGSRC="$BASE/legacy-rename-src"
mk_src "$LEGSRC" --real-manifest
node "$LEGENG" fetch-engine --from "$LEGSRC" >/dev/null 2>&1
LEGOUT="$(node "$LEGENG" upgrade 2>&1)"; LEGCC=$?
[ "$LEGCC" = "0" ] && pass "rename manifest upgrade exits 0" || fail "upgrade failed (exit $LEGCC): $LEGOUT"
[ ! -f "$LEG/AIDOCS/SKILL/SKILL_SESSION-UPDATE.md" ] && pass "skill_rename removed legacy SKILL_SESSION-UPDATE.md" || fail "legacy SKILL_SESSION-UPDATE.md still present"
[ ! -f "$LEG/AIDOCS/SKILL/SKILL_UPDATE-SESSION.md" ] && [ ! -f "$LEG/AIDOCS/SKILL/SKILL_UPDATE-REVIEW.md" ] && pass "a runbook the engine dropped is gone" || fail "a dropped runbook is still there"
[ ! -f "$LEG/AIDOCS/SKILL/SKILL_MEMORY-UPDATE.md" ] && pass "skill_rename removed legacy SKILL_MEMORY-UPDATE.md" || fail "legacy SKILL_MEMORY-UPDATE.md still present"
[ ! -f "$LEG/AIDOCS/tools/PATTERN-STAGING.md" ] && pass "a reference doc the engine dropped is gone" || fail "a dropped reference doc is still there"
[ ! -f "$LEG/AIDOCS/SKILL/SKILL_SYNC.md" ] && pass "skill_delete removed SKILL_SYNC.md (folded into UpdateSync)" || fail "SKILL_SYNC.md not deleted"
node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1]));process.exit(j.files["updatememory.memory"] && j.files["updatesession.session"] ? 0 : 1)' "$LEG/AIDOCS/_index.json" && pass "registry_rename added updatememory.memory and updatesession.session" || fail "new file keys missing after rename"
node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1]));process.exit(j.files["sessionupdate.session"]===undefined && j.files["memoryupdate.memory"]===undefined ? 0 : 1)' "$LEG/AIDOCS/_index.json" && pass "registry_rename removed legacy sessionupdate / memoryupdate file keys" || fail "legacy file keys still present after rename"
node "$LEGENG" doctor 2>&1 | grep -q "everything is in order" && pass "doctor passes after rename manifest applies" || fail "doctor failed after rename"
LEGAPPLIED_FIRST="$(reg_get "$LEG" engine.operations_applied)"
node "$LEGENG" upgrade >/dev/null 2>&1
LEGAPPLIED_SECOND="$(reg_get "$LEG" engine.operations_applied)"
[ "$LEGAPPLIED_FIRST" = "$LEGAPPLIED_SECOND" ] && pass "rename manifest is idempotent on re-run (journal stable)" || fail "rename manifest re-applied ops (before=$LEGAPPLIED_FIRST after=$LEGAPPLIED_SECOND)"

echo "=== T41: file_delete op removes an existing engine-class file, idempotent on re-run ==="
FD="$BASE/filedelete"
FDENG="$(mk_proj "$FD" FdProj)"
# Plant a stale engine-class file the upstream no longer ships.
printf 'stale folded reference doc\n' > "$FD/AIDOCS/tools/STALE.md"
FDSRC="$BASE/filedeletesrc"
mk_src "$FDSRC"
cat > "$FDSRC/AIDOCS/MANIFEST.json" <<'EOF'
{
  "operations": [
    { "name": "delete_stale_engine_file", "type": "file_delete", "file": "AIDOCS/tools/STALE.md" }
  ]
}
EOF
node "$FDENG" fetch-engine --from "$FDSRC" >/dev/null 2>&1
FDOUT="$(node "$FDENG" upgrade 2>&1)"; FDCC=$?
[ "$FDCC" = "0" ] && pass "file_delete upgrade exits 0" || fail "upgrade failed (exit $FDCC): $FDOUT"
[ ! -f "$FD/AIDOCS/tools/STALE.md" ] && pass "file_delete removed the stale file" || fail "stale file still present"
# Re-run: from-absent is the post-deletion state, should no-op clean.
node "$FDENG" fetch-engine --from "$FDSRC" >/dev/null 2>&1
FD2OUT="$(node "$FDENG" upgrade 2>&1)"; FD2CC=$?
[ "$FD2CC" = "0" ] && pass "file_delete re-run exits 0" || fail "re-run failed (exit $FD2CC): $FD2OUT"
echo "$FD2OUT" | grep -q '0 applied' && pass "file_delete re-run reports 0 applied (idempotent)" || fail "file_delete re-run reported a non-zero applied count"
# Path-escape: a manifest with a `..` target is rejected (kept with its op - the broader
# containment perimeter lives in 06-upgrade-guards.sh).
cat > "$FDSRC/AIDOCS/MANIFEST.json" <<'EOF'
{
  "operations": [
    { "name": "delete_stale_engine_file", "type": "file_delete", "file": "AIDOCS/tools/STALE.md" },
    { "name": "evil_escape_attempt",      "type": "file_delete", "file": "../escape-target.md" }
  ]
}
EOF
node "$FDENG" fetch-engine --from "$FDSRC" >/dev/null 2>&1
FD3OUT="$(node "$FDENG" upgrade 2>&1)"; FD3CC=$?
[ "$FD3CC" = "20" ] && pass "file_delete rejects ../ escape with exit 20" || fail "file_delete accepted ../ escape (exit $FD3CC)"
echo "$FD3OUT" | grep -q 'escapes the project root' && pass "containment rejection names the cause" || fail "no 'escapes the project root' in output"

echo "=== T124: section_text_diff substitutes PROJECTNAME in the path and the body, honors customizations[] on the resolved path, stays contained ==="
SD="$BASE/sectiondiff"
SDENG="$(mk_proj "$SD" SdProj)"
SDSRC="$BASE/sectiondiffsrc"
mk_src "$SDSRC"
cat > "$SDSRC/AIDOCS/MANIFEST.json" <<'MANIFEST'
{
  "operations": [
    { "name": "diff_open_findings", "type": "section_text_diff", "file": "AIDOCS/PROJECTNAME_DEV-AUDIT.md", "section": "Open findings", "body": "PROJECTNAME has no open findings." }
  ]
}
MANIFEST
node "$SDENG" fetch-engine --from "$SDSRC" >/dev/null 2>&1
SDOUT="$(node "$SDENG" upgrade 2>&1)"; SDCC=$?
[ "$SDCC" = "0" ] && pass "section_text_diff upgrade exits 0" || fail "upgrade failed (exit $SDCC): $SDOUT"
grep -q "SdProj has no open findings" "$SD/AIDOCS/SdProj_DEV-AUDIT.md" && pass "the project-named data file took the section, path and body substituted" || fail "PROJECTNAME was not substituted on the section op"
echo "$SDOUT" | grep -q 'replaced "Open findings" in AIDOCS/SdProj_DEV-AUDIT.md' && pass "the note names the resolved path" || fail "the note did not name the resolved path (output: $SDOUT)"
# customizations[] lists the RESOLVED path, so the deferral matches on it.
set_custom "$SD" "AIDOCS/SdProj_DEV-AUDIT.md"
node -e 'const f=process.argv[1],fs=require("fs");const j=JSON.parse(fs.readFileSync(f));j.engine.operations_applied=j.engine.operations_applied.filter(n=>n!=="diff_open_findings");fs.writeFileSync(f,JSON.stringify(j,null,2)+"\n")' "$SD/AIDOCS/_index.json"
node "$SDENG" fetch-engine --from "$SDSRC" >/dev/null 2>&1
node "$SDENG" upgrade 2>&1 | grep -q "SdProj_DEV-AUDIT.md deferred (customizations\[\])" && pass "a customized project data file defers the section op" || fail "customizations[] on the resolved path did not defer"
cat > "$SDSRC/AIDOCS/MANIFEST.json" <<'MANIFEST'
{
  "operations": [
    { "name": "diff_escape_attempt", "type": "section_text_diff", "file": "../PROJECTNAME_ESCAPE.md", "section": "x", "body": "y" }
  ]
}
MANIFEST
node "$SDENG" fetch-engine --from "$SDSRC" >/dev/null 2>&1
node "$SDENG" upgrade >/dev/null 2>&1; SDESC=$?
[ "$SDESC" = "20" ] && pass "a section op that escapes the root is refused (exit 20)" || fail "the section op escaped containment (exit $SDESC)"

echo "=== T136: a section op with no matching heading or file defers instead of journaling, and the replaced body is snapshotted ==="
SM="$BASE/sectionmissing"
SMENG="$(mk_proj "$SM" SmProj)"
SMSRC="$BASE/sectionmissingsrc"
mk_src "$SMSRC"
cat > "$SMSRC/AIDOCS/MANIFEST.json" <<'MANIFEST'
{
  "operations": [
    { "name": "diff_absent_heading", "type": "section_text_diff", "file": "AIDOCS/PROJECTNAME_DEV-AUDIT.md", "section": "No such heading", "body": "x" },
    { "name": "diff_absent_file", "type": "section_text_diff", "file": "AIDOCS/PROJECTNAME_NOWHERE.md", "section": "Open findings", "body": "x" },
    { "name": "diff_real_section", "type": "section_text_diff", "file": "AIDOCS/PROJECTNAME_DEV-AUDIT.md", "section": "Open findings", "body": "PROJECTNAME keeps none open." }
  ]
}
MANIFEST
node "$SMENG" fetch-engine --from "$SMSRC" >/dev/null 2>&1
SMOUT="$(node "$SMENG" upgrade 2>&1)"; SMCC=$?
[ "$SMCC" = "0" ] && pass "a deferred section op does not fail the upgrade" || fail "upgrade failed (exit $SMCC): $SMOUT"
echo "$SMOUT" | grep -q "DEFER diff_absent_heading" && pass "a missing heading defers the op" || fail "a missing heading did not defer (output: $SMOUT)"
echo "$SMOUT" | grep -q "DEFER diff_absent_file" && pass "a missing file defers the op" || fail "a missing file did not defer (output: $SMOUT)"
reg_get "$SM" engine.operations_applied | grep -q "diff_absent_heading\|diff_absent_file" && fail "a deferred section op was journaled, so it would never retry" || pass "neither deferred op is in the journal, so the next run retries them"
reg_get "$SM" engine.operations_applied | grep -q "diff_real_section" && pass "the op that applied is journaled" || fail "the applied op was not journaled"
grep -q "(none yet)" "$SM/TEMP/engine-backup-pre-upgrade/AIDOCS/SmProj_DEV-AUDIT.md" && pass "the prior body of the data file is in the pre-upgrade snapshot" || fail "the replaced data-file body was not snapshotted"
grep -q "SmProj keeps none open." "$SM/AIDOCS/SmProj_DEV-AUDIT.md" && pass "the real section took the body" || fail "the real section was not replaced"

echo "=== T173: no delete or rename op in the shipped manifest names a path the engine ships today ==="
# A legacy project with an empty journal replays every op, so a reused name would be deleted.
LIVE="$(node -e '
const fs=require("fs"),path=require("path"),root=process.argv[1];
const at=(o)=>o.type==="file_delete"?o.file:o.type==="skill_delete"?`AIDOCS/SKILL/${o.file}`:o.type==="skill_rename"?`AIDOCS/SKILL/${o.from}`:null;
const ops=JSON.parse(fs.readFileSync(path.join(root,"AIDOCS/MANIFEST.json"),"utf8")).operations;
process.stdout.write(ops.filter((o)=>at(o)&&fs.existsSync(path.join(root,at(o)))).map((o)=>`${o.name} -> ${at(o)}`).join(" "));
' "$REAL")"
[ -z "$LIVE" ] && pass "every retired path stays retired" || fail "a manifest op retires a live path: $LIVE"
