# 08-update-path.sh - the routine -Update path: context's one read, Current State overwrites,
# the Big-6 draft, mark, and drift, the exact-text ops, the watermark's slugs, route, an empty
# staging, and sync-backlog's opt-in.

FOUR_SECTIONS='{"op":"overwrite_section","file":"updatememory.memory","section":"Stack","body":"- s"},{"op":"overwrite_section","file":"updatememory.memory","section":"Architecture","body":"- a"},{"op":"overwrite_section","file":"updatememory.memory","section":"Environment","body":"- e"},{"op":"overwrite_section","file":"updatememory.memory","section":"Pipeline","body":"- p"}'

echo "=== T123: context reads the repository facts and the lane watermark in one call, and says none off a repository ==="
CX="$BASE/contextread"
CXENG="$(mk_proj "$CX" ContextRead)"
# The scratch tree sits inside the engine's own checkout, so a ceiling at $BASE keeps git
# from discovering that parent repository and proves the off-repository branch.
CEIL="$BASE"; command -v cygpath >/dev/null 2>&1 && CEIL="$(cygpath -m "$BASE")"
CXOUT0="$(GIT_CEILING_DIRECTORIES="$CEIL" node "$CXENG" context 2>&1)"
echo "$CXOUT0" | grep -q "repository: none" && pass "a project that is not a repository reads 'repository: none'" || fail "no 'repository: none' off a repository (output: $CXOUT0)"
echo "$CXOUT0" | grep -q "updatesession: never committed" && pass "the lane watermark rides along" || fail "the watermark did not print with the context"
git_baseline "$CX"
printf '{"actions":[{"op":"lifo_insert","file":"updatesession.session","section":"LIFO","bullet":"Context slug lands"}]}\n' > "$CX/AIDOCS/tools/staging/updatesession.json"
node "$CXENG" commit --skill updatesession >/dev/null 2>&1
CXOUT1="$(node "$CXENG" context --skill updatesession 2>&1)"
echo "$CXOUT1" | grep -q "repository: branch" && pass "the branch is named" || fail "no branch line (output: $CXOUT1)"
echo "$CXOUT1" | grep -q "baseline" && pass "the recent subjects print" || fail "the commit subject did not print"
echo "$CXOUT1" | grep -q "context-slug-lands" && pass "the committed slug prints under the lane" || fail "the slug did not print"
echo "$CXOUT1" | grep -q "updatememory:" && fail "--skill leaked the other lane" || pass "--skill restricts the watermark to the named lane"
node "$CXENG" context --skill bogus >/dev/null 2>&1; CXBAD=$?
[ "$CXBAD" = "11" ] && pass "context rejects a bad --skill with exit 11" || fail "context bad-skill exit was $CXBAD (expected 11)"

echo "=== T146: context cuts each commit subject to 100 characters and prints both lanes with no --skill ==="
git -C "$CX" -c user.email=t@t.t -c user.name=t -c commit.gpgsign=false commit -q --allow-empty -m "$(printf 'x%.0s' $(seq 1 300))"
CXOUT2="$(node "$CXENG" context 2>&1)"
echo "$CXOUT2" | grep -q "xxx\.\.\.$" && pass "a 300-character subject prints cut, ending in ..." || fail "the long subject was not cut (output: $CXOUT2)"
[ "$(printf '%s\n' "$CXOUT2" | awk 'length($0) > 110' | wc -l)" = "0" ] && pass "no context line runs past the cut" || fail "a context line runs past 110 characters"
echo "$CXOUT2" | grep -q "^updatesession:" && echo "$CXOUT2" | grep -q "^updatememory:" && pass "with no --skill, both lanes print (the -Update chain's one call)" || fail "context without --skill did not print both lanes"

