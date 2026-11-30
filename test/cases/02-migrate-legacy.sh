# 02-migrate-legacy.sh - one migration of the shared legacy fixture, end to end: the bootstrap
# rename, migrate-archive's lanes and pre-flight restore, the reinstall, migrate-restore, the
# first migrate-import, and migrate-verdict's discovery sweep. The fixture tests run in order,
# each on the state the last one left, and the --name checks spin a project of their own.

echo "=== T1: init renaming - bootstrap over a foreign-named project skips data scaffolds ==="
mk_proj "$PROJ" NEW321 >/dev/null
[ ! -f AIDOCS/NEW321_MEMORY.md ] && pass "no NEW321_MEMORY.md laid at bootstrap rename" || fail "NEW321_MEMORY.md was laid at bootstrap (pollution)"
[ ! -f AIDOCS/NEW321_DEV-AUDIT.md ] && pass "no NEW321_DEV-AUDIT.md laid at bootstrap rename" || fail "NEW321_DEV-AUDIT.md was laid at bootstrap (pollution)"
[ -f AIDOCS/OLD321_MEMORY.md ] && pass "OLD321_MEMORY.md preserved at bootstrap" || fail "OLD321_MEMORY.md missing after bootstrap"
[ -f "$ENG" ] && pass "engine copied into scratch at bootstrap" || fail "engine not copied into scratch"

echo "=== T1c: bootstrap init preserves project auto-memory (write-if-missing, not overwrite) ==="
grep -q 'CUSTOM_RULE_MARKER' AIDOCS/automemory/feedback_code_comments.md && pass "edited canonical rule preserved at bootstrap" || fail "edited canonical rule overwritten by canonical (data loss)"
[ -f AIDOCS/automemory/feedback_project_custom.md ] && pass "custom-only rule preserved at bootstrap" || fail "custom-only rule lost at bootstrap"

echo "=== T1b: init fresh - empty project DOES get data scaffolds ==="
FRESH="$BASE/fresh"; mkdir -p "$FRESH"
mk_proj "$FRESH" NEW321 >/dev/null
[ -f "$FRESH/AIDOCS/NEW321_MEMORY.md" ] && pass "fresh install lays NEW321_MEMORY.md" || fail "fresh install did not lay NEW321_MEMORY.md"

echo "=== T2: migrate-archive sweeps data docs AND legacy *_ARCHIVE dirs ==="
node "$ENG" migrate-archive --name NEW321 >/dev/null 2>&1
ARCH="AIDOCS/NEW321_SETUP_ARCHIVE/AIDOCS"
[ -z "$(ls AIDOCS | grep '^OLD321_' )" ] && pass "no OLD321_* left at AIDOCS root" || fail "OLD321_* still at AIDOCS root: $(ls AIDOCS | grep '^OLD321_')"
[ -d "$ARCH/OLD321_MEMORY_ARCHIVE" ] && pass "legacy OLD321_MEMORY_ARCHIVE dir swept to archive" || fail "OLD321_MEMORY_ARCHIVE dir not swept"
[ -d "$ARCH/OLD321_SESSION_ARCHIVE" ] && pass "legacy OLD321_SESSION_ARCHIVE dir swept" || fail "OLD321_SESSION_ARCHIVE dir not swept"
[ -d "$ARCH/OLD321_BACKLOG_ARCHIVE" ] && pass "legacy OLD321_BACKLOG_ARCHIVE dir swept" || fail "OLD321_BACKLOG_ARCHIVE dir not swept"
[ -f "$ARCH/OLD321_DEV-AUDIT.md" ] && pass "OLD321_DEV-AUDIT.md swept to archive" || fail "OLD321_DEV-AUDIT.md not in archive"
[ -d "AIDOCS/NEW321_SETUP_ARCHIVE" ] && [ ! -d "$ARCH/NEW321_SETUP_ARCHIVE" ] && pass "SETUP_ARCHIVE itself not swept into itself" || fail "SETUP_ARCHIVE recursed into itself"
[ -f AIDOCS/ENV/keys.md ] && pass "ENV/keys.md left in place (not archived)" || fail "ENV/keys.md was moved"
# Hardening: the old .gitignore is archived, but a canonical one is re-laid at root the
# same step, so there is no bare-root window before the reinstall's init where a concurrent
# `git add` could stage ignored content (node_modules, secrets).
[ -f .gitignore ] && pass "migrate-archive re-laid .gitignore (no bare-root window)" || fail "root left without a .gitignore after migrate-archive"
grep -qE '^node_modules/$' .gitignore && pass "re-laid .gitignore carries Tier C (node_modules ignored in the window)" || fail "re-laid .gitignore missing node_modules"
[ -f "AIDOCS/NEW321_SETUP_ARCHIVE/.gitignore" ] && grep -q 'OLD_CUSTOM_IGNORE' "AIDOCS/NEW321_SETUP_ARCHIVE/.gitignore" && pass "original .gitignore preserved in the archive for the union-merge" || fail "original .gitignore not archived"

