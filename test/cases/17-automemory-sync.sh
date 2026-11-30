# 17-automemory-sync.sh - the two-way sync between upstream's rules, the seed, and the runtime:
# the newest body wins and a replaced one is snapshotted, project rules and the profile stay and
# promote, a dry run counts what the real one does, and doctor names homes out of step.

echo "=== T102: upgrade mirrors upstream rules into the EXTERNAL runtime, not just the seed ==="
AM="$BASE/automem"
AMENG="$(mk_proj "$AM" AutoMem)"
AMRT="$BASE/automem-runtime"          # stands in for ~/.claude/projects/<slug>/memory
mkdir -p "$AMRT"
set_runtime "$AM" "$AMRT"
# The project is running a STALE copy of a shared rule, in both homes.
printf -- '---\nname: feedback-code-comments\ndescription: stale\n---\n\nSTALE RULE BODY\n' > "$AM/AIDOCS/automemory/feedback_code_comments.md"
printf -- '---\nname: feedback-code-comments\ndescription: stale\n---\n\nSTALE RULE BODY\n' > "$AMRT/feedback_code_comments.md"
# A rule the project authored itself. Upstream has never heard of it.
printf -- '---\nname: reference-project-thing\ndescription: ours\n---\n\nPROJECT OWN RULE\n' > "$AMRT/reference_project_thing.md"
# The project's rule index points at its own rule alongside the shared ones.
printf -- '- [Code comments](feedback_code_comments.md) - stale hook.\n- [Project thing](reference_project_thing.md) - ours, upstream does not ship it.\n' > "$AMRT/MEMORY.md"
# The project renamed the seed's placeholder profile to its own, which is what a real
# project does at setup. Upgrade must not resurrect the placeholder alongside it.
rm -f "$AM/AIDOCS/automemory/user_name.md"
printf -- '---\nname: user-profile-real\ndescription: real\n---\n\nREAL USER\n' > "$AM/AIDOCS/automemory/user_real.md"

SRC_AM="$BASE/automem-src"
mk_src "$SRC_AM" --version 9.9.9 --empty-manifest >/dev/null 2>&1
mkdir -p "$AM/INSTALL"; cp -r "$SRC_AM" "$AM/INSTALL/engine"
AMOUT="$(node "$AMENG" upgrade 2>&1)"

grep -q "STALE RULE BODY" "$AM/AIDOCS/automemory/feedback_code_comments.md" && fail "the seed kept the stale rule" || pass "seed rule refreshed from upstream"
grep -q "STALE RULE BODY" "$AMRT/feedback_code_comments.md" && fail "THE RUNTIME KEPT THE STALE RULE - the fix landed in the repo and changed nothing the AI reads" || pass "RUNTIME rule refreshed from upstream (the whole point)"

echo "=== T103: a project-authored rule survives the force-copy (no upstream counterpart) ==="
grep -q "PROJECT OWN RULE" "$AMRT/reference_project_thing.md" && pass "project-authored rule survived" || fail "the force-copy deleted a project-authored rule"

