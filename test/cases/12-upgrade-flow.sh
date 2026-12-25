# 12-upgrade-flow.sh - the upgrade around its operations: INSTALL/ cleanup, the upstream init
# records and fetch-engine defaults to, graduate, the pre-upgrade snapshot, the new commands it lays
# and the retired scripts it removes.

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

echo "=== T59: upgrade snapshots the prior engine to TEMP/ before it writes ==="
SS="$BASE/snapshot"
SSENG="$(mk_proj "$SS" SsProj)"
SSSRC="$BASE/snapshotsrc"
mk_src "$SSSRC" --empty-manifest
node "$SSENG" fetch-engine --from "$SSSRC" >/dev/null 2>&1
node "$SSENG" upgrade >/dev/null 2>&1
[ -d "$SS/TEMP/engine-backup-pre-upgrade" ] && pass "upgrade wrote pre-upgrade engine snapshot to TEMP/" || fail "no engine snapshot written"
[ -f "$SS/TEMP/engine-backup-pre-upgrade/AIDOCS/tools/engine.mjs" ] && pass "snapshot contains AIDOCS/tools/engine.mjs" || fail "snapshot missing tools/engine.mjs"
[ -f "$SS/TEMP/engine-backup-pre-upgrade/.claude/skills/321-Update/SKILL.md" ] && pass "snapshot contains the commands" || fail "snapshot is missing the commands"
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
echo "sentinel-content-to-preserve-in-snapshot" > "$SO/AIDOCS/tools/SENTINEL.md"
printf '{ "operations": [ { "name": "delete_sentinel", "type": "file_delete", "file": "AIDOCS/tools/SENTINEL.md" } ] }\n' > "$SOSRC/AIDOCS/MANIFEST.json"
node "$SOENG" fetch-engine --from "$SOSRC" >/dev/null 2>&1
node "$SOENG" upgrade >/dev/null 2>&1
# Live tree: sentinel deleted by the handler
[ ! -f "$SO/AIDOCS/tools/SENTINEL.md" ] && pass "file_delete handler removed the live sentinel" || fail "file_delete handler did not remove live sentinel"
# Snapshot: sentinel preserved because the snapshot ran before the handler
[ -f "$SO/TEMP/engine-backup-pre-upgrade/AIDOCS/tools/SENTINEL.md" ] && pass "pre-upgrade snapshot preserves the file the handler later deleted" || fail "snapshot ran AFTER handler - rollback target is incomplete"

echo "=== T63: graduate marks the project and leaves its commands and notes alone ==="
GR="$BASE/graduate"
GRENG="$(mk_proj "$GR" GrProj)"
mkdir -p "$GR/.claude/skills/321-Own"; printf -- '---\ndescription: The project'"'"'s own.\n---\n\n# Own\n' > "$GR/.claude/skills/321-Own/SKILL.md"
GRBEFORE="$(ls -R "$GR/.claude")"
cp "$GR/AIDOCS/GrProj_SESSION.md" "$BASE/graduate-session.md"
node "$GRENG" graduate >/dev/null 2>&1
[ "$(reg_get "$GR" graduated)" = "true" ] && pass "graduate marks the project" || fail "graduate left the project unmarked"
[ "$(ls -R "$GR/.claude")" = "$GRBEFORE" ] && pass "the commands and the rules are untouched, the project's own among them" || fail "graduate changed the commands"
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

echo "=== T178: an upgrade lays a command upstream just shipped and removes the scripts it dropped, and leaves what's the project's ==="
RT="$BASE/retired"
RTENG="$(mk_proj "$RT" Retired)"
mkdir -p "$RT/AIDOCS/tools/old"
printf 'export const dead = 1;\n' > "$RT/AIDOCS/tools/lib/deadModule.mjs"
printf 'export const older = 1;\n' > "$RT/AIDOCS/tools/old/older.mjs"
printf '{"updatesession":{"runs":3}}\n' > "$RT/AIDOCS/tools/state.json"
mkdir -p "$RT/.claude/skills/321-Own"; printf -- '---\ndescription: The project'"'"'s own.\n---\n\n# Own\n' > "$RT/.claude/skills/321-Own/SKILL.md"
printf '# A rule of our own\n' > "$RT/.claude/rules/OUR-RULE.md"
mkdir -p "$RT/.claude/skills/deploy"; printf 'A skill from elsewhere.\n' > "$RT/.claude/skills/deploy/SKILL.md"
mk_src "$BASE/retired-src" --version 9.9.9 --empty-manifest >/dev/null 2>&1
mkdir -p "$BASE/retired-src/.claude/skills/321-New"; printf -- '---\ndescription: Just shipped.\n---\n\n# New\n' > "$BASE/retired-src/.claude/skills/321-New/SKILL.md"
node "$RTENG" fetch-engine --from "$BASE/retired-src" >/dev/null 2>&1
RTDRY="$(node "$RTENG" upgrade --dry-run 2>&1)"
echo "$RTDRY" | grep -q "2 removed" && [ -f "$RT/AIDOCS/tools/lib/deadModule.mjs" ] && pass "a dry run counts them and removes none" || fail "the dry run is wrong (output: $RTDRY)"
RTOUT="$(node "$RTENG" upgrade 2>&1)"
echo "$RTOUT" | grep -q "REMOVE .*deadModule.mjs" && [ ! -e "$RT/AIDOCS/tools/lib/deadModule.mjs" ] && [ ! -e "$RT/AIDOCS/tools/old" ] && pass "a retired script and an emptied folder go, by name" || fail "a retired script stayed (output: $RTOUT)"
grep -q '"runs": 3' "$RT/AIDOCS/tools/state.json" && pass "the record of updates stays" || fail "the upgrade took the record of updates"
[ -f "$RT/.claude/skills/321-Own/SKILL.md" ] && [ -f "$RT/.claude/rules/OUR-RULE.md" ] && pass "the project's own command and rule stay" || fail "the upgrade took something of the project's"
[ -f "$RT/.claude/skills/321-New/SKILL.md" ] && node "$RTENG" doctor 2>&1 | grep -q "everything is in order" && pass "the new command is there, with nothing left to register" || fail "the new command is missing, or doctor wants something"
[ -f "$RT/TEMP/engine-backup-pre-upgrade/AIDOCS/tools/lib/deadModule.mjs" ] && pass "the backup still holds what went" || fail "a removed script is in no backup"
[ -f "$RT/.claude/skills/deploy/SKILL.md" ] && [ ! -e "$RT/TEMP/engine-backup-pre-upgrade/.claude/skills/deploy" ] && pass "a skill from elsewhere is left out of all of it" || fail "the upgrade took a skill that isn't 321's along"
