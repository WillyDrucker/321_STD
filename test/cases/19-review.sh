# 19-review.sh - the review command: the changes inside a project's window, the notes it keeps, the
# one report it sends into the upstream's gitignored REVIEW/ queue, the queue's side, and the
# upgrade stamp the window opens from.

# A project at <dir>/proj and its upstream checkout at <dir>/321_STD (the folder engine.upstream
# names), a git repo that ignores REVIEW/ unless the third argument is "open". Everything is
# backdated behind a sync stamp, so only the edits a test makes afterwards read as changes.
# Echoes the project's engine path.
rv_pair() {
  local dir="$1" name="$2" gate="${3:-ignored}" eng
  mk_src "$dir/321_STD" --empty-manifest >/dev/null 2>&1
  git -C "$dir/321_STD" init -q
  [ "$gate" = "ignored" ] && printf '/REVIEW/\n' > "$dir/321_STD/.gitignore"
  eng="$(mk_proj "$dir/proj" "$name")"
  reg_set "$dir/proj" engine.upstream '"https://github.com/x/321_STD.git"'
  printf '{"updatesync":{"last_synced_at":"2020-01-01T00:00:00.000Z"}}\n' > "$dir/proj/AIDOCS/tools/state.json"
  find "$dir/proj" -type f -exec touch -d "2019-01-01 00:00:00" {} +
  echo "$eng"
}

echo "=== T153: an untouched project lists nothing inside its window ==="
RV="$BASE/rvList"
RVENG="$(rv_pair "$RV" RvList)"
RVOUT0="$(node "$RVENG" review 2>&1)"
echo "$RVOUT0" | grep -q "nothing changed in the 321 system files since" && pass "an untouched project reports nothing changed" || fail "an untouched project listed changes (output: $RVOUT0)"

echo "=== T154: review lists an edited shared command, an edited shared rule and a rule put among the shared ones, never the project's own commands and rules, and writes nothing ==="
printf '\nA LOCAL STEP\n' >> "$RV/proj/.claude/skills/321-Update/SKILL.md"
printf '\nLOCAL EDIT\n' >> "$RV/proj/.claude/rules/321_STD/NAMING.md"
printf '# Ours\n\nPRIVATE RULE\n' > "$RV/proj/.claude/rules/OURS.md"
printf '# Mine\n' > "$RV/proj/.claude/rules/321_STD/MINE.md"
mkdir -p "$RV/proj/.claude/skills/deploy"; printf 'A skill from elsewhere.\n' > "$RV/proj/.claude/skills/deploy/SKILL.md"
mkdir -p "$RV/proj/.claude/skills/321-MyThing"; printf -- '---\ndescription: A command of our own.\n---\n\n# body\n' > "$RV/proj/.claude/skills/321-MyThing/SKILL.md"
RVOUT="$(node "$RVENG" review 2>&1)"
echo "$RVOUT" | grep -q "edited upstream file *.claude/skills/321-Update/SKILL.md (+2 -0)" && pass "the edited command lists with its line counts" || fail "the edited command did not list (output: $RVOUT)"
echo "$RVOUT" | grep -q "edited upstream file *.claude/rules/321_STD/NAMING.md (+2 -0)" && pass "an edit to a shared rule lists, before a sync replaces it" || fail "the shared rule's edit did not list (output: $RVOUT)"
echo "$RVOUT" | grep -q "project file *.claude/rules/321_STD/MINE.md" && pass "a rule put among the shared ones lists, since a sync takes it away" || fail "the rule among the shared ones did not list"
echo "$RVOUT" | grep -q "OURS\|deploy\|MyThing" && fail "a rule or a command of the project's own, or a skill from elsewhere, was listed" || pass "a rule and a command of the project's own never list, nor a skill from elsewhere"
[ ! -e "$RV/321_STD/REVIEW" ] && [ ! -e "$RV/proj/TEMP/review-notes.md" ] && pass "the summary wrote nothing" || fail "the summary wrote a file"