echo "=== T3 (defense-in-depth): plant an empty NEW321_DEV-AUDIT.md beside the real OLD321 one in the archive ==="
cat > "$ARCH/NEW321_DEV-AUDIT.md" <<'EOF'
# NEW321 - DEV-AUDIT

**Purpose:** audit.

## Project specifics

(fill in)
EOF

echo "=== reinstall (post-archive empty tree) ==="
mk_proj "$PROJ" NEW321 >/dev/null
[ -f AIDOCS/NEW321_MEMORY.md ] && pass "reinstall lays NEW321_MEMORY.md (renaming=false now)" || fail "reinstall did not lay NEW321_MEMORY.md"

echo "=== T1d: project auto-memory archived for reconcile; reinstall lays canonical fresh ==="
grep -q 'CUSTOM_RULE_MARKER' "$ARCH/automemory/feedback_code_comments.md" && pass "edited rule preserved in archive for reconcile merge" || fail "edited rule not in archive"
[ -f AIDOCS/automemory/feedback_code_comments.md ] && ! grep -q 'CUSTOM_RULE_MARKER' AIDOCS/automemory/feedback_code_comments.md && pass "reinstall laid canonical auto-memory fresh (marker gone)" || fail "reinstall did not lay canonical auto-memory"

echo "=== T5: reinstalled MEMORY_EXTENDED has no Big-6 mirror, has LIFO ==="
if grep -qE '^## (Overview|Stack|Architecture|Environment|Pipeline|Conventions)$' AIDOCS/NEW321_MEMORY_EXTENDED.md; then fail "NEW321_MEMORY_EXTENDED still has Big-6 sections"; else pass "NEW321_MEMORY_EXTENDED has no Big-6 sections"; fi
grep -q '^## LIFO' AIDOCS/NEW321_MEMORY_EXTENDED.md && pass "NEW321_MEMORY_EXTENDED has ## LIFO" || fail "NEW321_MEMORY_EXTENDED missing ## LIFO"
grep -qE '^## (Overview|Stack|Architecture)$' AIDOCS/NEW321_MEMORY.md && pass "NEW321_MEMORY keeps Big-6 (correct)" || fail "NEW321_MEMORY lost its Big-6"

echo "=== T3: migrate-restore picks the REAL OLD321 DEV-AUDIT content, not the empty NEW321 scaffold ==="
node "$ENG" migrate-restore --name NEW321 >/dev/null 2>&1
grep -q 'MARKER_DEVAUDIT_REAL' AIDOCS/NEW321_DEV-AUDIT.md && pass "DEV-AUDIT Project specifics restored from real source" || fail "DEV-AUDIT specifics NOT restored (empty scaffold shadowed it)"
grep -q 'MARKER_AUTOPUSH_REAL' AIDOCS/NEW321_AUTO-PUSH.md && pass "AUTO-PUSH release steps restored from real source" || fail "AUTO-PUSH steps NOT restored"
grep -q 'OLD_CUSTOM_IGNORE' .gitignore && pass ".gitignore union-merged (custom ignore preserved)" || fail ".gitignore custom ignore lost"
grep -q 'kept verbatim' WDDOCS/userdoc.md && pass "WDDOCS restored verbatim" || fail "WDDOCS not restored"
grep -q 'MARKER_BACKLOG_FEATURE' AIDOCS/NEW321_BACKLOG.md && pass "BACKLOG Features restored from archive" || fail "BACKLOG Features NOT restored"
grep -q 'MARKER_BACKLOG_IDEA' AIDOCS/NEW321_BACKLOG.md && pass "BACKLOG Ideas restored from archive" || fail "BACKLOG Ideas NOT restored"