echo "=== T122: a project rule written in the runtime is promoted into the tracked seed, pointer included ==="
grep -q "PROJECT OWN RULE" "$AM/AIDOCS/automemory/reference_project_thing.md" && pass "the runtime-only rule now sits in the seed (versioned, restored on a fresh machine)" || fail "a runtime-only project rule never reached the seed"
grep -q "reference_project_thing.md" "$AM/AIDOCS/automemory/MEMORY.md" && pass "the seed index gained the promoted rule's pointer" || fail "the seed index has no pointer to the promoted rule"
echo "$AMOUT" | grep -q "1 promoted to the seed" && pass "the run reports the promotion" || fail "the promotion was not reported (output: $AMOUT)"
grep -q "REAL USER" "$AMRT/user_real.md" && pass "a seed-only profile is laid into the runtime write-if-missing (the fresh-machine case)" || fail "the seed-only profile did not reach the runtime"
# A filled profile in the runtime retires the seed's placeholder, the one removal the sync makes.
PF="$BASE/profilefill"
PFENG="$(mk_proj "$PF" ProfileFill)"
PFRT="$BASE/profilefill-runtime"; mkdir -p "$PFRT"
set_runtime "$PF" "$PFRT"
printf -- '---\nname: user-profile-real\ndescription: real\n---\n\nFILLED USER\n' > "$PFRT/user_real.md"
printf -- '- [User profile](user_real.md) - filled.\n' > "$PFRT/MEMORY.md"
mkdir -p "$PF/INSTALL"; cp -r "$SRC_AM" "$PF/INSTALL/engine"
PFOUT="$(node "$PFENG" upgrade 2>&1)"
grep -q "FILLED USER" "$PF/AIDOCS/automemory/user_real.md" && pass "the filled profile was promoted into the seed" || fail "the filled profile did not reach the seed"
[ ! -f "$PF/AIDOCS/automemory/user_name.md" ] && pass "the seed's placeholder profile retired" || fail "the seed still carries user_name.md beside the filled profile"
echo "$PFOUT" | grep -q "placeholder retired" && pass "the retirement is reported" || fail "the retirement was silent (output: $PFOUT)"
grep -q "user_name.md" "$PF/AIDOCS/automemory/MEMORY.md" && fail "the seed index still points at the retired placeholder" || pass "the seed index dropped the placeholder pointer"
grep -q "user_real.md" "$PF/AIDOCS/automemory/MEMORY.md" && pass "the seed index points at the filled profile" || fail "the seed index has no pointer to the filled profile"
PFDOC="$(node "$PFENG" doctor 2>&1)"
echo "$PFDOC" | grep -q "^doctor:" || fail "doctor reached no verdict after the promotion (output: $PFDOC)"
echo "$PFDOC" | grep -q "rule index points at" && fail "doctor reports a dangling pointer after the promotion" || pass "doctor reads both indexes clean after the promotion"

echo "=== T104: project-owned files are NOT overwritten (rule index, user profile) ==="
grep -q "reference_project_thing.md" "$AMRT/MEMORY.md" && pass "the rule index kept the project's own pointer" || fail "the index overwrite deleted the project's pointer to its own rule"
grep -q "feedback_case_convention.md" "$AMRT/MEMORY.md" && pass "the rule index gained the new upstream rule" || fail "index reconcile did not add the new upstream rule"
grep -q "stale hook" "$AMRT/MEMORY.md" && fail "the index kept the stale upstream hook text" || pass "upstream hook text refreshed in the index"
grep -q "REAL USER" "$AM/AIDOCS/automemory/user_real.md" && pass "the project's user profile survived" || fail "the user profile was clobbered"
[ ! -f "$AM/AIDOCS/automemory/user_name.md" ] && pass "the placeholder user profile was NOT injected" || fail "upgrade injected the seed's placeholder user_name.md"

