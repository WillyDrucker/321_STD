#!/usr/bin/env bash
# suite.sh - the install and sync half of the engine's tests: the runner and the builders, then
# each lane under cases/ in numbered order. Name lane prefixes to run only those, as in
# bash test/suite.sh 05 07. The other half is test/*.test.mjs, on Node's own runner.
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$HERE/lib/runner.sh"
. "$HERE/lib/builders.sh"

LANES=()
if [ $# -eq 0 ]; then LANES=("$HERE"/cases/*.sh)
else
  for prefix in "$@"; do
    match=("$HERE"/cases/"$prefix"*.sh)
    [ -e "${match[0]}" ] || { echo "suite: no lane starts with $prefix"; exit 2; }
    LANES+=("${match[@]}")
  done
fi
for lane in "${LANES[@]}"; do . "$lane"; done

echo ""
if [ "$FAILED" = "0" ]; then echo "ALL CHECKS PASSED"; else echo "SOME CHECKS FAILED"; fi
exit $FAILED
