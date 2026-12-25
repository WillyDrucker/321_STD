# 12-upgrade-flow.sh - the upgrade around its operations: INSTALL/ cleanup, the upstream init
# records and fetch-engine defaults to, the rename summary, the dispatch and router quick-ref it
# rebuilds, graduate, the pre-upgrade snapshot, and the retired scripts it removes.

echo "=== T46: upgrade cleans up INSTALL/engine after success, and removes INSTALL/ once it is empty ==="
CL="$BASE/cleanup"
CLENG="$(mk_proj "$CL" ClProj)"
CLSRC="$BASE/cleanupsrc"
mk_src "$CLSRC" --empty-manifest
# Mid-setup case: INSTALL/ has the setup guide, which the cleanup should leave.
[ -f "$CL/INSTALL/setup.md" ] && pass "fresh init lays INSTALL/setup.md (pre-upgrade state)" || fail "no INSTALL/setup.md after init"
node "$CLENG" fetch-engine --from "$CLSRC" >/dev/null 2>&1
[ -d "$CL/INSTALL/engine" ] && pass "fetch-engine created INSTALL/engine" || fail "fetch-engine did not create INSTALL/engine"
node "$CLENG" upgrade >/dev/null 2>&1
[ ! -d "$CL/INSTALL/engine" ] && pass "upgrade removed INSTALL/engine after success (mid-migration)" || fail "upgrade left INSTALL/engine behind"
[ -d "$CL/INSTALL" ] && pass "upgrade kept INSTALL/ because the runbook is still there (mid-migration)" || fail "upgrade removed INSTALL/ with the runbook still in it"
[ -f "$CL/INSTALL/setup.md" ] && pass "INSTALL/setup.md preserved through upgrade cleanup" || fail "INSTALL/setup.md was wrongly removed"
# Graduated case: graduate removes INSTALL/. fetch-engine recreates it. upgrade should
# remove INSTALL/engine and then INSTALL/ since it became empty again.
CLG="$BASE/cleanupgrad"
CLGENG="$(mk_proj "$CLG" ClGradProj)"
node "$CLGENG" graduate >/dev/null 2>&1
[ ! -d "$CLG/INSTALL" ] && pass "graduate removed INSTALL/ entirely (baseline for the graduated case)" || fail "graduate did not remove INSTALL/"
node "$CLGENG" fetch-engine --from "$CLSRC" >/dev/null 2>&1
[ -d "$CLG/INSTALL/engine" ] && pass "post-graduate fetch-engine recreated INSTALL/engine" || fail "post-graduate fetch-engine did not recreate INSTALL/engine"
node "$CLGENG" upgrade >/dev/null 2>&1
[ ! -d "$CLG/INSTALL/engine" ] && pass "graduated upgrade removed INSTALL/engine" || fail "graduated upgrade left INSTALL/engine behind"
[ ! -d "$CLG/INSTALL" ] && pass "graduated upgrade removed empty INSTALL/ (no relics)" || fail "graduated upgrade left an empty INSTALL/ behind"
# Dry-run case: cleanup must not fire (pretends the writes did not happen).
node "$CLGENG" fetch-engine --from "$CLSRC" >/dev/null 2>&1
node "$CLGENG" upgrade --dry-run >/dev/null 2>&1
[ -d "$CLG/INSTALL/engine" ] && pass "dry-run upgrade does NOT clean up INSTALL/engine" || fail "dry-run upgrade wrongly cleaned up INSTALL/engine"

