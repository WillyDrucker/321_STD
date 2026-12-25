# 13-upgrade-guards.sh - upgrade's safety perimeter, one project per guard: customizations[]
# kept across the copy and deferred out of the journal, a dry run that writes nothing, the
# rehearsal that stops a failing op before any write, and containment.

echo "=== T33: customizations[] keeps a shared command the project changed across the copy ==="
CU="$BASE/customize"
CUENG="$(mk_proj "$CU" CuProj)"
printf '\nCUSTOM_MARKER_IN_SYNC: the project own version.\n' >> "$CU/.claude/skills/321-UpdateSync/SKILL.md"
set_custom "$CU" ".claude/skills/321-UpdateSync/SKILL.md"
CUSRC="$BASE/customizesrc"
mk_src "$CUSRC" --empty-manifest
node "$CUENG" fetch-engine --from "$CUSRC" >/dev/null 2>&1
node "$CUENG" upgrade >/dev/null 2>&1
grep -q 'CUSTOM_MARKER_IN_SYNC' "$CU/.claude/skills/321-UpdateSync/SKILL.md" && pass "the project's version of /321-UpdateSync stays" || fail "the customized command was overwritten"

echo "=== T36: upgrade --dry-run writes nothing (no file mutations, no registry write) ==="
DR="$BASE/dryrun"
DRENG="$(mk_proj "$DR" DrProj)"
DRSRC="$BASE/dryrunsrc"
mk_src "$DRSRC" --version 9.9.9
cat > "$DRSRC/AIDOCS/MANIFEST.json" <<'EOF'
{
  "operations": [
    { "name": "extend_test_key", "type": "registry_extend", "path": "sizes.test_key", "value": { "cap": 100, "prune_to": 50 } },
    { "name": "add_template_file", "type": "file_add_template", "file": "AIDOCS/PROJECTNAME_TEST.md", "body": "# PROJECTNAME - TEST\n\n**Purpose:** test template.\n" }
  ]
}
EOF
node "$DRENG" fetch-engine --from "$DRSRC" >/dev/null 2>&1
BEFORE_INDEX=$(node -e 'console.log(JSON.stringify(JSON.parse(require("fs").readFileSync(process.argv[1]))))' "$DR/AIDOCS/_index.json")
DROUT="$(node "$DRENG" upgrade --dry-run 2>&1)"; DRCC=$?
[ "$DRCC" = "0" ] && pass "upgrade --dry-run exits 0" || fail "upgrade --dry-run failed (exit $DRCC): $DROUT"
echo "$DROUT" | grep -q "dry-run" && pass "upgrade --dry-run header carries the dry-run marker" || fail "no dry-run marker in header"
AFTER_INDEX=$(node -e 'console.log(JSON.stringify(JSON.parse(require("fs").readFileSync(process.argv[1]))))' "$DR/AIDOCS/_index.json")
[ "$BEFORE_INDEX" = "$AFTER_INDEX" ] && pass "_index.json byte-equal after --dry-run (no registry write)" || fail "_index.json changed during --dry-run"
[ ! -f "$DR/AIDOCS/DrProj_TEST.md" ] && pass "file_add_template wrote no file under --dry-run" || fail "file_add_template wrote a file under --dry-run"
node "$DRENG" upgrade >/dev/null 2>&1
[ -f "$DR/AIDOCS/DrProj_TEST.md" ] && pass "a subsequent real upgrade after --dry-run still applies the ops" || fail "real upgrade after --dry-run failed"

echo "=== T37: upgrade rehearses every op first, so a throwing handler stops it before any write ==="
FF="$BASE/failfast"
FFENG="$(mk_proj "$FF" FfProj)"
FFSRC="$BASE/failfastsrc"
mk_src "$FFSRC" --version 9.9.99
# A template write and a registry_extend come first, then a folder_add whose folder the source does
# not carry. The rehearsal catches the throw, so the template is never written.
cat > "$FFSRC/AIDOCS/MANIFEST.json" <<'EOF'
{
  "operations": [
    { "name": "ff_template_first", "type": "file_add_template", "file": "AIDOCS/PROJECTNAME_FF.md", "body": "# FF\n" },
    { "name": "ff_extend_first", "type": "registry_extend", "path": "sizes.ff_first", "value": { "cap": 50, "prune_to": 25 } },
    { "name": "ff_missing_folder", "type": "folder_add", "folder": ".claude/does-not-exist" }
  ]
}
EOF
node "$FFENG" fetch-engine --from "$FFSRC" >/dev/null 2>&1
FFOUT="$(node "$FFENG" upgrade 2>&1)"; FFCC=$?
[ "$FFCC" = "20" ] && pass "upgrade exits 20 on a thrown handler" || fail "upgrade did not exit 20 (got $FFCC): $FFOUT"
echo "$FFOUT" | grep -q "FAIL ff_missing_folder" && pass "upgrade names the failing op" || fail "no FAIL ff_missing_folder in output"
echo "$FFOUT" | grep -q "nothing changed" && pass "upgrade reports that nothing changed" || fail "no abort reason in output"
[ ! -f "$FF/AIDOCS/FfProj_FF.md" ] && pass "the op before the failing one wrote nothing (the rehearsal stopped it)" || fail "an earlier op wrote its file despite the failing op"
[ ! -d "$FF/TEMP/engine-backup-pre-upgrade" ] && pass "no snapshot taken when the rehearsal fails" || fail "a snapshot was taken for an upgrade that never ran"
[ "$(reg_get "$FF" engine.version)" != "9.9.99" ] && pass "engine.version NOT bumped (abort before version write)" || fail "engine.version was bumped despite a failing op"
reg_get "$FF" engine.operations_applied | grep -qv '"ff_extend_first"' && pass "operations_applied stays empty (no partial commit on abort)" || fail "operations_applied carries the first op despite the abort"