echo "=== T99: overwrite_section on Current State DISCARDS the prior snapshot (no demotion) ==="
CS="$BASE/curstate"
CSENG="$(mk_proj "$CS" CurState)"
# Lay a Current State with bullets, then overwrite it. The old engine demoted these into LIFO.
printf '# CurState - SESSION\n\n**Purpose:** t.\n\n## Current State\n\n- Stack: OldFramework 1.0\n- Branch: main\n\n---\n\n## LIFO\n\n- an existing real event\n' > "$CS/AIDOCS/CurState_SESSION.md"
printf '{"actions":[{"op":"overwrite_section","file":"updatesession.session","section":"Current State","body":"- Stack: NewFramework 2.0\\n- Branch: main"}]}\n' > "$CS/AIDOCS/tools/staging/updatesession.json"
node "$CSENG" commit --skill updatesession >/dev/null 2>&1
grep -q "NewFramework 2.0" "$CS/AIDOCS/CurState_SESSION.md" && pass "the new Current State landed" || fail "Current State was not overwritten"
grep -q "OldFramework 1.0" "$CS/AIDOCS/CurState_SESSION.md" && fail "THE DRIFT GENERATOR IS BACK: the outgoing snapshot survived into the file" || pass "the outgoing snapshot was DISCARDED, not demoted into LIFO"
grep -q "Last State:" "$CS/AIDOCS/CurState_SESSION.md" && fail "the **Last State:** marker was written" || pass "no **Last State:** marker anywhere"

echo "=== T100: a real LIFO event is untouched by a Current State overwrite ==="
grep -q "an existing real event" "$CS/AIDOCS/CurState_SESSION.md" && pass "existing LIFO history preserved" || fail "the Current State overwrite ate the LIFO"

echo "=== T101: first overwrite over the placeholder still works (no prior bullets) ==="
CS2="$BASE/curstate2"
CS2ENG="$(mk_proj "$CS2" CurState2)"
printf '{"actions":[{"op":"overwrite_section","file":"updatesession.session","section":"Current State","body":"- Stack: Fresh"}]}\n' > "$CS2/AIDOCS/tools/staging/updatesession.json"
node "$CS2ENG" commit --skill updatesession >/dev/null 2>&1
grep -q "Stack: Fresh" "$CS2/AIDOCS/CurState2_SESSION.md" && pass "placeholder Current State overwrites cleanly" || fail "first overwrite failed"

echo "=== T9: bigsix drafts Stack and Pipeline from package.json ==="
BX="$BASE/bigsixdraft"
BXENG="$(mk_proj "$BX" BigSixDraft)"
printf '{"name":"draft","private":true,"engines":{"node":">=22"},"devDependencies":{"typescript":"^6"},"scripts":{"build":"tsc","lint":"eslint src"}}' > "$BX/package.json"
BXOUT="$(node "$BXENG" bigsix --suggest 2>&1)"
echo "$BXOUT" | grep -q 'Language: TypeScript' && pass "bigsix detects TypeScript" || fail "bigsix missed TypeScript (output: $BXOUT)"
echo "$BXOUT" | grep -q 'npm run build' && pass "bigsix lists the build script" || fail "bigsix missed the build script"