echo "=== T47: init --upstream records engine.upstream, and an explicit one wins ==="
UP47="$BASE/initupstream"
mk_proj "$UP47" UpInit --upstream "https://example.com/fork.git" >/dev/null
[ "$(reg_get "$UP47" engine.upstream)" = "https://example.com/fork.git" ] && pass "init --upstream recorded the URL into engine.upstream" || fail "init --upstream did not record the URL"
# init without --upstream on a fresh target leaves engine.upstream empty (the source dogfood state).
UPN="$BASE/initnoupstream"
mk_proj "$UPN" UpNoInit >/dev/null
[ -z "$(reg_get "$UPN" engine.upstream)" ] && pass "init without --upstream leaves engine.upstream empty (no surprise)" || fail "init without --upstream wrote a value to engine.upstream"
# STD321_UPSTREAM env var also works (the env-fallback path).
UPE="$BASE/initenvupstream"
STD321_UPSTREAM="https://env.example.com/fork.git" node "$RENG" init "$UPE" --name UpEnvInit >/dev/null 2>&1
[ "$(reg_get "$UPE" engine.upstream)" = "https://env.example.com/fork.git" ] && pass "STD321_UPSTREAM env var records engine.upstream when --upstream absent" || fail "STD321_UPSTREAM env var did not record engine.upstream"
# Forked source with a non-empty engine.upstream still honors an explicit --upstream
# (the previous "write-if-source-empty" check would have silently ignored the flag).
UPF="$BASE/initupstreamfork"
FORK="$BASE/forksrc"
mkdir -p "$FORK"
for f in AIDOCS .claude INSTALL AGENTS.md CLAUDE.md CHANGELOG.md; do cp -r "$REAL/$f" "$FORK/"; done
reg_set "$FORK" engine.upstream '"https://forked-source.example.com/fork.git"'
node "$FORK/AIDOCS/tools/engine.mjs" init "$UPF" --name UpFork --upstream "https://user-explicit.example.com/wanted.git" >/dev/null 2>&1
[ "$(reg_get "$UPF" engine.upstream)" = "https://user-explicit.example.com/wanted.git" ] && pass "explicit --upstream overrides a non-empty source engine.upstream (fork-source case)" || fail "explicit --upstream silently ignored when source had a value"

echo "=== T48: fetch-engine defaults --repo from engine.upstream when no flag given ==="
FE48="$BASE/fetchdefault"
FEENG="$(mk_proj "$FE48" FeProj --upstream "https://example.com/fedefault.git")"
# No --repo, no --from: should pick up engine.upstream from the registry and report it.
# The clone itself will fail (bogus URL), but the default-resolution log line and the
# clone-failure exit (21) prove the default path fired.
FEOUT="$(node "$FEENG" fetch-engine 2>&1)"; FECC=$?
echo "$FEOUT" | grep -q "defaulting --repo to engine.upstream (https://example.com/fedefault.git)" && pass "fetch-engine logs the defaulted --repo from engine.upstream" || fail "fetch-engine did not log the defaulted --repo"
[ "$FECC" = "21" ] && pass "fetch-engine still exits 21 on clone failure after defaulting" || fail "fetch-engine exit code after default-clone unexpected ($FECC)"
# Empty engine.upstream + no flag: the missing-args error still fires (no default available).
FEE="$BASE/fetchdefaultempty"
FEEENG="$(mk_proj "$FEE" FeeProj)"
FEEOUT="$(node "$FEEENG" fetch-engine 2>&1)"; FEECC=$?
[ "$FEECC" = "5" ] && pass "fetch-engine still errors when no upstream is recorded and no flag given" || fail "fetch-engine wrongly succeeded with empty registry and no flag (exit $FEECC)"
echo "$FEEOUT" | grep -q "needs --from <dir> or --repo <url>" && pass "fetch-engine empty-registry error message preserved" || fail "fetch-engine missing-args message changed"

echo "=== T121: init journals every manifest op the fresh scaffold already embodies, so compare reads current ==="
JN="$BASE/journal"
JNENG="$(mk_proj "$JN" JournalProj)"
JN_HAVE="$(node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.stdout.write(String((j.engine.operations_applied||[]).length))' "$JN/AIDOCS/_index.json")"
JN_WANT="$(node -e 'const m=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));process.stdout.write(String(m.operations.length))' "$REAL/AIDOCS/MANIFEST.json")"
[ "$JN_HAVE" = "$JN_WANT" ] && [ "$JN_WANT" != "0" ] && pass "a fresh init journals all $JN_WANT manifest ops" || fail "fresh journal holds $JN_HAVE of $JN_WANT ops"
JNSRC="$BASE/journalsrc"
mk_src "$JNSRC" --real-manifest
node "$JNENG" fetch-engine --from "$JNSRC" >/dev/null 2>&1
node "$JNENG" compare 2>&1 | grep -q "up to date - no operations pending" && pass "compare on a fresh project at the source version reads current, nothing pending" || fail "compare reported pending ops on a fresh current project"