echo "=== T43: file_add_template rejects an escaping path (containment) ==="
PC="$BASE/pathcontain"
PCENG="$(mk_proj "$PC" PcProj)"
PCSRC="$BASE/pathcontainsrc"
mk_src "$PCSRC"
cat > "$PCSRC/AIDOCS/MANIFEST.json" <<'EOF'
{
  "operations": [
    { "name": "evil_template_escape", "type": "file_add_template", "file": "../escape.md", "body": "evil" }
  ]
}
EOF
node "$PCENG" fetch-engine --from "$PCSRC" >/dev/null 2>&1
PCOUT="$(node "$PCENG" upgrade 2>&1)"; PCCC=$?
[ "$PCCC" = "20" ] && pass "file_add_template rejects ../ escape with exit 20" || fail "file_add_template accepted escape (exit $PCCC)"
[ ! -f "$BASE/escape.md" ] && pass "no file written outside the project root" || fail "escape.md written outside the project root"
# Absolute paths are also rejected (resolveContained explicitly checks isAbsolute).
cat > "$PCSRC/AIDOCS/MANIFEST.json" <<'EOF'
{
  "operations": [
    { "name": "evil_absolute_path", "type": "file_add_template", "file": "/tmp/abs.md", "body": "evil" }
  ]
}
EOF
node "$PCENG" fetch-engine --from "$PCSRC" >/dev/null 2>&1
PCOUT2="$(node "$PCENG" upgrade 2>&1)"; PCCC2=$?
[ "$PCCC2" = "20" ] && pass "file_add_template rejects absolute path with exit 20" || fail "file_add_template accepted absolute path (exit $PCCC2)"
echo "$PCOUT2" | grep -q "must be project-relative" && pass "absolute path rejected with project-relative message" || fail "absolute path rejection lacks project-relative message"

echo "=== T64: file_delete skips a path listed in customizations[] ==="
# An upstream cleanup op should not blow away a project's local work in a file the
# customizations[] entry was meant to preserve. The op no-ops with a clear note; user
# removes the path from customizations[] to apply.
FDC="$BASE/filedelete-customize"
FDCENG="$(mk_proj "$FDC" FdcProj)"
printf 'project-local customized content\n' > "$FDC/AIDOCS/SCHEMA.json"
set_custom "$FDC" "AIDOCS/SCHEMA.json"
FDCSRC="$BASE/filedelete-customize-src"
mk_src "$FDCSRC"
cat > "$FDCSRC/AIDOCS/MANIFEST.json" <<'EOF'
{
  "operations": [
    { "name": "delete_customized_schema", "type": "file_delete", "file": "AIDOCS/SCHEMA.json" }
  ]
}
EOF
node "$FDCENG" fetch-engine --from "$FDCSRC" >/dev/null 2>&1
FDCOUT="$(node "$FDCENG" upgrade 2>&1)"; FDCCC=$?
[ "$FDCCC" = "0" ] && pass "upgrade exits 0 when file_delete hits a customized path" || fail "upgrade failed (exit $FDCCC): $FDCOUT"
[ -f "$FDC/AIDOCS/SCHEMA.json" ] && pass "customized file PRESERVED across the file_delete op" || fail "customized file was deleted despite customizations[]"
grep -q 'project-local customized content' "$FDC/AIDOCS/SCHEMA.json" 2>/dev/null && pass "customized file content intact (not overwritten)" || fail "customized file content lost"
echo "$FDCOUT" | grep -q "deferred (customizations" && pass "upgrade report names the deferral reason (customizations[])" || fail "no customizations deferral note in output"
# Reversal: user removes the entry from customizations[], re-runs, file is deleted
set_custom "$FDC"
node "$FDCENG" fetch-engine --from "$FDCSRC" >/dev/null 2>&1
node "$FDCENG" upgrade >/dev/null 2>&1
[ ! -f "$FDC/AIDOCS/SCHEMA.json" ] && pass "after removing from customizations[], file_delete applies (reversal path - no manual journal reset needed)" || fail "file_delete did not apply after customizations[] cleared"

