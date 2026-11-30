# 04-state.sh - the state command's reconcile gate: set, then cleared or refused on another
# project's residue unless forced, the legacy watermark keys a clear drops, and the slugs and
# stamps it keeps.

echo "=== T12: clear-reconcile refuses on a stale cross-project ref, --force overrides ==="
RS="$BASE/stateresidue"
RSENG="$(mk_proj "$RS" StateResidue)"
node "$RSENG" state --set-reconcile >/dev/null 2>&1
printf '\n- see OLD321_MEMORY.md for prior context\n' >> "$RS/AIDOCS/StateResidue_MEMORY.md"
node "$RSENG" state --clear-reconcile >/dev/null 2>&1 && fail "clear-reconcile wrongly cleared on cross-project ref" || pass "clear-reconcile refused on stale OLD321 ref"
node "$RSENG" state 2>&1 | grep -q '"reconcile_pending": true' && pass "gate stays set after refusal" || fail "gate did not stay set"
node "$RSENG" state --clear-reconcile --force >/dev/null 2>&1 && pass "clear-reconcile --force overrides" || fail "--force did not override"

echo "=== T23: clear-reconcile drops legacy watermark keys, keeps the canonical shape ==="
SN="$BASE/statenorm"
SNENG="$(mk_proj "$SN" StateNorm)"
node "$SNENG" state --set-reconcile >/dev/null 2>&1
# plant a pre-rebuild engine's underscored watermark keys beside the gate
node -e 'const f=process.argv[1],fs=require("fs");const j=JSON.parse(fs.readFileSync(f));j.session_update={run_count:1};j.memory_update={run_count:1};fs.writeFileSync(f,JSON.stringify(j,null,2)+"\n")' "$SN/AIDOCS/tools/state.json"
node "$SNENG" state --clear-reconcile --force >/dev/null 2>&1
SJ="$(cat "$SN/AIDOCS/tools/state.json")"
echo "$SJ" | grep -q 'session_update' && fail "legacy session_update survived clear-reconcile" || pass "legacy session_update dropped on clear-reconcile"
echo "$SJ" | grep -q 'memory_update' && fail "legacy memory_update survived clear-reconcile" || pass "legacy memory_update dropped on clear-reconcile"
echo "$SJ" | grep -q '"updatesession"' && pass "canonical updatesession kept" || fail "canonical updatesession missing after normalize"
echo "$SJ" | grep -q '"reconcile_pending": false' && pass "reconcile_pending cleared" || fail "reconcile_pending not false after clear"

echo "=== T54: the residue check reads a project name that begins with a digit as the project's own ==="
DG="$BASE/digitname"
mk_proj "$DG" 321DONE-web >/dev/null
DGENG="$DG/AIDOCS/tools/engine.mjs"
# A self-reference to the project's own data docs reads as its own, never as a stale
# cross-project ref to a project named "web".
MEMPATH="$DG/AIDOCS/321DONE-web_MEMORY.md"
node -e 'const fs=require("fs"),p=process.argv[1];const c=fs.readFileSync(p,"utf8")+"\nSelf-ref test: see 321DONE-web_MEMORY.md and 321DONE-web_SESSION_EXTENDED.md.\n";fs.writeFileSync(p,c)' "$MEMPATH"
node "$DGENG" state --set-reconcile >/dev/null 2>&1
DGOUT="$(node "$DGENG" state --clear-reconcile 2>&1)"; DGCC=$?
[ "$DGCC" = "0" ] && pass "state --clear-reconcile passes on a digit-leading name with valid self-refs" || fail "state --clear-reconcile wrongly flagged self-refs as residue (exit $DGCC): $DGOUT"

echo "=== T71: state --clear-reconcile preserves recent_captured across the gate flip ==="
CR="$BASE/clearreconcile"
CRENG="$(mk_proj "$CR" CrProj)"
printf '{"actions":[{"op":"lifo_insert","file":"updatesession.session","section":"LIFO","bullet":"Reconcile survivor"}]}\n' > "$CR/AIDOCS/tools/staging/updatesession.json"
node "$CRENG" commit --skill updatesession >/dev/null 2>&1
node "$CRENG" state 2>&1 | grep -q "reconcile-survivor" && pass "slug stamped before reconcile gate flip" || fail "slug missing pre-reconcile (commit did not stamp)"
node "$CRENG" state --set-reconcile >/dev/null 2>&1
node "$CRENG" state --clear-reconcile >/dev/null 2>&1
node "$CRENG" state 2>&1 | grep -q "reconcile-survivor" && pass "recent_captured survives state --clear-reconcile normalize" || fail "recent_captured wiped by clear-reconcile (regression on the AI's lookup)"

echo "=== T165: a clear keeps the sync and send stamps, which belong to no lane ==="
ST="$BASE/stampkeep"
STENG="$(mk_proj "$ST" StampKeep)"
printf '{"updatesync":{"last_synced_at":"2020-01-01T00:00:00.000Z"},"updatereview":{"last_sent_at":"2020-02-02T00:00:00.000Z"}}\n' > "$ST/AIDOCS/tools/state.json"
node "$STENG" state --set-reconcile >/dev/null 2>&1
node "$STENG" state --clear-reconcile >/dev/null 2>&1
STJ="$(cat "$ST/AIDOCS/tools/state.json")"
echo "$STJ" | grep -q '"last_synced_at": "2020-01-01T00:00:00.000Z"' && pass "the -UpdateSync stamp survives a clear" || fail "a clear dropped the sync stamp (state: $STJ)"
echo "$STJ" | grep -q '"last_sent_at": "2020-02-02T00:00:00.000Z"' && pass "the -UpdateReview send stamp survives a clear" || fail "a clear dropped the send stamp (state: $STJ)"
echo "$STJ" | grep -q '"reconcile_pending": false' && pass "the gate itself cleared" || fail "the gate did not clear (state: $STJ)"