echo "=== T57: upgrade prints command flag renames from skill_rename ops applied this run ==="
RN57="$BASE/renamesummary"
RNENG_57="$(mk_proj "$RN57" RnSummary)"
RNSRC_57="$BASE/renamesummary-src"
mk_src "$RNSRC_57"
# Manifest with a single skill_rename. Pre-place the "from" body so the op actually applies.
cp "$REAL/AIDOCS/SKILL/SKILL_DEV-AUDIT.md" "$RN57/AIDOCS/SKILL/SKILL_AUDIT-DEV.md"
cat > "$RNSRC_57/AIDOCS/MANIFEST.json" <<'EOF'
{
  "operations": [
    { "name": "rename_skill_test", "type": "skill_rename", "from": "SKILL_AUDIT-DEV.md", "to": "SKILL_DEV-AUDIT.md", "flag_to": "-DevAudit" }
  ]
}
EOF
node "$RNENG_57" fetch-engine --from "$RNSRC_57" >/dev/null 2>&1
RNOUT_57="$(node "$RNENG_57" upgrade 2>&1)"
echo "$RNOUT_57" | grep -q "Command flag changes from this upgrade" && pass "upgrade prints command flag changes header" || fail "upgrade did not print rename summary"
echo "$RNOUT_57" | grep -q -- "-AuditDev -> -DevAudit" && pass "upgrade maps old flag to new flag in rename summary" || fail "rename summary did not include the flag mapping"

echo "=== T58: upgrade reconciles the router quick-ref against the dispatch ==="
RQ="$BASE/routerquickref"
RQENG="$(mk_proj "$RQ" RqProj)"
RQSRC="$BASE/routerquickrefsrc"
mk_src "$RQSRC" --empty-manifest
# Upstream's router carries a change of its own and a line whose runbook is not there, so the
# copy lands and the prune has work.
printf '\nAn upstream router note.\n' >> "$RQSRC/.claude/skills/321/SKILL.md"
sed -i 's|^/321 -UpdateSync|/321 -Gone            a command with no runbook\n&|' "$RQSRC/.claude/skills/321/SKILL.md"
node "$RQENG" fetch-engine --from "$RQSRC" >/dev/null 2>&1
RQOUT="$(node "$RQENG" upgrade 2>&1)"
grep -q "^/321 -Gone" "$RQ/.claude/skills/321/SKILL.md" && fail "the router still lists a command with no runbook" || pass "the router lost the line whose runbook is not there"
grep -q "^/321 -UpdateSync" "$RQ/.claude/skills/321/SKILL.md" && pass "the lines beside it stay" || fail "the prune took a live line with it"
echo "$RQOUT" | grep -q "pruned 1 stale quick-ref line" && pass "upgrade reports the quick-ref pruning" || fail "upgrade did not report router prune"
grep -q "An upstream router note" "$RQ/.claude/skills/321/SKILL.md" && pass "upstream's router change landed under the prune" || fail "the router change did not land"

