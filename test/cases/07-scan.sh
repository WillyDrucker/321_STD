# 07-scan.sh - scan, the -DevAudit measurement: each section's finding on a planted project,
# the registry's exempt globs and pattern rows, the ignored paths a doc may name, an unknown
# section, component files and type imports, generated files, and the history docs and
# reference_exempt globs the references measure leaves out.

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

echo "=== T183: an export a component file uses is used, and a type import binds its names ==="
SA="$BASE/scanAstro"
SAENG="$(mk_proj "$SA" ScanAstro)"
git -C "$SA" init -q
mkdir -p "$SA/src/lib" "$SA/src/pages"
printf 'export function formatDate(d) { return String(d); }\nexport function formatTitle(t) { return String(t); }\nexport const unusedName = 1;\n' > "$SA/src/lib/dates.ts"
printf -- '---\nimport { formatTitle } from "../lib/dates";\n---\n<h1>{formatTitle("x")}</h1>\n' > "$SA/src/pages/index.astro"
printf 'import type { Shape } from "./shapes";\nimport { formatDate, type Size } from "./dates";\nexport function area(s: Shape, z: Size) { return formatDate(s.n + z.n); }\n' > "$SA/src/lib/area.ts"
SAOUT="$(node "$SAENG" scan 2>&1)"
echo "$SAOUT" | grep -q 'src/lib/dates.ts: formatTitle' && fail "an export only an .astro page uses read as unused" || pass "an .astro page counts as a user of an export"
echo "$SAOUT" | grep -q 'src/lib/dates.ts: unusedName' && pass "an export nothing uses still reads as unused" || fail "the component pass hid a truly unused export (output: $SAOUT)"
echo "$SAOUT" | grep -q '^  src/lib/area.ts: import type$' && fail "import type read as a nameless import" || pass "import type binds its names, not the word type"
echo "$SAOUT" | grep -q 'src/lib/area.ts: import type Size' && fail "an inline type modifier read as part of the name" || pass "an inline type modifier binds the name it marks"

echo "=== T184: a generated file leaves every measure, and an exempt glob takes a file out of all of them ==="
GN="$BASE/scanGenerated"
GNENG="$(mk_proj "$GN" ScanGenerated)"
git -C "$GN" init -q
mkdir -p "$GN/src"
{ printf '// Generated by a tool by running `tool types`\n'; for n in $(seq 1 6); do echo "// note $n"; done; for n in $(seq 1 310); do echo "declare const v$n: number;"; done; } > "$GN/src/worker-types.d.ts"
{ for n in $(seq 1 6); do echo "// vendored $n"; done; echo "export const vendored = 1;"; } > "$GN/src/vendor.mjs"
printf '# Notes\n\n**Purpose:** scan test.\n\nTypes live in `src/worker-types.d.ts`.\n' > "$GN/NOTES.md"
{ echo "# Generated by hand: a heading, not a comment"; for n in $(seq 1 305); do echo "line $n"; done; } > "$GN/HEADING.md"
{ echo "// The ids generated by the parser feed this module."; for n in $(seq 1 5); do echo "// more $n"; done; echo "export const ids = 1;"; } > "$GN/src/ids.mjs"
reg_set "$GN" audit '{"scan":{"exempt":["src/vendor.mjs"]}}'
GNOUT="$(node "$GNENG" scan 2>&1)"
echo "$GNOUT" | grep -q 'worker-types.d.ts' && fail "a generated file was measured or its reference missed (output: $GNOUT)" || pass "a generated file leaves every measure and a doc's reference to it resolves"
echo "$GNOUT" | grep -q 'src/vendor.mjs' && fail "an exempt file was still measured outside sizes (output: $GNOUT)" || pass "an exempt glob takes the file out of comments and exports too"
echo "$GNOUT" | grep -q '^ *306 HEADING.md$' && pass "a Markdown heading that mentions generation is no generated header" || fail "a heading took an authored doc out of the measures (output: $GNOUT)"
echo "$GNOUT" | grep -q 'src/ids.mjs:1 (6 lines)' && pass "a comment that only mentions generation keeps its file measured" || fail "a passing mention took an authored file out of the measures (output: $GNOUT)"

echo "=== T185: references skip history docs, resolve an ignored file from the doc's folder, and honor reference_exempt ==="
RF="$BASE/scanRefs"
RFENG="$(mk_proj "$RF" ScanRefs)"
mkdir -p "$RF/src" "$RF/docs/private" "$RF/AIDOCS/ScanRefs_SESSION_ARCHIVE"
git -C "$RF" init -q
printf 'export const app = 1;\n' > "$RF/src/app.mjs"
printf 'docs/private/keys.md\n' >> "$RF/.gitignore"
printf 'secret\n' > "$RF/docs/private/keys.md"
printf '# Private\n\n**Purpose:** scan test.\n\nThe file `keys.md` beside this one.\n' > "$RF/docs/private/README.md"
printf '# Changelog\n\n**Purpose:** scan test.\n\n- Removed `src/old.mjs`.\n' > "$RF/CHANGELOG.md"
printf '# Archived\n\nOnce in `src/older.mjs`.\n' > "$RF/AIDOCS/ScanRefs_SESSION_ARCHIVE/20260101_entry.md"
# The fixture's own repository holds the archive, as a project that tracks one does. The guard
# keeps a failed setup from reaching the checkout around it.
[ -d "$RF/.git" ] && git -C "$RF" add -f AIDOCS/ScanRefs_SESSION_ARCHIVE/20260101_entry.md
printf '# Ops\n\n**Purpose:** scan test.\n\nKeys sit in `private/keys.md`. The build writes `entry.mjs`. Gone: `docs/nothing.md`.\n' > "$RF/docs/ops.md"
printf '# Standards\n\n**Purpose:** scan test.\n\nName a file `exampleName.ts`, never `helpers.ts`.\n' > "$RF/docs/standards.md"
reg_set "$RF" audit '{"scan":{"reference_exempt":["**/entry.mjs","docs/standards*"]}}'
RFOUT="$(node "$RFENG" scan --section references 2>&1)"
echo "$RFOUT" | grep -q 'src/old.mjs\|src/older.mjs' && fail "a changelog or an archive was read (output: $RFOUT)" || pass "a changelog and an archive name files as they were, so neither is read"
echo "$RFOUT" | grep -q 'keys.md' && fail "an ignored file named from its doc's folder read as missing (output: $RFOUT)" || pass "an ignored file resolves from the doc's folder, by path or bare name"
echo "$RFOUT" | grep -q 'entry.mjs' && fail "a reference_exempt glob missed its path" || pass "a reference_exempt glob takes a path named on purpose"
echo "$RFOUT" | grep -q 'exampleName.ts\|helpers.ts' && fail "a reference_exempt glob missed its doc" || pass "a reference_exempt glob takes a doc of examples"
echo "$RFOUT" | grep -q 'docs/ops.md:5 docs/nothing.md' && pass "a path that resolves nowhere still reads as a candidate" || fail "the measure lost a real miss (output: $RFOUT)"