echo "=== T155: a note waits for the next send, and a note with no text is refused ==="
node "$RVENG" review --note "Why the step: the user hit it twice" 2>&1 | grep -q "note kept (1 waiting" && pass "the note is kept" || fail "the note was not kept"
node "$RVENG" review 2>&1 | grep -q "notes *1 waiting" && pass "the summary counts the waiting note" || fail "the summary missed the note"
node "$RVENG" review --note >/dev/null 2>&1; RVNX=$?
[ "$RVNX" = "2" ] && pass "a note with no text exits 2" || fail "an empty note was accepted (exit $RVNX)"

echo "=== T156: send writes one report into the upstream's REVIEW/, leaves a skipped item out, clears the notes and moves the window ==="
RVSEND="$(node "$RVENG" review --send --skip .claude/rules/321_STD/MINE.md 2>&1)"; RVX=$?
RVFILE="$(ls "$RV/321_STD/REVIEW" 2>/dev/null | grep -E '^[0-9]{8}-[0-9]{4}_RvList_REVIEW\.md$' | head -1)"
[ "$RVX" = "0" ] && [ -n "$RVFILE" ] && pass "the report landed as <stamp>_RvList_REVIEW.md" || fail "no report landed (exit $RVX, output: $RVSEND)"
RVBODY="$(cat "$RV/321_STD/REVIEW/$RVFILE" 2>/dev/null)"
echo "$RVBODY" | grep -q "the user hit it twice" && pass "the report carries the note" || fail "the note is missing from the report"
echo "$RVBODY" | grep -q "^+LOCAL EDIT" && pass "the shared rule's edit rides as a diff" || fail "the shared rule's diff is missing"
echo "$RVBODY" | grep -q "MINE" && fail "a skipped item was sent" || pass "the skipped item stayed out"
echo "$RVBODY" | grep -q "PRIVATE RULE" && fail "a rule of the project's own left the project" || pass "a rule of the project's own stayed home"
[ ! -f "$RV/proj/TEMP/review-notes.md" ] && pass "the notes cleared" || fail "the notes survived the send"
grep -q '"last_sent_at"' "$RV/proj/AIDOCS/tools/state.json" && pass "the send is stamped" || fail "no send stamp"
node "$RVENG" review 2>&1 | grep -q "nothing changed" && pass "the window moved past what was sent" || fail "a second review listed the sent items again"

echo "=== T157: send refuses an upstream whose REVIEW/ is not gitignored, and doctor there flags a queued report as an exposure ==="
RO="$BASE/rvOpen"
ROENG="$(rv_pair "$RO" RvOpen open)"
printf '\nOPEN EDIT\n' >> "$RO/proj/.claude/rules/321_STD/CODE.md"
node "$ROENG" review --note "kept through a refusal" >/dev/null 2>&1
node "$ROENG" review --send >/dev/null 2>&1; ROX=$?
[ "$ROX" = "3" ] && [ ! -e "$RO/321_STD/REVIEW" ] && pass "the send refused (exit 3) and wrote nothing" || fail "the send wrote into an unignored REVIEW/ (exit $ROX)"
[ -f "$RO/proj/TEMP/review-notes.md" ] && pass "the notes survive a refusal" || fail "a refused send cleared the notes"
mv "$RO/321_STD/.git" "$RO/away"; GIT_CEILING_DIRECTORIES="$RO" node "$ROENG" review --send >/dev/null 2>&1; ROX=$?; mv "$RO/away" "$RO/321_STD/.git"
[ "$ROX" = "3" ] && [ ! -e "$RO/321_STD/REVIEW" ] && pass "and it refuses where git can't say" || fail "the send wrote where git couldn't say (exit $ROX)"
mkdir -p "$RO/321_STD/REVIEW"; printf 'x\n' > "$RO/321_STD/REVIEW/20200101-0000_X_REVIEW.md"
node "$RO/321_STD/AIDOCS/tools/engine.mjs" doctor 2>&1 | grep -q "a queued project review" && pass "doctor flags an unignored report in the upstream" || fail "doctor missed an unignored report"