echo "=== T59: upgrade snapshots the prior engine to TEMP/ before it writes ==="
SS="$BASE/snapshot"
SSENG="$(mk_proj "$SS" SsProj)"
SSSRC="$BASE/snapshotsrc"
mk_src "$SSSRC" --empty-manifest
node "$SSENG" fetch-engine --from "$SSSRC" >/dev/null 2>&1
node "$SSENG" upgrade >/dev/null 2>&1
[ -d "$SS/TEMP/engine-backup-pre-upgrade" ] && pass "upgrade wrote pre-upgrade engine snapshot to TEMP/" || fail "no engine snapshot written"
[ -f "$SS/TEMP/engine-backup-pre-upgrade/AIDOCS/tools/engine.mjs" ] && pass "snapshot contains AIDOCS/tools/engine.mjs" || fail "snapshot missing tools/engine.mjs"
[ -f "$SS/TEMP/engine-backup-pre-upgrade/.claude/skills/321/SKILL.md" ] && pass "snapshot contains the router body" || fail "snapshot missing router body"
# Dry-run must NOT snapshot
rm -rf "$SS/TEMP/engine-backup-pre-upgrade"
node "$SSENG" fetch-engine --from "$SSSRC" >/dev/null 2>&1
node "$SSENG" upgrade --dry-run >/dev/null 2>&1
[ ! -d "$SS/TEMP/engine-backup-pre-upgrade" ] && pass "dry-run upgrade does NOT write pre-upgrade snapshot" || fail "dry-run wrongly wrote snapshot"

echo "=== T61: the upgrade snapshot is taken BEFORE the manifest handlers run ==="
# A manifest with a file_delete op for a sentinel must not see the sentinel deleted in the snapshot.
SO="$BASE/snaporder"
SOENG="$(mk_proj "$SO" SoProj)"
SOSRC="$BASE/snapordersrc"
mk_src "$SOSRC"
# Lay a sentinel that the manifest will file_delete; capture its content for the snapshot check
echo "sentinel-content-to-preserve-in-snapshot" > "$SO/AIDOCS/SKILL/SKILL_SENTINEL.md"
printf '{ "operations": [ { "name": "delete_sentinel", "type": "file_delete", "file": "AIDOCS/SKILL/SKILL_SENTINEL.md" } ] }\n' > "$SOSRC/AIDOCS/MANIFEST.json"
node "$SOENG" fetch-engine --from "$SOSRC" >/dev/null 2>&1
node "$SOENG" upgrade >/dev/null 2>&1
# Live tree: sentinel deleted by the handler
[ ! -f "$SO/AIDOCS/SKILL/SKILL_SENTINEL.md" ] && pass "file_delete handler removed the live sentinel" || fail "file_delete handler did not remove live sentinel"
# Snapshot: sentinel preserved because the snapshot ran before the handler
[ -f "$SO/TEMP/engine-backup-pre-upgrade/AIDOCS/SKILL/SKILL_SENTINEL.md" ] && pass "pre-upgrade snapshot preserves the file the handler later deleted" || fail "snapshot ran AFTER handler - rollback target is incomplete"

echo "=== T62: upgrade preserves a brand-new upstream flag line in the router quick-ref ==="
# Source carries a new SKILL_FOOBAR.md plus a router line for it; project's stale dispatch
# does not know it yet. The reconciler must derive flags from the copied skill bodies on
# disk, NOT from the registry, so the new line survives.
NFLAG="$BASE/newflag"
NFENG_62="$(mk_proj "$NFLAG" NfProj)"
NFSRC_62="$BASE/newflagsrc"
mk_src "$NFSRC_62" --no-router --empty-manifest
# Lay a new upstream skill body. SKILL_FOO-BAR.md derives flag -FooBar via the hyphen-split rule.
printf -- '---\nname: foobar\ndescription: test skill for T62\n---\n\n# /321 -FooBar\n' > "$NFSRC_62/AIDOCS/SKILL/SKILL_FOO-BAR.md"
# Lay a router whose quick-ref has the new line
cat > "$NFSRC_62/.claude/skills/321/SKILL.md" <<'EOF'
# /321

## How to invoke

```
/321 -Update           the daily driver
/321 -FooBar           a brand new upstream flag
```

