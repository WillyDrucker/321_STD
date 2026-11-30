# 09-auto-prune.sh - commit's auto-prune: the archive folder made on demand, a cap measured on
# the LIFO alone, and the paired drop an over-cap EXTENDED triggers under one timestamp.

echo "=== T22: auto-prune creates <doc>_ARCHIVE/ folder with a datestamped file on demand ==="
PR="$BASE/prunetest"
PRENG="$(mk_proj "$PR" PruneTest)"
# Over-cap MEMORY.md (updatememory.memory cap is 150): a ## LIFO of 160 plain bullets.
{ printf '# PruneTest - MEMORY\n\n**Purpose:** prune test.\n\n## LIFO\n\n'; for n in $(seq 1 160); do printf -- '- legacy bullet %s\n' "$n"; done; } > "$PR/AIDOCS/PruneTest_MEMORY.md"
printf '{"actions":[{"op":"lifo_insert","file":"updatememory.memory","section":"LIFO","bullet":"a fresh protected bullet"}]}\n' > "$PR/AIDOCS/tools/staging/updatememory.json"
rm -rf "$PR/AIDOCS/PruneTest_MEMORY_ARCHIVE"
PCOUT="$(node "$PRENG" commit --skill updatememory 2>&1)"; PCC=$?
[ "$PCC" = "0" ] && pass "commit+auto-prune exits 0 with no pre-seeded archive folder" || fail "commit/prune failed (exit $PCC): $PCOUT"
[ -d "$PR/AIDOCS/PruneTest_MEMORY_ARCHIVE" ] && pass "auto-prune created PruneTest_MEMORY_ARCHIVE/ folder on demand" || fail "prune did NOT create the archive folder"
ARCH_FILE=$(ls "$PR/AIDOCS/PruneTest_MEMORY_ARCHIVE/" 2>/dev/null | grep -E '^[0-9]{8}-[0-9]{4}_PruneTest_MEMORY\.md$' | head -1)
[ -n "$ARCH_FILE" ] && pass "datestamped archive file landed (YYYYMMDD-HHMM_<doc>.md)" || fail "no YYYYMMDD-HHMM datestamped archive file found"
[ -n "$ARCH_FILE" ] && grep -q 'legacy bullet' "$PR/AIDOCS/PruneTest_MEMORY_ARCHIVE/$ARCH_FILE" 2>/dev/null && pass "pruned bullets archived (recovery net intact)" || fail "no pruned content in archive"
grep -q 'a fresh protected bullet' "$PR/AIDOCS/PruneTest_MEMORY.md" && pass "fresh bullet protected from prune" || fail "fresh bullet was wrongly pruned"

echo "=== T29: extended-triggered prune drops a paired bullet+sub-section, both files archived under one timestamp ==="
EP="$BASE/extprune"
EPENG="$(mk_proj "$EP" ExtPrune)"
# Main has 5 paired [+] bullets, well under the 150 cap. Extended carries 5 ### sub-sections
# at 250 lines each (1250+ total), over the 1200 cap. Extended triggers, paired drop fires.
{ printf '# ExtPrune - MEMORY\n\n**Purpose:** ext prune test.\n\n## Overview\n(fill in)\n## Stack\n(fill in)\n## Architecture\n(fill in)\n## Environment\n(fill in)\n## Pipeline\n(fill in)\n## Conventions\n(fill in)\n\n---\n\n## LIFO\n\n'; for n in $(seq 1 5); do printf -- '- [+] Entry %s body\n' "$n"; done; } > "$EP/AIDOCS/ExtPrune_MEMORY.md"
{ printf '# ExtPrune - MEMORY (Extended)\n\n**Purpose:** ext.\n\n## LIFO\n\n'; for n in $(seq 1 5); do printf -- '### Entry %s body\n' "$n"; for m in $(seq 1 250); do printf -- 'filler line %s\n' "$m"; done; done; } > "$EP/AIDOCS/ExtPrune_MEMORY_EXTENDED.md"
printf '{"actions":[{"op":"lifo_insert","file":"updatememory.memory","section":"LIFO","bullet":"fresh head"}]}\n' > "$EP/AIDOCS/tools/staging/updatememory.json"
rm -rf "$EP/AIDOCS/ExtPrune_MEMORY_ARCHIVE"
EPCOUT="$(node "$EPENG" commit --skill updatememory 2>&1)"; EPCC=$?
[ "$EPCC" = "0" ] && pass "commit+extended-triggered prune exits 0" || fail "extended-triggered prune failed (exit $EPCC): $EPCOUT"
[ -d "$EP/AIDOCS/ExtPrune_MEMORY_ARCHIVE" ] && pass "extended-triggered prune created the archive folder" || fail "extended-triggered prune did not create the folder"
PAIR_MAIN=$(ls "$EP/AIDOCS/ExtPrune_MEMORY_ARCHIVE/" 2>/dev/null | grep -E '^[0-9]{8}-[0-9]{4}_ExtPrune_MEMORY\.md$' | head -1)
PAIR_EXT=$(ls "$EP/AIDOCS/ExtPrune_MEMORY_ARCHIVE/" 2>/dev/null | grep -E '^[0-9]{8}-[0-9]{4}_ExtPrune_MEMORY_EXTENDED\.md$' | head -1)
[ -n "$PAIR_MAIN" ] && [ -n "$PAIR_EXT" ] && pass "both bullets file and sub-sections file archived as a pair" || fail "paired archive files missing (main=$PAIR_MAIN ext=$PAIR_EXT)"
MAIN_STAMP="${PAIR_MAIN%_ExtPrune_MEMORY.md}"
EXT_STAMP="${PAIR_EXT%_ExtPrune_MEMORY_EXTENDED.md}"
[ "$MAIN_STAMP" = "$EXT_STAMP" ] && [ -n "$MAIN_STAMP" ] && pass "paired files share the same timestamp ($MAIN_STAMP)" || fail "timestamp drift between paired files (main=$MAIN_STAMP ext=$EXT_STAMP)"