echo "=== T4: migrate-import skips the legacy Big-6 mirror, keeps the real LIFO entry ==="
IMP="$(node "$ENG" migrate-import --from "$ARCH/OLD321_MEMORY_EXTENDED.md" --skill updatememory --old OLD321 --new NEW321 --dry-run 2>&1)"
echo "$IMP" | grep -q 'A Real Durable Decision' && pass "real LIFO entry imported" || fail "real LIFO entry NOT imported"
if echo "$IMP" | grep -qiE '#\s+(Overview|Stack|Architecture|Environment|Pipeline|Conventions)'; then fail "Big-6 mirror section was imported as a bullet"; else pass "Big-6 mirror sections skipped on import"; fi

echo "=== T24: migrate-import --from rejects a path escaping the root (isContained) ==="
node "$ENG" migrate-import --from "../../../etc/passwd" --skill updatememory >/dev/null 2>&1; RC=$?
[ "$RC" = "5" ] && pass "migrate-import --from rejects an escaping path (exit 5)" || fail "migrate-import --from accepted an escaping path (exit $RC)"

echo "=== T25: migrate-archive snapshots AIDOCS/SKILL (copy, not move) for in-place customization recovery ==="
SS_25="$BASE/skillsnap"
SSENG_25="$(mk_proj "$SS_25" SkillSnap)"
# customize a skill body in place (the legacy pre-data-doc model)
printf '\nCUSTOM_SKILL_MARKER: project-specific in-place edit.\n' >> "$SS_25/AIDOCS/SKILL/SKILL_AUTO-PUSH.md"
node "$SSENG_25" migrate-archive --name SkillSnap >/dev/null 2>&1
SARCH="$SS_25/AIDOCS/SkillSnap_SETUP_ARCHIVE/AIDOCS/SKILL"
[ -f "$SARCH/SKILL_AUTO-PUSH.md" ] && pass "SKILL snapshotted into the archive" || fail "SKILL not snapshotted into archive"
grep -q 'CUSTOM_SKILL_MARKER' "$SARCH/SKILL_AUTO-PUSH.md" 2>/dev/null && pass "in-place customization preserved in the snapshot" || fail "customization not in the snapshot"
[ -f "$SS_25/AIDOCS/SKILL/SKILL_AUTO-PUSH.md" ] && grep -q 'CUSTOM_SKILL_MARKER' "$SS_25/AIDOCS/SKILL/SKILL_AUTO-PUSH.md" && pass "live SKILL kept (copy, not move)" || fail "live SKILL was moved, not copied"

echo "=== T49: migrate-archive sweeps legacy AIDOCS/SKILLS/ (plural) into the archive ==="
LS="$BASE/legacyskills"
LSENG="$(mk_proj "$LS" LsProj)"
# Lay the legacy plural directory the pre-engine 321 shape carried.
mkdir -p "$LS/AIDOCS/SKILLS"
printf 'legacy plural skill body\n' > "$LS/AIDOCS/SKILLS/SKILL_LEGACY.md"
node "$LSENG" migrate-archive --name LsProj >/dev/null 2>&1
[ ! -d "$LS/AIDOCS/SKILLS" ] && pass "migrate-archive swept the legacy AIDOCS/SKILLS/ out of the project tree" || fail "legacy AIDOCS/SKILLS/ left in the project tree"
[ -d "$LS/AIDOCS/LsProj_SETUP_ARCHIVE/AIDOCS/SKILLS_legacy" ] && pass "legacy SKILLS landed in the archive as SKILLS_legacy/" || fail "legacy SKILLS not in SKILLS_legacy/"
[ -f "$LS/AIDOCS/LsProj_SETUP_ARCHIVE/AIDOCS/SKILLS_legacy/SKILL_LEGACY.md" ] && pass "legacy SKILLS contents preserved in the archive" || fail "legacy SKILLS contents lost"
# Idempotent re-run: second invocation must not error even though there is nothing left to move.
node "$LSENG" migrate-archive --name LsProj >/dev/null 2>&1 && pass "migrate-archive re-run is idempotent (legacy SKILLS already moved)" || fail "migrate-archive re-run failed"

