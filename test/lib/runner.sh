# runner.sh - the suite's globals and its pass and fail count. It wipes the scratch tree and
# points Claude Code's memory home inside it, so a run never touches the real ~/.claude.

set -u

REAL="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
RENG="$REAL/AIDOCS/tools/engine.mjs"
BASE="$REAL/TEMP/suite"
export STD321_MEMORY_HOME="$BASE/home"
# Every git call in a run, the engine's too, reads files byte for byte as a Linux checkout
# does, so the line-ending setting of the machine never reaches a test.
export GIT_CONFIG_COUNT=1 GIT_CONFIG_KEY_0=core.autocrlf GIT_CONFIG_VALUE_0=false

FAILED=0
pass(){ echo "  PASS: $1"; }
fail(){ echo "  FAIL: $1"; FAILED=1; }

rm -rf "$BASE"; mkdir -p "$BASE"