echo "=== T152: a cap measures the LIFO alone, so a Big-6 past the cap prunes nothing and a prune keeps the newest history ==="
BS="$BASE/bigsixroom"
BSENG="$(mk_proj "$BS" BigSixRoom)"
bs_memory() {  # $1 = LIFO bullet count, under a Big-6 of 240 lines (past the 150 cap alone)
  printf '# BigSixRoom - MEMORY\n\n**Purpose:** cap test.\n\n'
  for s in Overview Stack Architecture Environment Pipeline Conventions; do
    printf '## %s\n\n' "$s"; for n in $(seq 1 38); do printf 'static %s line %s\n' "$s" "$n"; done
  done
  printf -- '---\n\n## LIFO\n\n'; for n in $(seq 1 "$1"); do printf -- '- observation %s\n' "$n"; done
}
bs_memory 10 > "$BS/AIDOCS/BigSixRoom_MEMORY.md"
printf '{"actions":[{"op":"lifo_insert","file":"updatememory.memory","section":"LIFO","bullet":"fresh one"}]}\n' > "$BS/AIDOCS/tools/staging/updatememory.json"
node "$BSENG" commit --skill updatememory >/dev/null 2>&1
[ ! -d "$BS/AIDOCS/BigSixRoom_MEMORY_ARCHIVE" ] && pass "a Big-6 past the cap prunes nothing" || fail "the static sections triggered a prune"
[ "$(grep -c '^- observation' "$BS/AIDOCS/BigSixRoom_MEMORY.md")" = "10" ] && pass "every observation stayed" || fail "observations were lost under a large Big-6"
node "$BSENG" doctor 2>&1 | grep -A1 '^\[Size caps\]' | grep -q '^  ok' && pass "doctor's cap check measures the same way" || fail "doctor flagged the static sections as over cap"
bs_memory 160 > "$BS/AIDOCS/BigSixRoom_MEMORY.md"
printf '{"actions":[{"op":"lifo_insert","file":"updatememory.memory","section":"LIFO","bullet":"fresh two"}]}\n' > "$BS/AIDOCS/tools/staging/updatememory.json"
node "$BSENG" commit --skill updatememory >/dev/null 2>&1
BSKEPT="$(grep -c '^- observation' "$BS/AIDOCS/BigSixRoom_MEMORY.md")"
[ "$BSKEPT" -ge 60 ] && [ "$BSKEPT" -le 72 ] && pass "a prune keeps about prune_to of LIFO ($BSKEPT observations)" || fail "the prune kept $BSKEPT observations (expected 60 to 72)"
grep -q '^- observation 1$' "$BS/AIDOCS/BigSixRoom_MEMORY.md" && ! grep -q '^- observation 160$' "$BS/AIDOCS/BigSixRoom_MEMORY.md" && pass "the newest stay, the oldest archive" || fail "the prune did not take the oldest first"
[ "$(grep -c '^static ' "$BS/AIDOCS/BigSixRoom_MEMORY.md")" = "228" ] && pass "the Big-6 is untouched" || fail "the prune touched the static sections"