echo "=== T52: migrate-archive pre-flight auto-restores tracked files deleted in the worktree ==="
PF="$BASE/preflight"
mk_proj "$PF" PfProj >/dev/null
# Make it a real git repo so ls-files works
( cd "$PF" && git init --quiet && git config user.email t@t.t && git config user.name t && git add -A 2>/dev/null && git commit -q -m initial 2>/dev/null ) >/dev/null 2>&1
# Delete a tracked, migration-relevant file from the worktree only (still in HEAD)
rm "$PF/AGENTS.md"
[ ! -f "$PF/AGENTS.md" ] && pass "AGENTS.md deleted from worktree pre-archive" || fail "test setup: AGENTS.md not gone"
# Also delete a non-relevant tracked file - the pre-flight must NOT restore it
echo "stub" > "$PF/IRRELEVANT.txt"
( cd "$PF" && git add IRRELEVANT.txt && git commit -q -m irrelevant ) >/dev/null 2>&1
rm "$PF/IRRELEVANT.txt"
PFOUT="$(node "$PF/AIDOCS/tools/engine.mjs" migrate-archive --name PfProj 2>&1)"
echo "$PFOUT" | grep -q "pre-flight restored 1 tracked file" && pass "pre-flight reports the restored count" || fail "pre-flight did not report restore (output: $PFOUT)"
echo "$PFOUT" | grep -q "+ AGENTS.md" && pass "pre-flight names the restored file" || fail "pre-flight did not name AGENTS.md"
[ -f "$PF/AIDOCS/PfProj_SETUP_ARCHIVE/AGENTS.md" ] && pass "restored AGENTS.md got archived (not the empty scaffold)" || fail "restored AGENTS.md not archived"
[ ! -f "$PF/IRRELEVANT.txt" ] && pass "pre-flight left the non-migration deletion alone" || fail "pre-flight wrongly restored IRRELEVANT.txt"

echo "=== T53: migrate-archive writes MANIFEST.json; migrate-import --from-archive reads it ==="
MF="$BASE/manifest"
mk_proj "$MF" MfProj >/dev/null
# Lay a legacy-named data doc (the WD_ prefix + SESSION_HANDOFF infix) to test classification
mkdir -p "$MF/AIDOCS"
cat > "$MF/AIDOCS/WD_OLDPROJ_SESSION_HANDOFF_EXTENDED.md" <<'EOF'
# WD_OLDPROJ SESSION (depth)

## LIFO

### Archived legacy session entry one

Body of the legacy entry one.

### Archived legacy session entry two

Body of the legacy entry two.
EOF
cat > "$MF/AIDOCS/WD_OLDPROJ_MEMORY_EXTENDED.md" <<'EOF'
# WD_OLDPROJ MEMORY (depth)

## LIFO

### Archived legacy memory entry

Body of the legacy memory entry.
EOF
node "$MF/AIDOCS/tools/engine.mjs" migrate-archive --name MfProj >/dev/null 2>&1
MFMF="$MF/AIDOCS/MfProj_SETUP_ARCHIVE/MANIFEST.json"
[ -f "$MFMF" ] && pass "migrate-archive wrote MANIFEST.json into the archive" || fail "MANIFEST.json missing"
node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1]));process.exit(j.target_project_name==="MfProj" && j.source_project_name==="WD_OLDPROJ" && Array.isArray(j.moved) ? 0 : 1)' "$MFMF" && pass "MANIFEST.json carries target + detected source prefix (prefers non-target prefix)" || fail "MANIFEST.json missing target / source (heuristic picked the wrong prefix?)"
node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1]));const s=j.moved.find(m=>m.role==="session_extended"&&m.legacy_naming==="SESSION_HANDOFF");process.exit(s && s.old_prefix==="WD_OLDPROJ" ? 0 : 1)' "$MFMF" && pass "MANIFEST records SESSION_HANDOFF legacy_naming + WD_OLDPROJ prefix" || fail "MANIFEST classifyMove failed on legacy naming"
# Re-init the relay: migrate-archive carried _index.json into the archive, so init lays a
# fresh one (and the canonical scaffolds) before migrate-import can run against the registry.
mk_proj "$MF" MfProj >/dev/null
# migrate-import --from-archive resolves --from from MANIFEST
MFIOUT="$(node "$MF/AIDOCS/tools/engine.mjs" migrate-import --from-archive "AIDOCS/MfProj_SETUP_ARCHIVE" --skill updatesession --dry-run 2>&1)"
echo "$MFIOUT" | grep -q "resolved from manifest" && pass "migrate-import --from-archive reports resolution from manifest" || fail "migrate-import did not resolve from manifest (output: $MFIOUT)"
echo "$MFIOUT" | grep -q "WD_OLDPROJ_SESSION_HANDOFF_EXTENDED" && pass "migrate-import resolved the legacy-named source file via manifest" || fail "migrate-import did not pick the SESSION_HANDOFF file"

