#!/usr/bin/env bash
# install.sh - lays the 321 skeleton into a project on macOS, Linux, or Git Bash: init, register,
# doctor, and git init. It runs from a clone of the 321 repo, or piped from the one-liner, which
# clones the repo to a temp folder first. --help prints the options.

set -eu

usage() {
  cat <<'EOF'
Usage:
  ./install.sh --target ../my-project --name MyProject     (from a clone of the 321 repo)
  curl -fsSL <raw-install-url> | bash -s -- --target . --name MyProject

Options, each also read from its environment variable:
  --target DIR   STD321_TARGET   where to install. Default: the current directory.
  --name NAME    STD321_NAME     the project name: a letter or digit, then letters, digits, _ or -.
                                 Default: the target folder's name.
  --repo URL     STD321_REPO     the engine repo cloned when no local engine is found.
  --privacy M    STD321_PRIVACY  private (the default) tracks the project's notes, the rules and
                                 WDDOCS. public keeps them local. The engine is tracked either way.
  --no-rules     STD321_NO_RULES leave the shared rules out. As a variable, any value will do.
EOF
}

NAME="${STD321_NAME:-}"
TARGET="${STD321_TARGET:-.}"
REPO="${STD321_REPO:-https://github.com/WillyDrucker/321_STD.git}"
PRIVACY="${STD321_PRIVACY:-}"
NO_RULES="${STD321_NO_RULES:-}"

require_flag_value() { if [ -z "${2:-}" ] || [ "${2#--}" != "$2" ]; then echo "Missing value for $1" >&2; exit 1; fi; }
while [ $# -gt 0 ]; do
  case "$1" in
    --name)    require_flag_value "$1" "${2:-}"; NAME="$2"; shift 2 ;;
    --target)  require_flag_value "$1" "${2:-}"; TARGET="$2"; shift 2 ;;
    --repo)    require_flag_value "$1" "${2:-}"; REPO="$2"; shift 2 ;;
    --privacy) require_flag_value "$1" "${2:-}"; PRIVACY="$2"; shift 2 ;;
    --no-rules) NO_RULES=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "Unknown argument: $1" >&2; exit 1 ;;
  esac
done

command -v node >/dev/null 2>&1 || { echo "Node.js required. Install from https://nodejs.org" >&2; exit 1; }
command -v git  >/dev/null 2>&1 || { echo "git required. Install from https://git-scm.com" >&2; exit 1; }

mkdir -p "$TARGET"
TARGET="$(cd "$TARGET" && pwd)"
[ -z "$NAME" ] && NAME="$(basename "$TARGET")"
if ! [[ "$NAME" =~ ^[A-Za-z0-9][A-Za-z0-9_-]*$ ]]; then
  echo "Invalid project name: '$NAME'. Start with a letter or digit, then letters / digits / _ / - only." >&2
  echo "Pass --name <NAME> or rename the target directory." >&2
  exit 1
fi

# Did the target already hold project content (checked before init writes)? Then
# doctor's pre-migration findings are expected, and setup reconciles them, so they
# report without failing the install. A fresh scaffold must still pass cleanly.
existing=false
for marker in ".claude/skills/321" "AIDOCS" "AGENTS.md" "CLAUDE.md" "package.json" "src"; do
  if [ -e "$TARGET/$marker" ]; then existing=true; break; fi
done

# Engine source: the repo this script ships in if it carries the engine,
# otherwise a shallow clone of REPO into a temp dir we remove afterward.
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-$0}")" 2>/dev/null && pwd || echo "")"
CLONE_TMP=""
trap 'if [ -n "$CLONE_TMP" ]; then rm -rf "$CLONE_TMP"; fi' EXIT
if [ -n "$SCRIPT_DIR" ] && [ -f "$SCRIPT_DIR/AIDOCS/tools/engine.mjs" ]; then
  ENGINE="$SCRIPT_DIR"
else
  CLONE_TMP="$(mktemp -d 2>/dev/null || echo "${TMPDIR:-/tmp}/321-$$")"
  mkdir -p "$CLONE_TMP"
  echo "Fetching the 321 engine..."
  git clone --depth 1 --quiet "$REPO" "$CLONE_TMP"
  ENGINE="$CLONE_TMP"
fi

echo ""
echo "Installing 321"
echo "  Target: $TARGET"
echo "  Name:   $NAME"
echo ""

echo "Scaffolding..."
# init records where this came from, so a later sync knows where to fetch. It stops where 321 is
# set up already.
set -- init "$TARGET" --name "$NAME" --upstream "$REPO"
if [ -n "$PRIVACY" ]; then set -- "$@" --privacy "$PRIVACY"; fi
if [ -n "$NO_RULES" ]; then set -- "$@" --no-rules; fi
node "$ENGINE/AIDOCS/tools/engine.mjs" "$@"

cd "$TARGET"

echo ""
echo "Registering skills..."
node AIDOCS/tools/engine.mjs sync-skills
echo ""
echo "Health check..."
if ! node AIDOCS/tools/engine.mjs doctor; then
  if [ "$existing" = true ]; then
    echo "doctor reports pre-migration issues - expected for an existing project, setup reconciles them."
  else
    echo "doctor failed" >&2
    exit 1
  fi
fi
if [ "$existing" = false ] && [ ! -d ".git" ]; then
  echo ""
  echo "Initializing git..."
  git init --quiet
fi

echo ""
echo "321 engine installed at $TARGET"
echo ""
echo "Next: setup, which is part of the install."
echo "  An assistant running this continues with INSTALL/setup.md now."
echo "  Running it yourself? Open the project and ask your assistant to follow INSTALL/setup.md."
# Explicit success exit so a downstream harness sees 0. Doctor's exit was already
# consumed by the `if ! ... doctor` guard above on the existing-project path.
exit 0