echo "=== T107: an OLDER project rule under a name upstream now ships is replaced, named, and snapshotted ==="
# Newer wins, so the project's copy loses only when upstream's is newer, and the run names what
# it replaced so the user can reach for the snapshot. A silent clobber is the unacceptable version.
CO="$BASE/collide"
COENG="$(mk_proj "$CO" Collide)"
CORT="$BASE/collide-runtime"; mkdir -p "$CORT"
set_runtime "$CO" "$CORT"
# The project invented its OWN rule under a name upstream is about to ship.
printf -- '---\nname: feedback-case-convention\ndescription: ours\n---\n\nHOMEGROWN CASE RULE\n' > "$CO/AIDOCS/automemory/feedback_case_convention.md"
printf -- '---\nname: feedback-case-convention\ndescription: ours\n---\n\nHOMEGROWN CASE RULE\n' > "$CORT/feedback_case_convention.md"
touch -d "2020-01-01 00:00:00" "$CO/AIDOCS/automemory/feedback_case_convention.md" "$CORT/feedback_case_convention.md"
SRC_CO="$BASE/collide-src"
mk_src "$SRC_CO" --version 9.9.9 --empty-manifest >/dev/null 2>&1
mkdir -p "$CO/INSTALL"; cp -r "$SRC_CO" "$CO/INSTALL/engine"
COOUT="$(node "$COENG" upgrade 2>&1)"
grep -q "HOMEGROWN CASE RULE" "$CORT/feedback_case_convention.md" && fail "upstream's newer body did not win" || pass "upstream's newer body wins the collision"
echo "$COOUT" | grep -q "replaced the runtime's feedback_case_convention.md" && pass "the run NAMED the replaced rule (not a silent clobber)" || fail "a project rule was overwritten SILENTLY - the user has no idea to reach for the snapshot"
grep -q "HOMEGROWN CASE RULE" "$CO/TEMP/engine-backup-pre-upgrade/AIDOCS/automemory/feedback_case_convention.md" && pass "the prior seed body is recoverable from the pre-upgrade snapshot" || fail "no recovery net for the overwritten seed rule"
grep -q "HOMEGROWN CASE RULE" "$CO/TEMP/engine-backup-pre-upgrade/runtime-automemory/feedback_case_convention.md" && pass "the prior runtime body is in the snapshot too" || fail "the runtime body was replaced with no snapshot"

echo "=== T132: sync-automemory runs the two-way step on demand, so a reconcile pass does not wait for an upgrade ==="
printf -- '---\nname: project-newfact\ndescription: ours\n---\n\nNEW PROJECT FACT\n' > "$AMRT/project_newfact.md"
printf -- '- [New fact](project_newfact.md) - ours.\n' >> "$AMRT/MEMORY.md"
node "$AMENG" sync-automemory --dry-run 2>&1 | grep -q "1 promoted to the seed" && pass "the dry run reports the pending promotion" || fail "the dry run did not report the promotion"
[ ! -f "$AM/AIDOCS/automemory/project_newfact.md" ] && pass "the dry run wrote nothing" || fail "the dry run wrote to the seed"
SAOUT="$(node "$AMENG" sync-automemory 2>&1)"; SAE=$?
[ "$SAE" = "0" ] && grep -q "NEW PROJECT FACT" "$AM/AIDOCS/automemory/project_newfact.md" && pass "the runtime rule reached the seed without an upgrade" || fail "sync-automemory did not promote the rule (exit $SAE, output: $SAOUT)"
grep -q "project_newfact.md" "$AM/AIDOCS/automemory/MEMORY.md" && pass "the seed index carries the new pointer" || fail "the seed index has no pointer to the promoted rule"
node "$AMENG" sync-automemory 2>&1 | grep -q "already in step" && pass "a second run is a clean no-op" || fail "the second run was not a no-op"

echo "=== T134: the placeholder profile reaches an empty runtime, never one with a profile, and a replaced runtime body is snapshotted ==="
PH="$BASE/placeholder"
PHENG="$(mk_proj "$PH" Placeholder)"
PHRT="$BASE/placeholder-runtime"; mkdir -p "$PHRT"
set_runtime "$PH" "$PHRT"
printf -- '---\nname: feedback-code-comments\ndescription: stale\n---\n\nSTALE RUNTIME BODY\n' > "$PHRT/feedback_code_comments.md"
# A stale body predates the seed's copy, which is what makes it stale. On demand the newer
# side wins, so a body written after the seed would read as the runtime's own edit.
touch -d "2020-01-01 00:00:00" "$PHRT/feedback_code_comments.md"
node "$PHENG" sync-automemory >/dev/null 2>&1
[ -f "$PHRT/user_name.md" ] && pass "an empty runtime receives the placeholder profile (the fresh-runtime case)" || fail "the placeholder never reached an empty runtime"
grep -q "STALE RUNTIME BODY" "$PH/TEMP/engine-backup-pre-upgrade/runtime-automemory/feedback_code_comments.md" && pass "the runtime body upstream replaced is in the pre-upgrade snapshot" || fail "the replaced runtime body was not snapshotted"
grep -q "STALE RUNTIME BODY" "$PHRT/feedback_code_comments.md" && fail "the stale runtime body survived" || pass "the runtime body took upstream's"
rm -f "$PHRT/user_name.md"
printf -- '---\nname: user-filled\ndescription: real\n---\n\nFILLED\n' > "$PHRT/user_filled.md"
node "$PHENG" sync-automemory >/dev/null 2>&1
[ ! -f "$PHRT/user_name.md" ] && pass "a runtime with a filled profile never receives the placeholder" || fail "the placeholder was laid beside a filled profile"