echo "=== T6: verdict allows leave on a protected path (ENV), still rejects move on it ==="
printf '[{"path":"AIDOCS/ENV/keys.md","type":"env","confidence":0.9,"action":"leave"}]\n' > "$BASE/v_leave.json"
node "$ENG" migrate-verdict --validate "$BASE/v_leave.json" >/dev/null 2>&1 && pass "leave on AIDOCS/ENV accepted" || fail "leave on AIDOCS/ENV wrongly rejected"
printf '[{"path":"AIDOCS/ENV/keys.md","type":"env","confidence":0.9,"action":"move"}]\n' > "$BASE/v_move.json"
node "$ENG" migrate-verdict --validate "$BASE/v_move.json" >/dev/null 2>&1 && fail "move on AIDOCS/ENV wrongly accepted" || pass "move on AIDOCS/ENV still rejected (containment holds)"

echo "=== T8: migrate-verdict --suggest drafts stray AI-state, skips protected/source ==="
SUGG="$PROJ/TEMP/suggest.json"
node "$ENG" migrate-verdict --suggest --out "$SUGG" >/dev/null 2>&1
grep -q '"\.cursor"' "$SUGG" && pass "migrate-verdict --suggest flags .cursor (move)" || fail ".cursor not suggested"
grep -q 'NOTES.md' "$SUGG" && pass "migrate-verdict --suggest flags NOTES.md (copy)" || fail "NOTES.md not suggested"
grep -q 'AIDOCS/ENV' "$SUGG" && fail "AIDOCS/ENV wrongly suggested" || pass "AIDOCS/ENV not suggested (protected)"
grep -q 'package.json' "$SUGG" && fail "package.json wrongly suggested" || pass "package.json left unlisted (source/config)"
node "$ENG" migrate-verdict --validate "$SUGG" >/dev/null 2>&1 && pass "suggested verdict validates clean" || fail "suggested verdict invalid"

echo "=== T8b: migrate-verdict --suggest --out is contained to the project root ==="
node "$ENG" migrate-verdict --suggest --out "$BASE/escape.json" >/dev/null 2>&1 && fail "out-of-root --out wrongly accepted" || pass "out-of-root --out rejected (containment)"
[ ! -f "$BASE/escape.json" ] && pass "no draft written outside the root" || fail "escape.json written outside the root"

echo "=== T8c: validate rejects an absolute verdict path on move ==="
printf '[{"path":"%s/NOTES.md","type":"notes","confidence":0.6,"action":"move"}]\n' "$PROJ" > "$PROJ/TEMP/v_abs.json"
node "$ENG" migrate-verdict --validate "$PROJ/TEMP/v_abs.json" >/dev/null 2>&1 && fail "absolute verdict path wrongly accepted" || pass "absolute verdict path rejected (must be relative)"

echo "=== T20: --name validation rejects path-bearing names (migrate-archive / migrate-restore / migrate-verdict) ==="
NV="$BASE/namevalid"
NVENG="$(mk_proj "$NV" NameValid)"
node "$NVENG" migrate-archive --name "../evil" >/dev/null 2>&1; RC=$?; [ "$RC" = "5" ] && pass "migrate-archive rejects ../evil (exit 5)" || fail "migrate-archive accepted a path-bearing name (exit $RC)"
node "$NVENG" migrate-restore --name "a/b" >/dev/null 2>&1; RC=$?; [ "$RC" != "0" ] && pass "migrate-restore rejects a/b (exit $RC)" || fail "migrate-restore accepted a/b"
printf '[]' > "$NV/TEMP/v.json"; node "$NVENG" migrate-verdict --apply "$NV/TEMP/v.json" --name "x;y" >/dev/null 2>&1; RC=$?; [ "$RC" != "0" ] && pass "migrate-verdict --apply rejects x;y (exit $RC)" || fail "migrate-verdict --apply accepted x;y"