EOF
node "$NFENG_62" fetch-engine --from "$NFSRC_62" >/dev/null 2>&1
node "$NFENG_62" upgrade >/dev/null 2>&1
# The reconciler must keep the new line because SKILL_FOOBAR.md is on disk after the copy
grep -q "^/321 -FooBar" "$NFLAG/.claude/skills/321/SKILL.md" && pass "router quick-ref kept the new -FooBar line (reconciler derived from on-disk bodies, not stale registry)" || fail "router pruned the new upstream -FooBar line (reconciler still reading stale dispatch)"

echo "=== T63: graduate marks the project and leaves its commands and notes alone ==="
GR="$BASE/graduate"
GRENG="$(mk_proj "$GR" GrProj)"
printf -- '---\nname: extra\ndescription: A project skill laid before graduation.\n---\n\n# Extra\n\n**Purpose:** test.\n' > "$GR/AIDOCS/SKILL/SKILL_EXTRA.md"
node "$GRENG" sync-skills >/dev/null 2>&1
GRBEFORE="$(reg_get "$GR" skills.dispatch)"
cp "$GR/AIDOCS/GrProj_SESSION.md" "$BASE/graduate-session.md"
node "$GRENG" graduate >/dev/null 2>&1
[ "$(reg_get "$GR" graduated)" = "true" ] && pass "graduate marks the project" || fail "graduate left the project unmarked"
[ "$(reg_get "$GR" skills.dispatch)" = "$GRBEFORE" ] && [ -f "$GR/AIDOCS/SKILL/SKILL_EXTRA.md" ] && pass "every command is still registered, the project's own among them" || fail "graduate changed the commands"
cmp -s "$BASE/graduate-session.md" "$GR/AIDOCS/GrProj_SESSION.md" && pass "the notes are untouched" || fail "graduate changed SESSION"

echo "=== T139: a local fetch carries only what an engine command reads, never the user's docs, the MCP config or the review queue ==="
FX="$BASE/fetchscope"
FXENG="$(mk_proj "$FX" FetchScope)"
FXSRC="$BASE/fetchscopesrc"
mk_src "$FXSRC" --empty-manifest
mkdir -p "$FXSRC/WDDOCS" "$FXSRC/REVIEW"; printf 'local status\n' > "$FXSRC/WDDOCS/SESSION_HANDOFF.md"; printf '{}\n' > "$FXSRC/.mcp.json"
printf 'another project, private\n' > "$FXSRC/REVIEW/x_REVIEW.md"
node "$FXENG" fetch-engine --from "$FXSRC" >/dev/null 2>&1; FXE=$?
[ "$FXE" = "0" ] && [ -f "$FX/INSTALL/engine/AIDOCS/tools/engine.mjs" ] && pass "the fetch lands the engine" || fail "fetch-engine failed or landed no engine (exit $FXE)"
[ ! -e "$FX/INSTALL/engine/WDDOCS" ] && pass "WDDOCS stays behind" || fail "the user's docs travelled into INSTALL/engine"
[ ! -e "$FX/INSTALL/engine/.mcp.json" ] && pass "the MCP config stays behind" || fail "the machine-local MCP config travelled into INSTALL/engine"
[ ! -e "$FX/INSTALL/engine/REVIEW" ] && pass "the review queue stays behind" || fail "other projects' review reports travelled into INSTALL/engine"

echo "=== T171: an upgrade that ships a new skill body registers it, with no sync-skills after ==="
NB="$BASE/newbody"
NBENG="$(mk_proj "$NB" NewBody)"
NBSRC="$BASE/newbody-src"
mk_src "$NBSRC" --version 9.9.9 --empty-manifest >/dev/null 2>&1
printf -- '---\nname: extra\ndescription: A skill upstream just shipped.\n---\n\n# Extra\n\n**Purpose:** test.\n' > "$NBSRC/AIDOCS/SKILL/SKILL_EXTRA.md"
mkdir -p "$NB/INSTALL"; cp -r "$NBSRC" "$NB/INSTALL/engine"
NBOUT="$(node "$NBENG" upgrade 2>&1)"
echo "$NBOUT" | grep -q "skills: dispatch rebuilt" && pass "the upgrade reports the rebuilt dispatch" || fail "no dispatch rebuild in the report (output: $NBOUT)"
[ "$(reg_get "$NB" skills.dispatch.extra.description)" = "A skill upstream just shipped." ] && pass "the new body is registered with its description" || fail "the new body is not in the dispatch"
node "$NBENG" route -Extra >/dev/null 2>&1 && pass "route resolves the new flag at once" || fail "route does not resolve the new flag"
node "$NBENG" doctor 2>&1 | grep -q "is not registered" && fail "doctor reports an unregistered body after the upgrade" || pass "doctor reads the dispatch in step"