echo "=== T109: Big-6 stamp requires ALL FOUR code-bound sections, not any one ==="
# Stamping on one section would let a lean gap-fill of a single empty section certify three
# populated (and possibly stale) ones as current - the exact blind spot the check exists for.
B6="$BASE/bigsix"
B6ENG="$(mk_proj "$B6" BigSix)"
printf '{"name":"bigsix","dependencies":{"left-pad":"1.0.0"}}\n' > "$B6/package.json"
printf '{"actions":[{"op":"overwrite_section","file":"updatememory.memory","section":"Stack","body":"- just one section"}]}\n' > "$B6/AIDOCS/tools/staging/updatememory.json"
node "$B6ENG" commit --skill updatememory >/dev/null 2>&1; B6C=$?
[ "$B6C" = "0" ] || fail "the one-section commit itself failed (exit $B6C)"
grep -q "bigsix" "$B6/AIDOCS/tools/state.json" && fail "a ONE-section write stamped the whole Big-6 as current" || pass "a partial Big-6 write does not stamp the mark"
printf '{"actions":[%s]}\n' "$FOUR_SECTIONS" > "$B6/AIDOCS/tools/staging/updatememory.json"
node "$B6ENG" commit --skill updatememory >/dev/null 2>&1
grep -q "bigsix" "$B6/AIDOCS/tools/state.json" && pass "a full four-section re-derivation stamps the mark" || fail "a complete Big-6 write did not stamp"
grep -q '"hash"' "$B6/AIDOCS/tools/state.json" && fail "the Big-6 mark records a hash (no recorded fingerprints, anywhere)" || pass "the Big-6 mark is the dependency-name list, no hash"
grep -q '"left-pad"' "$B6/AIDOCS/tools/state.json" && pass "the mark names the dependency it was derived against" || fail "the mark does not carry the dependency names"
node "$B6ENG" doctor 2>&1 | grep -A1 "Big-6 drift" | grep -q "ok" && pass "the fresh mark clears the drift warning" || fail "drift still warns right after a full derivation"
# A version bump must be SILENT. An added package must be LOUD.
printf '{"name":"bigsix","dependencies":{"left-pad":"9.9.9"}}\n' > "$B6/package.json"
node "$B6ENG" doctor 2>&1 | grep -A1 "Big-6 drift" | grep -q "ok" && pass "a version bump does NOT trip drift (names only)" || fail "a version bump falsely tripped Big-6 drift"
printf '{"name":"bigsix","dependencies":{"left-pad":"9.9.9","react":"19.0.0"}}\n' > "$B6/package.json"
node "$B6ENG" doctor 2>&1 | grep -q "added: react" && pass "an added package trips drift" || fail "an added package did not trip drift"
printf '{"name":"bigsix","dependencies":{"react":"19.0.0"}}\n' > "$B6/package.json"
node "$B6ENG" doctor 2>&1 | grep -q "removed: left-pad" && pass "a removed package is named, which a hash could never do" || fail "a removed package was not named"

echo "=== T110: sync-backlog is inert when unset, refuses garbage, never invents a target ==="
BK="$BASE/backlog"
BKENG="$(mk_proj "$BK" Backlog)"
node "$BKENG" sync-backlog 2>&1 | grep -q "mirror is off" && pass "unset backlog_issue is a clean no-op" || fail "sync-backlog was not inert when unset"
for BAD in '"5"' 'true' '-3' '[5]' '0'; do
  node -e 'const fs=require("fs"),f=process.argv[1];const j=JSON.parse(fs.readFileSync(f));j.integrations={backlog_issue:JSON.parse(process.argv[2])};fs.writeFileSync(f,JSON.stringify(j,null,2)+"\n")' "$BK/AIDOCS/_index.json" "$BAD"
  OUTB="$(node "$BKENG" sync-backlog 2>&1)"
  echo "$OUTB" | grep -qE "must be a positive integer|mirror is off" || fail "sync-backlog accepted a malformed target ($BAD) and may have reached gh"
done
pass "malformed backlog_issue values are refused, gh is never invoked"

echo "=== T135: a Cargo subtable names one package, an emptied manifest still reads as drift, and a legacy mark says what it is ==="
TM="$BASE/tomlsix"
TMENG="$(mk_proj "$TM" TomlSix)"
reg_set "$TM" bigsix '{"dep_manifest":"Cargo.toml"}'
printf '[package]\nname = "tomlsix"\nversion = "0.1.0"\n\n[dependencies]\nserde = "1"\n' > "$TM/Cargo.toml"
printf '{"actions":[%s]}\n' "$FOUR_SECTIONS" > "$TM/AIDOCS/tools/staging/updatememory.json"
node "$TMENG" commit --skill updatememory >/dev/null 2>&1
printf '[package]\nname = "tomlsix"\nversion = "0.1.0"\n\n[dependencies]\nserde = "1"\n\n[dependencies.tokio]\nversion = "1"\nfeatures = ["full"]\n' > "$TM/Cargo.toml"
TMOUT="$(node "$TMENG" doctor 2>&1)"
echo "$TMOUT" | grep -q "added: tokio" && pass "a dependency subtable names its one package" || fail "the subtable package was not seen (output: $TMOUT)"
echo "$TMOUT" | grep -q "added: .*version\|added: .*features" && fail "the subtable's settings were read as packages" || pass "the subtable's settings are not packages"
printf '[package]\nname = "tomlsix"\nversion = "0.1.0"\n' > "$TM/Cargo.toml"
node "$TMENG" doctor 2>&1 | grep -q "removed: serde" && pass "a manifest emptied of dependencies reads as drift, not as silence" || fail "removing the last dependency went unseen"
node -e 'const fs=require("fs"),f=process.argv[1];const s=JSON.parse(fs.readFileSync(f));s.updatememory.bigsix={hash:"abc",derived_at:"x"};fs.writeFileSync(f,JSON.stringify(s,null,2)+"\n")' "$TM/AIDOCS/tools/state.json"
node "$TMENG" doctor 2>&1 | grep -q "predates the names-only schema" && pass "a mark laid by an older engine is named for what it is, not read as all-added" || fail "a legacy mark was misread"