echo "=== T74: customization-deferred ops stay out of operations_applied[] so the reversal path actually retries ==="
# A deferred op stays out of the journal, so once its entry leaves customizations[] the
# re-run finds it missing and applies it, rather than skipping it as already done.
DEF="$BASE/deferred-journal"
DEFENG="$(mk_proj "$DEF" DefProj)"
printf 'project-local content\n' > "$DEF/AIDOCS/SCHEMA.json"
set_custom "$DEF" "AIDOCS/SCHEMA.json"
DEFSRC="$BASE/deferred-journal-src"
mk_src "$DEFSRC"
cat > "$DEFSRC/AIDOCS/MANIFEST.json" <<'EOF'
{
  "operations": [
    { "name": "delete_deferred_schema", "type": "file_delete", "file": "AIDOCS/SCHEMA.json" }
  ]
}
EOF
node "$DEFENG" fetch-engine --from "$DEFSRC" >/dev/null 2>&1
DEFOUT1="$(node "$DEFENG" upgrade 2>&1)"
echo "$DEFOUT1" | grep -q "1 deferred" && pass "first upgrade reports 1 deferred in the counts line" || fail "no deferred count in summary (output: $DEFOUT1)"
echo "$DEFOUT1" | grep -q "^  DEFER delete_deferred_schema" && pass "first upgrade tags the op DEFER (not APPLY / NO-OP)" || fail "no DEFER tag for the customization-deferred op"
# Verify the op is NOT in operations_applied[] (the actual fix)
reg_get "$DEF" engine.operations_applied | grep -qv "delete_deferred_schema" && pass "deferred op stays OUT of operations_applied[] (fix: no longer journaled as done)" || fail "deferred op was journaled despite the fix"
# Reversal: drop customization, re-run, op should now find the file and apply WITHOUT manually clearing operations_applied[]
set_custom "$DEF"
node "$DEFENG" fetch-engine --from "$DEFSRC" >/dev/null 2>&1
DEFOUT2="$(node "$DEFENG" upgrade 2>&1)"
[ ! -f "$DEF/AIDOCS/SCHEMA.json" ] && pass "after removing customization, the deferred op retries and applies on the next run (no manual journal reset)" || fail "deferred op did not retry after customization removal"
reg_get "$DEF" engine.operations_applied | grep -q "delete_deferred_schema" && pass "op IS journaled into operations_applied[] after the successful retry" || fail "op missing from operations_applied[] after successful apply"

echo "=== T129: a registry path with a prototype segment is refused, so a manifest cannot pollute the process ==="
PP="$BASE/protopath"
PPENG="$(mk_proj "$PP" ProtoPath)"
PPSRC="$BASE/protopathsrc"
mk_src "$PPSRC"
cat > "$PPSRC/AIDOCS/MANIFEST.json" <<'MANIFEST'
{ "operations": [ { "name": "extend_proto", "type": "registry_extend", "path": "__proto__.polluted", "value": true } ] }
MANIFEST
node "$PPENG" fetch-engine --from "$PPSRC" >/dev/null 2>&1
PPOUT="$(node "$PPENG" upgrade 2>&1)"; PPX=$?
[ "$PPX" = "20" ] && pass "upgrade refuses the op (exit 20)" || fail "upgrade exit was $PPX (output: $PPOUT)"
echo "$PPOUT" | grep -q "prototype segment" && pass "the refusal names the cause" || fail "no cause named (output: $PPOUT)"
grep -q "polluted" "$PP/AIDOCS/_index.json" && fail "the registry took the key" || pass "the registry is untouched"

echo "=== T138: the other prototype routes are refused too, a constructor segment and a literal dictionary key ==="
PQ="$BASE/protoroutes"
PQENG="$(mk_proj "$PQ" ProtoRoutes)"
PQSRC="$BASE/protoroutessrc"
mk_src "$PQSRC"
cat > "$PQSRC/AIDOCS/MANIFEST.json" <<'MANIFEST'
{ "operations": [
  { "name": "extend_constructor", "type": "registry_extend", "path": "constructor.prototype.polluted", "value": true },
  { "name": "dict_proto_key", "type": "dictionary_extend", "dictionary": "files", "key": "__proto__", "value": "./x.md" }
] }
MANIFEST
node "$PQENG" fetch-engine --from "$PQSRC" >/dev/null 2>&1
PQOUT="$(node "$PQENG" upgrade 2>&1)"; PQX=$?
[ "$PQX" = "20" ] && pass "upgrade refuses both ops (exit 20)" || fail "upgrade exit was $PQX (output: $PQOUT)"
echo "$PQOUT" | grep -q 'prototype segment ("constructor")' && pass "the constructor segment is named" || fail "constructor route not refused (output: $PQOUT)"
echo "$PQOUT" | grep -q 'registry key "__proto__" is a prototype segment' && pass "the literal dictionary key is refused" || fail "literal-key route not refused (output: $PQOUT)"
grep -q "polluted" "$PQ/AIDOCS/_index.json" && fail "the registry took the constructor key" || pass "the registry is untouched"
