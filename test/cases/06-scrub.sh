# 06-scrub.sh - scrub, the house-voice fix: em dashes always, clause-joining semicolons on
# request, code and the ambiguous left for a person, and --path read against --root.

echo "=== T81: scrub --fix --semicolons rewrites a clause-joining semicolon, leaves code and ambiguous cases alone ==="
# The sanctioned voice fix for any authored file: --fix rewrites em dashes, --semicolons adds
# the clause-joining "; " rewrite, and a semicolon in code or at a line end stays for the writer.
SCRUBF="$BASE/scrub-fix.md"
printf '# Scrub fix\n\n**Purpose:** test.\n\nFirst clause; second clause.\n\nInline `a; b` stays.\n\n```\ncode; here\n```\n\nTrailing semicolon flagged;\n' > "$SCRUBF"
# Without --semicolons: the clause-joiner stays, the hint points at --semicolons
S1="$(node "$RENG" scrub --fix --path "$SCRUBF" 2>&1)"; S1C=$?
echo "$S1" | grep -q "re-run with --semicolons" && pass "scrub --fix surfaces the --semicolons hint when a semicolon remains" || fail "no --semicolons hint (output: $S1)"
[ "$S1C" = "20" ] && pass "scrub --fix exits 20 with a semicolon still present" || fail "scrub --fix exit was $S1C (expected 20)"
grep -q "First clause; second clause" "$SCRUBF" && pass "scrub --fix alone leaves the clause-joining semicolon (not auto-removed)" || fail "scrub --fix wrongly rewrote the semicolon without --semicolons"
# With --semicolons: the clause-joiner is rewritten, code stays, the line-end one is flagged
S2="$(node "$RENG" scrub --fix --semicolons --path "$SCRUBF" 2>&1)"; S2C=$?
echo "$S2" | grep -q "rewrote 1 clause-joining semicolon" && pass "scrub --fix --semicolons rewrites the clause-joiner" || fail "no clause-joiner rewrite (output: $S2)"
grep -q "First clause - second clause" "$SCRUBF" && pass "the clause-joining semicolon became ' - '" || fail "clause-joiner not rewritten to ' - '"
grep -q 'Inline `a; b` stays' "$SCRUBF" && pass "the inline-code semicolon is untouched" || fail "inline-code semicolon wrongly rewritten"
grep -q "code; here" "$SCRUBF" && pass "the fenced-code semicolon is untouched" || fail "fenced-code semicolon wrongly rewritten"
[ "$S2C" = "20" ] && pass "scrub still exits 20 for the remaining line-end semicolon (genuinely ambiguous)" || fail "scrub exit was $S2C (expected 20)"
echo "$S2" | grep -qE "scrub-fix\.md:[0-9]+ semicolon" && pass "the line-end semicolon is reported for a human (name:line semicolon)" || fail "line-end semicolon not reported (output: $S2)"
# Em-dash regression: --fix still rewrites em dashes to ' - '
node -e 'require("fs").writeFileSync(process.argv[1], "# Em\n\n**Purpose:** test.\n\nA clause \u2014 a dash.\n")' "$SCRUBF"
node "$RENG" scrub --fix --path "$SCRUBF" >/dev/null 2>&1
grep -q "A clause - a dash" "$SCRUBF" && pass "scrub --fix still rewrites em dashes to ' - ' (regression)" || fail "em-dash rewrite regressed"
# --path resolves a RELATIVE path against the active --root, not the caller's cwd
SRP="$BASE/scrubroot"
mk_proj "$SRP" SrpProj >/dev/null
mkdir -p "$SRP/sub"
printf '# Root path\n\n**Purpose:** test.\n\nA semicolon; here.\n' > "$SRP/sub/file.md"
SR="$(node "$RENG" scrub --root "$SRP" --path "sub/file.md" 2>&1)"; SRC=$?
echo "$SR" | grep -qE "file\.md:[0-9]+ semicolon" && pass "scrub --path resolves a relative path against --root (not cwd)" || fail "scrub --path did not resolve against --root (exit $SRC, output: $SR)"