echo "=== T137b: a pyproject optional group names its packages ==="
PY="$BASE/pysix"
PYENG="$(mk_proj "$PY" PySix)"
reg_set "$PY" bigsix '{"dep_manifest":"pyproject.toml"}'
printf '[project]\nname = "pysix"\nversion = "0.1.0"\ndependencies = [\n  "requests>=2",\n]\n' > "$PY/pyproject.toml"
printf '{"actions":[%s]}\n' "$FOUR_SECTIONS" > "$PY/AIDOCS/tools/staging/updatememory.json"
node "$PYENG" commit --skill updatememory >/dev/null 2>&1
printf '[project]\nname = "pysix"\nversion = "0.1.0"\ndependencies = [\n  "requests>=2",\n]\n\n[project.optional-dependencies]\ntest = ["pytest", "coverage[toml]"]\n' > "$PY/pyproject.toml"
PYOUT="$(node "$PYENG" doctor 2>&1)"
echo "$PYOUT" | grep -q "added: coverage, pytest" && pass "an optional group names its packages, sorted" || fail "the optional group's packages were not seen (output: $PYOUT)"
echo "$PYOUT" | grep -q "added: .*\btest\b" && fail "the group name was read as a package" || pass "the group name is not a package"

echo "=== T144: amend_text rewrites one exact passage and leaves the rest of the section byte for byte ==="
AT="$BASE/amendtext"
ATENG="$(mk_proj "$AT" AmendText)"
ATMEM="$AT/AIDOCS/AmendText_MEMORY.md"
printf '# AmendText - MEMORY\n\n**Purpose:** t.\n\n## Stack\n\nNode 20 runs the engine. Tests use jest.\nThe build is plain tsc.\n\n---\n\n## LIFO\n\n- an observation\n' > "$ATMEM"
printf '{"actions":[{"op":"amend_text","file":"updatememory.memory","section":"Stack","find":"Tests use jest.","with":"Tests use node --test, $& kept literal."}]}\n' > "$AT/AIDOCS/tools/staging/updatememory.json"
cp "$ATMEM" "$AT/before.md"
node "$ATENG" commit --skill updatememory >/dev/null 2>&1; ATX=$?
[ "$ATX" = "0" ] && grep -q 'Tests use node --test, \$& kept literal\.' "$ATMEM" && pass "the passage was replaced, \$& taken literally" || fail "amend_text did not land (exit $ATX)"
[ "$(diff "$AT/before.md" "$ATMEM" | grep -c '^[<>]')" = "2" ] && pass "one line changed, every other byte kept" || fail "amend_text touched more than its passage"
printf '{"actions":[{"op":"amend_text","file":"updatememory.memory","section":"Stack","find":"e","with":"E"}]}\n' > "$AT/AIDOCS/tools/staging/updatememory.json"
cp "$ATMEM" "$AT/before.md"
node "$ATENG" commit --skill updatememory >/dev/null 2>&1; ATX=$?
[ "$ATX" = "16" ] && cmp -s "$AT/before.md" "$ATMEM" && pass "a passage found many times refuses (exit 16) and writes nothing" || fail "a repeated find was not refused (exit $ATX)"
printf '{"actions":[{"op":"amend_text","file":"updatememory.memory","section":"Stack","find":"Rust","with":"Go"}]}\n' > "$AT/AIDOCS/tools/staging/updatememory.json"
node "$ATENG" commit --skill updatememory >/dev/null 2>&1; ATX=$?
[ "$ATX" = "16" ] && pass "a passage that is not there refuses (exit 16)" || fail "a missing find was not refused (exit $ATX)"
printf '{"actions":[{"op":"amend_text","file":"updatememory.memory_extended","section":"Stack","find":"a"}]}\n' > "$AT/AIDOCS/tools/staging/updatememory.json"
ATV="$(node "$ATENG" validate --skill updatememory 2>&1)"; ATX=$?
[ "$ATX" = "13" ] && echo "$ATV" | grep -q "needs a with string" && echo "$ATV" | grep -q "works on a main file" && pass "validate names the missing with and the EXTENDED target" || fail "validate let a malformed amend_text through (exit $ATX)"