echo "=== T137: a seed at a registry path of its own is refreshed from upstream with the customizations[] opt-out ==="
CSD="$BASE/customseed"
CSDENG="$(mk_proj "$CSD" CustomSeed)"
CSDRT="$BASE/customseed-runtime"; mkdir -p "$CSDRT"
mkdir -p "$CSD/AIDOCS/rules"
printf -- '---\nname: feedback-code-comments\ndescription: stale\n---\n\nSTALE CUSTOM SEED\n' > "$CSD/AIDOCS/rules/feedback_code_comments.md"
printf -- '---\nname: feedback-case-convention\ndescription: mine\n---\n\nKEPT BY CUSTOMIZATION\n' > "$CSD/AIDOCS/rules/feedback_case_convention.md"
node -e 'const fs=require("fs"),f=process.argv[1];const j=JSON.parse(fs.readFileSync(f));j.auto_memory={seed:"./AIDOCS/rules",path:process.argv[2]};j.customizations=["AIDOCS/rules/feedback_case_convention.md"];fs.writeFileSync(f,JSON.stringify(j,null,2)+"\n")' "$CSD/AIDOCS/_index.json" "$CSDRT"
SRC_CSD="$BASE/customseed-src"
mk_src "$SRC_CSD" --version 9.9.9 --empty-manifest >/dev/null 2>&1
mkdir -p "$CSD/INSTALL"; cp -r "$SRC_CSD" "$CSD/INSTALL/engine"
CSDOUT="$(node "$CSDENG" upgrade 2>&1)"
grep -q "STALE CUSTOM SEED" "$CSD/AIDOCS/rules/feedback_code_comments.md" && fail "the registry's seed kept the stale rule (only the canonical folder was refreshed)" || pass "the registry's seed took upstream's rule"
echo "$CSDOUT" | grep -q "refreshed in the seed at AIDOCS/rules" && pass "the run names the seed it refreshed" || fail "the custom-seed refresh was silent (output: $CSDOUT)"
grep -q "KEPT BY CUSTOMIZATION" "$CSD/AIDOCS/rules/feedback_case_convention.md" && pass "a seed rule listed in customizations[] is left alone" || fail "the custom-seed refresh ignored customizations[]"
grep -q "STALE CUSTOM SEED" "$CSDRT/feedback_code_comments.md" && fail "the runtime took the stale body" || pass "the runtime took upstream's body through the refreshed seed"

