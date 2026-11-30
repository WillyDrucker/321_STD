#!/usr/bin/env bash
# suite.sh - the engine's regression suite: the runner, the builders, and the legacy fixture,
# then each lane under cases/ in numbered order. Name lane prefixes to run only those, as in
# bash test/suite.sh 05 07
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
. "$HERE/lib/runner.sh"
. "$HERE/lib/builders.sh"
. "$HERE/lib/legacy-fixture.sh"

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