echo "=== T145: confirm_section re-judges a true section without retyping it, and lays the mark beside rewrites and amends ==="
CF="$BASE/confirm"
CFENG="$(mk_proj "$CF" Confirm)"
CFMEM="$CF/AIDOCS/Confirm_MEMORY.md"
printf '{"actions":[{"op":"confirm_section","file":"updatememory.memory","section":"Stack"}]}\n' > "$CF/AIDOCS/tools/staging/updatememory.json"
CFOUT="$(node "$CFENG" commit --skill updatememory 2>&1)"; CFX=$?
[ "$CFX" = "16" ] && echo "$CFOUT" | grep -q "still a placeholder" && pass "a placeholder section cannot be confirmed (exit 16)" || fail "a placeholder was confirmed (exit $CFX)"
printf '{"name":"confirm","dependencies":{"left-pad":"1.0.0"}}\n' > "$CF/package.json"
printf '{"actions":[%s]}\n' "$FOUR_SECTIONS" > "$CF/AIDOCS/tools/staging/updatememory.json"
node "$CFENG" commit --skill updatememory >/dev/null 2>&1
printf '{"name":"confirm","dependencies":{"left-pad":"1.0.0","react":"19.0.0"}}\n' > "$CF/package.json"
node "$CFENG" doctor 2>&1 | grep -q "added: react" || fail "fixture: the dependency change did not trip drift"
cp "$CFMEM" "$CF/before.md"
printf '{"actions":[{"op":"overwrite_section","file":"updatememory.memory","section":"Stack","body":"- s with react"},{"op":"amend_text","file":"updatememory.memory","section":"Architecture","find":"- a","with":"- a, re-read"},{"op":"confirm_section","file":"updatememory.memory","section":"Environment"},{"op":"confirm_section","file":"updatememory.memory","section":"Pipeline"}]}\n' > "$CF/AIDOCS/tools/staging/updatememory.json"
node "$CFENG" commit --skill updatememory >/dev/null 2>&1; CFX=$?
[ "$CFX" = "0" ] && node "$CFENG" doctor 2>&1 | grep -A1 "Big-6 drift" | grep -q "ok" && pass "a rewrite, an amend, and two confirms lay the mark together" || fail "the mixed re-judge did not lay the mark (exit $CFX)"
[ "$(diff "$CF/before.md" "$CFMEM" | grep -c '^[<>]')" = "4" ] && pass "the confirmed sections were not touched" || fail "confirm_section changed the file"
printf '{"name":"confirm","dependencies":{"left-pad":"1.0.0","react":"19.0.0","zod":"3.0.0"}}\n' > "$CF/package.json"
printf '{"actions":[{"op":"confirm_section","file":"updatememory.memory","section":"Environment"},{"op":"confirm_section","file":"updatememory.memory","section":"Pipeline"}]}\n' > "$CF/AIDOCS/tools/staging/updatememory.json"
node "$CFENG" commit --skill updatememory >/dev/null 2>&1
node "$CFENG" doctor 2>&1 | grep -q "added: zod" && pass "confirming two sections does not lay the mark" || fail "a partial confirm stamped the whole Big-6"
printf '{"actions":[{"op":"confirm_section","file":"updatememory.memory","section":"Overview"}]}\n' > "$CF/AIDOCS/tools/staging/updatememory.json"
node "$CFENG" validate --skill updatememory 2>&1 | grep -q "confirm_section takes updatememory.memory and one of" && pass "a section outside the code-bound four is refused" || fail "confirm_section took a narrative section"