echo "=== T140: a shipped rule listed in customizations[] keeps the seed's own index line in both homes ==="
CH="$BASE/customhook"
CHENG="$(mk_proj "$CH" CustomHook)"
CHRT="$BASE/customhook-runtime"; mkdir -p "$CHRT"
node -e 'const fs=require("fs"),f=process.argv[1];const j=JSON.parse(fs.readFileSync(f));j.auto_memory={seed:"./AIDOCS/automemory",path:process.argv[2]};j.customizations=["AIDOCS/automemory/feedback_case_convention.md"];fs.writeFileSync(f,JSON.stringify(j,null,2)+"\n")' "$CH/AIDOCS/_index.json" "$CHRT"
printf -- '---\nname: feedback-case-convention\ndescription: ours\n---\n\nOUR CASE RULE\n' > "$CH/AIDOCS/automemory/feedback_case_convention.md"
cp "$CH/AIDOCS/automemory/feedback_case_convention.md" "$CHRT/feedback_case_convention.md"
sed -i 's#^- \[Case convention\](feedback_case_convention.md) - .*#- [Case convention](feedback_case_convention.md) - OUR HOOK.#' "$CH/AIDOCS/automemory/MEMORY.md"
grep -q "OUR HOOK" "$CH/AIDOCS/automemory/MEMORY.md" || fail "fixture: the seed index did not take the project hook"
cp "$REAL/AIDOCS/automemory/MEMORY.md" "$CHRT/MEMORY.md"
SRC_CH="$BASE/customhook-src"
mk_src "$SRC_CH" --version 9.9.9 --empty-manifest >/dev/null 2>&1
mkdir -p "$CH/INSTALL"; cp -r "$SRC_CH" "$CH/INSTALL/engine"
node "$CHENG" upgrade >/dev/null 2>&1; CHX=$?
[ "$CHX" = "0" ] || fail "upgrade failed (exit $CHX)"
grep -q "OUR CASE RULE" "$CH/AIDOCS/automemory/feedback_case_convention.md" && pass "the customized body survived the copy" || fail "the copy step overwrote a customized rule"
grep -q "OUR HOOK" "$CH/AIDOCS/automemory/MEMORY.md" && pass "the seed index kept the project's own hook line" || fail "the seed index reverted to upstream's hook text"
grep -q "OUR HOOK" "$CHRT/MEMORY.md" && pass "the runtime index took the seed's line for the customized rule" || fail "the runtime index kept upstream's hook text for a customized rule"
[ "$(grep -c "feedback_case_convention.md" "$CHRT/MEMORY.md")" = "1" ] && pass "one line per rule in the runtime index" || fail "the runtime index carries two lines for the customized rule"

echo "=== T142: a dry upgrade reports the auto-memory step the real upgrade makes, and writes nothing ==="
DA="$BASE/dryautomem"
DAENG="$(mk_proj "$DA" DryAutoMem)"
DART="$BASE/dryautomem-runtime"; mkdir -p "$DART"
set_runtime "$DA" "$DART"
# A seed and a runtime both behind upstream: two stale shipped rules the copy refreshes, the
# rest of upstream's rules missing from the runtime, one project rule only the runtime holds.
for r in feedback_code_comments.md feedback_naming.md; do
  printf -- '---\nname: stale\ndescription: stale\n---\n\nSTALE\n' > "$DA/AIDOCS/automemory/$r"
  cp "$DA/AIDOCS/automemory/$r" "$DART/$r"
  touch -d "2020-01-01 00:00:00" "$DA/AIDOCS/automemory/$r" "$DART/$r"
done
printf -- '---\nname: reference-own\ndescription: ours\n---\n\nOWN\n' > "$DART/reference_own.md"
printf -- '- [Own](reference_own.md) - ours.\n' > "$DART/MEMORY.md"
SRC_DA="$BASE/dryautomem-src"
mk_src "$SRC_DA" --version 9.9.9 --empty-manifest >/dev/null 2>&1
mkdir -p "$DA/INSTALL"; cp -r "$SRC_DA" "$DA/INSTALL/engine"
dahash() { (cd "$1" && find . -type f -exec md5sum {} + | sort); }
DABEFORE="$(dahash "$DA/AIDOCS/automemory"; dahash "$DART")"
DADRY="$(node "$DAENG" upgrade --dry-run 2>&1 | grep 'auto-memory:' | sed 's/ (dry-run)$//')"
DAAFTER="$(dahash "$DA/AIDOCS/automemory"; dahash "$DART")"
[ "$DABEFORE" = "$DAAFTER" ] && pass "the dry run wrote nothing to either home" || fail "the dry run changed a file in the seed or the runtime"
rm -rf "$DA/INSTALL"; mkdir -p "$DA/INSTALL"; cp -r "$SRC_DA" "$DA/INSTALL/engine"
DAREAL="$(node "$DAENG" upgrade 2>&1 | grep 'auto-memory:')"
[ -n "$DAREAL" ] || fail "fixture: the real upgrade reported no auto-memory step"
[ "$DADRY" = "$DAREAL" ] && pass "the dry run's auto-memory report matches the real run's" || fail "dry and real auto-memory reports differ. dry: [$DADRY] real: [$DAREAL]"
echo "$DAREAL" | grep -q "replaced the runtime's .*feedback_code_comments.md" && pass "the real run names the replaced runtime rules" || fail "the replaced rules were not named (output: $DAREAL)"