echo "=== T187: a same-source upgrade counts a router that differs only by pruned lines as unchanged ==="
PH="$BASE/phantomCount"
PHENG="$(mk_proj "$PH" PhantomCount)"
mk_src "$BASE/phantomCount-src" --empty-manifest >/dev/null 2>&1
sed -i 's|^/321 -UpdateSync|/321 -Gone            a command with no runbook\n&|' "$BASE/phantomCount-src/.claude/skills/321/SKILL.md"
node "$PHENG" fetch-engine --from "$BASE/phantomCount-src" >/dev/null 2>&1
PHOUT="$(node "$PHENG" upgrade 2>&1)"
echo "$PHOUT" | grep -q "^copy: 0 changed" && pass "a same-source upgrade reads 0 changed" || fail "the copy counted phantom changes (output: $PHOUT)"
grep -q "^/321 -Gone" "$PH/.claude/skills/321/SKILL.md" && fail "the router took the stale line" || pass "the router stays pruned"

echo "=== T178: an upgrade removes the scripts upstream dropped, and nothing of the project's ==="
RT="$BASE/retired"
RTENG="$(mk_proj "$RT" Retired)"
mkdir -p "$RT/AIDOCS/tools/old"
printf 'export const dead = 1;\n' > "$RT/AIDOCS/tools/lib/deadModule.mjs"
printf 'export const older = 1;\n' > "$RT/AIDOCS/tools/old/older.mjs"
printf '{"updatesession":{"runs":3}}\n' > "$RT/AIDOCS/tools/state.json"
printf -- '---\nname: own\ndescription: The project'"'"'s own.\n---\n\n# Own\n\n**Purpose:** t.\n' > "$RT/AIDOCS/SKILL/SKILL_OWN.md"
printf '# A rule of our own\n' > "$RT/.claude/rules/OUR-RULE.md"
mk_src "$BASE/retired-src" --version 9.9.9 --empty-manifest >/dev/null 2>&1
node "$RTENG" fetch-engine --from "$BASE/retired-src" >/dev/null 2>&1
RTDRY="$(node "$RTENG" upgrade --dry-run 2>&1)"
echo "$RTDRY" | grep -q "2 removed" && [ -f "$RT/AIDOCS/tools/lib/deadModule.mjs" ] && pass "a dry run counts them and removes none" || fail "the dry run is wrong (output: $RTDRY)"
RTOUT="$(node "$RTENG" upgrade 2>&1)"
echo "$RTOUT" | grep -q "REMOVE .*deadModule.mjs" && [ ! -e "$RT/AIDOCS/tools/lib/deadModule.mjs" ] && [ ! -e "$RT/AIDOCS/tools/old" ] && pass "a retired script and an emptied folder go, by name" || fail "a retired script stayed (output: $RTOUT)"
grep -q '"runs": 3' "$RT/AIDOCS/tools/state.json" && pass "the record of updates stays" || fail "the upgrade took the record of updates"
[ -f "$RT/AIDOCS/SKILL/SKILL_OWN.md" ] && [ -f "$RT/.claude/rules/OUR-RULE.md" ] && pass "the project's own runbook and rule stay" || fail "the upgrade took something of the project's"
[ -f "$RT/TEMP/engine-backup-pre-upgrade/AIDOCS/tools/lib/deadModule.mjs" ] && pass "the backup still holds what went" || fail "a removed script is in no backup"