echo "=== T147: a long bullet's slug is stored cut to its opening words, and an old long slug prints cut ==="
SL="$BASE/slugclip"
SLENG="$(mk_proj "$SL" SlugClip)"
LONG="The release lane measured after the delivery an update from the main branch is live on the production channel for every build testers held"
FULL="$(printf '%s' "$LONG" | tr 'A-Z' 'a-z' | sed 's/[^a-z0-9 -]//g; s/  */-/g')"
printf '{"actions":[{"op":"lifo_insert","file":"updatesession.session","section":"LIFO","bullet":"%s"}]}\n' "$LONG" > "$SL/AIDOCS/tools/staging/updatesession.json"
node "$SLENG" commit --skill updatesession >/dev/null 2>&1
STORED="$(node -e 'console.log(JSON.parse(require("fs").readFileSync(process.argv[1],"utf8")).updatesession.recent_captured[0])' "$SL/AIDOCS/tools/state.json")"
[ "${#STORED}" -le 60 ] && pass "the stored slug is 60 characters or fewer (${#STORED})" || fail "the stored slug runs ${#STORED} characters"
case "$FULL" in "$STORED"-*) pass "the stored slug ends on a word boundary of the full slug" ;; *) fail "the stored slug is not a word-boundary prefix ($STORED)" ;; esac
node -e 'const fs=require("fs"),f=process.argv[1];const s=JSON.parse(fs.readFileSync(f));s.updatememory={runs:1,last_committed_at:"2026-01-01T00:00:00.000Z",recent_captured:["word-".repeat(40)+"end"]};fs.writeFileSync(f,JSON.stringify(s,null,2)+"\n")' "$SL/AIDOCS/tools/state.json"
SLW="$(node "$SLENG" watermark --skill updatememory 2>&1)"
[ "$(printf '%s\n' "$SLW" | awk 'length($0) > 70' | wc -l)" = "0" ] && pass "a long slug from an older engine prints cut" || fail "watermark printed a long legacy slug whole"

echo "=== T69: watermark command surfaces last_committed_at + recent_captured (AI's where-did-I-leave-off lookup) ==="
WM="$BASE/watermark"
WMENG="$(mk_proj "$WM" WmProj)"
# Before any commit: both lanes report 'never committed'
WMOUT0="$(node "$WMENG" watermark 2>&1)"
echo "$WMOUT0" | grep -q "updatesession: never committed" && pass "watermark reports never-committed for updatesession on fresh init" || fail "watermark did not report never-committed (output: $WMOUT0)"
echo "$WMOUT0" | grep -q "updatememory: never committed" && pass "watermark reports never-committed for updatememory on fresh init" || fail "watermark did not report never-committed for memory"
# Stage and commit a lifo_insert; watermark should now print the timestamp + the slug
printf '{"actions":[{"op":"lifo_insert","file":"updatesession.session","section":"LIFO","bullet":"First watermark slug"}]}\n' > "$WM/AIDOCS/tools/staging/updatesession.json"
node "$WMENG" commit --skill updatesession >/dev/null 2>&1
WMOUT1="$(node "$WMENG" watermark --skill updatesession 2>&1)"
echo "$WMOUT1" | grep -q "last_committed_at:" && pass "watermark prints last_committed_at after a commit" || fail "watermark missing last_committed_at (output: $WMOUT1)"
echo "$WMOUT1" | grep -q "first-watermark-slug" && pass "watermark surfaces the slug of the committed lifo bullet" || fail "watermark missing the bullet slug (output: $WMOUT1)"
# --skill filter restricts output
echo "$WMOUT1" | grep -q "updatememory:" && fail "watermark --skill updatesession leaked updatememory output" || pass "watermark --skill restricts output to the named lane"
# Bad --skill rejects
node "$WMENG" watermark --skill bogus >/dev/null 2>&1; WMBAD=$?
[ "$WMBAD" = "11" ] && pass "watermark rejects bad --skill with exit 11" || fail "watermark bad-skill exit was $WMBAD (expected 11)"