echo "=== T150: an on-demand sync keeps the runtime's newer edit and versions it in the seed, for a shipped rule and a project rule alike ==="
NW="$BASE/newerwins"
NWENG="$(mk_proj "$NW" NewerWins)"
NWRT="$BASE/newerwins-runtime"; mkdir -p "$NWRT"
set_runtime "$NW" "$NWRT"
printf -- '---\nname: project-own\ndescription: ours\n---\n\nFIRST BODY\n' > "$NWRT/project_own.md"
node "$NWENG" sync-automemory >/dev/null 2>&1
printf '\nLOCAL EDIT\n' >> "$NWRT/feedback_naming.md"
printf -- '---\nname: project-own\ndescription: ours\n---\n\nSECOND BODY\n' > "$NWRT/project_own.md"
# The seed's copies predate the edits, so the order holds whatever the clock resolution.
touch -d "2020-01-01 00:00:00" "$NW/AIDOCS/automemory/feedback_naming.md" "$NW/AIDOCS/automemory/project_own.md"
NWOUT="$(node "$NWENG" sync-automemory 2>&1)"
grep -q "LOCAL EDIT" "$NWRT/feedback_naming.md" && pass "the runtime's newer edit to a shipped rule survived" || fail "an on-demand sync reverted the runtime's newer edit (output: $NWOUT)"
grep -q "LOCAL EDIT" "$NW/AIDOCS/automemory/feedback_naming.md" && pass "the seed versions that edit" || fail "the seed did not take the runtime's newer edit"
grep -q "SECOND BODY" "$NWRT/project_own.md" && grep -q "SECOND BODY" "$NW/AIDOCS/automemory/project_own.md" && pass "a project rule's newer runtime body wins in both homes" || fail "the project rule's newer runtime body was lost"

echo "=== T151: doctor names a seed and runtime out of step without gating, and reads ok once a sync lands ==="
DS="$BASE/doctorsync"
DSENG="$(mk_proj "$DS" DoctorSync)"
DSRT="$BASE/doctorsync-runtime"; mkdir -p "$DSRT"
set_runtime "$DS" "$DSRT"
node "$DSENG" sync-automemory >/dev/null 2>&1
node "$DSENG" doctor >/dev/null 2>&1; DSX0=$?
printf -- '---\nname: project-unversioned\ndescription: ours\n---\n\nUNVERSIONED\n' > "$DSRT/project_unversioned.md"
DSOUT="$(node "$DSENG" doctor 2>&1)"; DSX1=$?
echo "$DSOUT" | grep -A1 "^\[Auto-memory sync\]" | grep -q "out of step" && pass "doctor flags the drift under [Auto-memory sync]" || fail "doctor missed the drift (output: $DSOUT)"
echo "$DSOUT" | grep -q "1 promoted to the seed" && pass "the advisory carries the dry sync's counts" || fail "the advisory did not carry the counts"
[ "$DSX1" = "$DSX0" ] && pass "the advisory leaves doctor's exit alone ($DSX0 -> $DSX1)" || fail "the advisory changed doctor's exit ($DSX0 -> $DSX1)"
[ ! -f "$DS/AIDOCS/automemory/project_unversioned.md" ] && pass "doctor wrote nothing" || fail "doctor promoted the rule itself"
node "$DSENG" sync-automemory >/dev/null 2>&1
node "$DSENG" doctor 2>&1 | grep -A1 "^\[Auto-memory sync\]" | grep -q "^  ok" && pass "after a sync the advisory reads ok" || fail "the advisory persisted after a sync"

