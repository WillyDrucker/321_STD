# 07-scan.sh - scan, the -DevAudit measurement: each section's finding on a planted project,
# the registry's exempt globs and pattern rows, the ignored paths a doc may name, and an unknown
# section.

echo "=== T166: scan reports each section's finding on a planted project, and exits 0 ==="
SC="$BASE/scanplant"
SCENG="$(mk_proj "$SC" ScanPlant)"
git -C "$SC" init -q
mkdir -p "$SC/notes/many" "$SC/src"
for n in $(seq 1 305); do echo "line $n"; done > "$SC/notes/long.md"
for n in $(seq 1 13); do echo "note $n" > "$SC/notes/many/n$n.txt"; done
printf 'same bytes\n' > "$SC/notes/a.txt"; printf 'same bytes\n' > "$SC/notes/b.txt"
printf '\xef\xbb\xbfa byte-order mark\n' > "$SC/notes/bom.txt"
printf '// one\n// two\n// three\n// four\n// five\nconst unusedThing = 1;\nexport function shipped() { return 2; }\n' > "$SC/src/util.mjs"
printf '# Guide\n\n**Purpose:** scan test.\n\nSee `AIDOCS/tools/engine.mjs`, `AIDOCS/ScanPlant_MEMORY.md`, and `notes/gone.md`.\n' > "$SC/notes/guide.md"
SCOUT="$(node "$SCENG" scan 2>&1)"; SCCC=$?
[ "$SCCC" = "0" ] && pass "scan exits 0 with a finding in every section (it measures, never judges)" || fail "scan exit was $SCCC (expected 0)"
echo "$SCOUT" | grep -q '^ *305 notes/long.md$' && pass "sizes names the 305-line file with its count" || fail "sizes missed the long file (output: $SCOUT)"
echo "$SCOUT" | grep -q '^ *13 notes/many/$' && pass "folders names the folder past 12 files" || fail "folders missed the crowded folder"
echo "$SCOUT" | grep -q 'src/util.mjs: shipped' && pass "exports names an export no other file uses" || fail "exports missed the unused export"
echo "$SCOUT" | grep -q 'src/util.mjs: unusedThing' && pass "locals names a binding nothing reads" || fail "locals missed the unread binding"
echo "$SCOUT" | grep -q 'src/util.mjs:1 (5 lines)' && pass "comments names the five-line block" || fail "comments missed the long block"
echo "$SCOUT" | grep -q 'notes/bom.txt: a byte-order mark' && pass "encoding names the byte-order mark" || fail "encoding missed the byte-order mark"
echo "$SCOUT" | grep -q 'notes/a.txt = notes/b.txt' && pass "duplicates pairs the byte-identical files" || fail "duplicates missed the pair"
echo "$SCOUT" | grep -q 'notes/guide.md:5 notes/gone.md' && pass "references names a path that resolves nowhere" || fail "references missed the dead path"
echo "$SCOUT" | grep -q 'AIDOCS/tools/engine.mjs' && fail "references flagged the engine's own path" || pass "the engine's own paths stay known, though no measure reads them"

echo "=== T167: a registry exempt glob takes a file off the line budget ==="
reg_set "$SC" audit '{"scan":{"exempt":["notes/long.md"]}}'
node "$SCENG" scan --section sizes 2>&1 | grep -q '^\[sizes\] 0 at 300 lines or more' && pass "the exempt file is off the line budget" || fail "the exempt glob did not take the file off"

echo "=== T168: a pattern row counts its hits, and --section runs one section alone ==="
reg_set "$SC" audit.scan.patterns '[{"name":"no-console","pattern":"console\\.log","files":"src/**"}]'
printf 'console.log("x");\n' >> "$SC/src/util.mjs"
PTOUT="$(node "$SCENG" scan --section patterns 2>&1)"
echo "$PTOUT" | grep -q '^\[patterns\] 1 hit(s) across 1 pattern row(s)' && pass "the pattern row counts its one hit" || fail "the pattern row miscounted (output: $PTOUT)"
echo "$PTOUT" | grep -q 'no-console (src/util.mjs:8)' && pass "the hit is named by file and line" || fail "the hit was not named"
echo "$PTOUT" | grep -q '^\[sizes\]' && fail "--section ran more than the named section" || pass "--section runs the named section alone"

echo "=== T169: a reference to an ignored runtime path reads as known, and an unknown section exits 2 ==="
printf 'notes/scratch/\n' >> "$SC/.gitignore"
printf '\nThe run writes `notes/scratch/run.log`.\n' >> "$SC/notes/guide.md"
node "$SCENG" scan --section references 2>&1 | grep -q 'notes/scratch/run.log' && fail "a reference to an ignored path was flagged" || pass "a reference to an ignored runtime path reads as known"
USOUT="$(node "$SCENG" scan --section nope 2>&1)"; USCC=$?
[ "$USCC" = "2" ] && pass "an unknown section exits 2" || fail "an unknown section exit was $USCC (expected 2)"
echo "$USOUT" | grep -q 'Sections: sizes folders exports locals references comments encoding duplicates patterns voice' && pass "the refusal lists the sections" || fail "the refusal lists no sections (output: $USOUT)"