echo "=== T70: commit stamps recent_captured (newest first, rolling window), older slugs survive a second run ==="
FP="$BASE/fingerprints"
FPENG="$(mk_proj "$FP" FpProj)"
# First commit lays one slug
printf '{"actions":[{"op":"lifo_insert","file":"updatesession.session","section":"LIFO","bullet":"Alpha entry"}]}\n' > "$FP/AIDOCS/tools/staging/updatesession.json"
node "$FPENG" commit --skill updatesession >/dev/null 2>&1
node "$FPENG" state 2>&1 | grep -q '"alpha-entry"' && pass "first commit records the slug in recent_captured" || fail "alpha-entry slug missing from state after first commit"
node "$FPENG" state 2>&1 | grep -q '"recent_captured"' && pass "first commit writes the canonical recent_captured key (not the legacy last_captured)" || fail "state.json missing recent_captured key after first commit"
# Second commit (different bullet) - newer slug ends up first, older one survives
printf '{"actions":[{"op":"lifo_insert","file":"updatesession.session","section":"LIFO","bullet":"Beta event"}]}\n' > "$FP/AIDOCS/tools/staging/updatesession.json"
node "$FPENG" commit --skill updatesession >/dev/null 2>&1
FP_STATE="$(node "$FPENG" state 2>&1)"
# Newer slug ordered before the older one
NEWPOS=$(echo "$FP_STATE" | grep -n 'beta-event' | head -1 | cut -d: -f1)
OLDPOS=$(echo "$FP_STATE" | grep -n 'alpha-entry' | head -1 | cut -d: -f1)
[ -n "$NEWPOS" ] && [ -n "$OLDPOS" ] && [ "$NEWPOS" -lt "$OLDPOS" ] && pass "second commit prepends the new slug (newest first), older slug survives" || fail "slug ordering wrong (alpha at $OLDPOS, beta at $NEWPOS)"

echo "=== T148: route resolves a flag in any case to its body, gates, and file map, and writes nothing ==="
RT="$BASE/route"
RTENG="$(mk_proj "$RT" RouteProj)"
rm -f "$RT/AIDOCS/tools/state.json"
RTOUT="$(node "$RTENG" route -update-session 2>&1)"; RTX=$?
[ "$RTX" = "0" ] && echo "$RTOUT" | grep -q "route: -UpdateSession -> ./AIDOCS/SKILL/SKILL_UPDATE-SESSION.md" && pass "a hyphenated lowercase flag resolves to its body" || fail "route did not resolve (exit $RTX, output: $RTOUT)"
echo "$RTOUT" | grep -q "project: RouteProj, not graduated, reconcile_pending: false" && pass "the gates print on one line" || fail "the gate line is missing (output: $RTOUT)"
echo "$RTOUT" | grep -q "updatesession.session: ./AIDOCS/RouteProj_SESSION.md" && pass "the file map prints the lanes' paths" || fail "the file map is missing (output: $RTOUT)"
[ ! -f "$RT/AIDOCS/tools/state.json" ] && pass "route wrote nothing" || fail "route created state.json"
node "$RTENG" state --set-reconcile >/dev/null 2>&1
node "$RTENG" route -Update 2>&1 | grep -q "reconcile_pending: true" && pass "a set gate shows in the route line" || fail "route did not read the reconcile gate"
RTBAD="$(node "$RTENG" route -Nope 2>&1)"; RTX=$?
[ "$RTX" = "2" ] && echo "$RTBAD" | grep -q "Available: .*-UpdateSession" && pass "an unknown flag exits 2 and lists the flags" || fail "an unknown flag was not refused (exit $RTX)"

echo "=== T149: an empty staging commits, so a no-change lane still moves its watermark ==="
ES="$BASE/emptystage"
ESENG="$(mk_proj "$ES" EmptyStage)"
printf '{"actions":[]}\n' > "$ES/AIDOCS/tools/staging/updatememory.json"
node "$ESENG" commit --skill updatememory >/dev/null 2>&1; ESX=$?
[ "$ESX" = "0" ] && pass "an empty staging commits (exit 0)" || fail "an empty staging was refused (exit $ESX)"
node "$ESENG" watermark --skill updatememory 2>&1 | grep -q "last_committed_at:" && pass "the lane's watermark moved" || fail "no watermark after an empty commit"
[ ! -f "$ES/AIDOCS/tools/staging/updatememory.json" ] && pass "the staging file was cleared" || fail "the empty staging file was left behind"