echo "=== T160: an upgrade keeps a project's NEWER rule over upstream's older body, in both homes, and names it ==="
KN="$BASE/keepnewer"
KNENG="$(mk_proj "$KN" KeepNewer)"
KNRT="$BASE/keepnewer-runtime"; mkdir -p "$KNRT"
set_runtime "$KN" "$KNRT"
SRC_KN="$BASE/keepnewer-src"
mk_src "$SRC_KN" --version 9.9.9 --empty-manifest >/dev/null 2>&1
touch -d "2020-01-01 00:00:00" "$SRC_KN"/AIDOCS/automemory/*.md
printf -- '---\nname: feedback-naming\ndescription: ours, newer\n---\n\nLOCAL NEWER NAMING RULE\n' > "$KNRT/feedback_naming.md"
node "$KNENG" fetch-engine --from "$SRC_KN" >/dev/null 2>&1
KNOUT="$(node "$KNENG" upgrade 2>&1)"
grep -q "LOCAL NEWER NAMING RULE" "$KNRT/feedback_naming.md" && pass "the runtime kept the project's newer rule" || fail "upstream's older body overwrote a newer project rule"
grep -q "LOCAL NEWER NAMING RULE" "$KN/AIDOCS/automemory/feedback_naming.md" && pass "the seed versions the newer rule too" || fail "the seed did not take the project's newer rule"
echo "$KNOUT" | grep -q "kept this project's newer feedback_naming.md over upstream's" && pass "the run names the rule it kept" || fail "the kept rule went unnamed (output: $KNOUT)"
grep -q "LOCAL NEWER NAMING RULE" "$KNRT/feedback_code_comments.md" && fail "the newer rule leaked into another rule" || pass "upstream's other rules still landed as shipped"

echo "=== T161: fetch-engine carries upstream's real change time for each rule, copied or cloned ==="
grep_mtime() { stat -c %Y "$1" 2>/dev/null; }
GS="$BASE/stamp-src"
mk_src "$GS" --empty-manifest >/dev/null 2>&1
git -C "$GS" init -q
git -C "$GS" add -A
GIT_COMMITTER_DATE="2021-01-01T00:00:00Z" GIT_AUTHOR_DATE="2021-01-01T00:00:00Z" git -C "$GS" -c user.email=t@t.t -c user.name=t -c commit.gpgsign=false commit -q -m first
printf '\nA LATER LINE\n' >> "$GS/AIDOCS/automemory/feedback_naming.md"
git -C "$GS" add -A
GIT_COMMITTER_DATE="2022-01-01T00:00:00Z" GIT_AUTHOR_DATE="2022-01-01T00:00:00Z" git -C "$GS" -c user.email=t@t.t -c user.name=t -c commit.gpgsign=false commit -q -m second
GP="$BASE/stamp-proj"
GPENG="$(mk_proj "$GP" StampProj)"
node "$GPENG" fetch-engine --from "$SRC_KN" >/dev/null 2>&1
[ "$(grep_mtime "$GP/INSTALL/engine/AIDOCS/automemory/feedback_code_comments.md")" = "$(date -d "2020-01-01 00:00:00" +%s)" ] && pass "a copied source keeps each rule's own time" || fail "the fetch stamped a copied rule with the copy's time"
node "$GPENG" fetch-engine --repo "$GS" --ref "$(git -C "$GS" branch --show-current)" >/dev/null 2>&1
[ "$(grep_mtime "$GP/INSTALL/engine/AIDOCS/automemory/feedback_naming.md")" = "$(date -d "2022-01-01T00:00:00Z" +%s)" ] && pass "a cloned rule takes its last commit's time" || fail "the cloned rule kept the checkout's time"
[ "$(grep_mtime "$GP/INSTALL/engine/AIDOCS/automemory/feedback_code_comments.md")" = "$(date -d "2021-01-01T00:00:00Z" +%s)" ] && pass "an untouched rule keeps its own older commit time" || fail "an untouched rule read as newly changed"