echo "=== T158: the upstream lists its queue, doctor names it, and --done files a read report ==="
UPENG="$RV/321_STD/AIDOCS/tools/engine.mjs"
node "$UPENG" review 2>&1 | grep -q "1 report(s) waiting" && pass "the upstream lists the waiting report" || fail "the upstream did not list its queue"
node "$UPENG" doctor 2>&1 | grep -q "\[Review queue\].*$RVFILE" && pass "doctor names the waiting report" || fail "doctor did not name the queue"
node "$UPENG" review --done "$RVFILE" >/dev/null 2>&1
[ -f "$RV/321_STD/REVIEW/DONE/$RVFILE" ] && [ ! -f "$RV/321_STD/REVIEW/$RVFILE" ] && pass "--done files the report under REVIEW/DONE/" || fail "--done did not move the report"
node "$UPENG" review 2>&1 | grep -q "the queue is empty" && pass "the queue reads empty after" || fail "the queue still lists the filed report"
node "$UPENG" review --done nope.md >/dev/null 2>&1; UPX=$?
[ "$UPX" = "2" ] && pass "--done on a missing report exits 2" || fail "--done on a missing report exited $UPX"

echo "=== T159: an upgrade stamps the moment the review window opens from, a dry run does not ==="
US="$BASE/rvStamp"
USENG="$(mk_proj "$US" RvStamp)"
mk_src "$BASE/rvStampSrc" --version 9.9.9 --empty-manifest >/dev/null 2>&1
node "$USENG" fetch-engine --from "$BASE/rvStampSrc" >/dev/null 2>&1
node "$USENG" upgrade --dry-run >/dev/null 2>&1
grep -q "last_synced_at" "$US/AIDOCS/tools/state.json" 2>/dev/null && fail "a dry run stamped the sync" || pass "a dry run leaves no stamp"
node "$USENG" upgrade >/dev/null 2>&1
grep -q "last_synced_at" "$US/AIDOCS/tools/state.json" 2>/dev/null && pass "the upgrade stamped the sync" || fail "the upgrade left no stamp"

echo "=== T177: review skips a body upstream once shipped: an older rule copy and a retired engine file ==="
RH="$BASE/rvHistory"
RHENG="$(rv_pair "$RH" RvHistory)"
rh_git() { git -C "$RH/321_STD" -c user.email=t@t.t -c user.name=t -c commit.gpgsign=false "$@"; }
printf 'export const retired = 1;\n' > "$RH/321_STD/AIDOCS/tools/lib/retiredThing.mjs"
rh_git add -A && rh_git commit -q -m shipped
touch "$RH/proj/.claude/rules/321_STD/NAMING.md"
printf '\nUPSTREAM MOVED ON\n' >> "$RH/321_STD/.claude/rules/321_STD/NAMING.md"
rh_git rm -q AIDOCS/tools/lib/retiredThing.mjs && rh_git commit -q -am "moved on"
printf 'export const retired = 1;\r\n' > "$RH/proj/AIDOCS/tools/lib/retiredThing.mjs"
RHOUT="$(node "$RHENG" review 2>&1)"
echo "$RHOUT" | grep -q "retiredThing" && fail "a retired engine file listed as the project's (output: $RHOUT)" || pass "a retired engine file upstream once shipped does not list"
echo "$RHOUT" | grep -q "NAMING.md" && fail "an older shipped body listed as an edit (output: $RHOUT)" || pass "an older shipped rule body does not list"
printf '\nOURS\n' >> "$RH/proj/.claude/rules/321_STD/NAMING.md"
node "$RHENG" review 2>&1 | grep -q "edited upstream file *.claude/rules/321_STD/NAMING.md" && pass "a real edit to that rule still lists" || fail "a real edit to that rule stopped listing"
