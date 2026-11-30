# builders.sh - the scratch builders every lane shares: a project, an upgrade source, and the
# registry and git edits a test sets up with. Functions only, so sourcing it runs nothing.

# mk_proj <dir> <Name> [init flags...] - init a scratch project quietly and echo its engine
# path, so a lane writes XENG="$(mk_proj "$BASE/x" XProj)".
mk_proj() {
  local dir="$1" name="$2"; shift 2
  node "$RENG" init "$dir" --name "$name" "$@" >/dev/null 2>&1
  echo "$dir/AIDOCS/tools/engine.mjs"
}

# mk_src <dir> [--version <v>] [--empty-manifest|--real-manifest] [--no-automemory] [--no-router]
# An upgrade source copied from the real repo: engine, skill bodies, seed, registry, and router.
# It carries no MANIFEST.json unless asked, so a lane can lay its own.
mk_src() {
  local dir="$1"; shift
  local version="" manifest="" automemory=1 router=1
  while [ $# -gt 0 ]; do
    case "$1" in
      --version) version="$2"; shift 2 ;;
      --empty-manifest) manifest="empty"; shift ;;
      --real-manifest) manifest="real"; shift ;;
      --no-automemory) automemory=0; shift ;;
      --no-router) router=0; shift ;;
      *) echo "mk_src: unknown flag $1" >&2; return 1 ;;
    esac
  done
  mkdir -p "$dir/AIDOCS" "$dir/.claude/skills/321"
  cp -r "$REAL/AIDOCS/tools" "$dir/AIDOCS/tools"
  cp -r "$REAL/AIDOCS/SKILL" "$dir/AIDOCS/SKILL"
  [ "$automemory" = "1" ] && cp -r "$REAL/AIDOCS/automemory" "$dir/AIDOCS/automemory"
  cp "$REAL/AIDOCS/_index.json" "$dir/AIDOCS/_index.json"
  [ "$router" = "1" ] && cp "$REAL/.claude/skills/321/SKILL.md" "$dir/.claude/skills/321/SKILL.md"
  [ -n "$version" ] && set_version "$dir" "$version"
  [ "$manifest" = "empty" ] && printf '{ "operations": [] }\n' > "$dir/AIDOCS/MANIFEST.json"
  [ "$manifest" = "real" ] && cp "$REAL/AIDOCS/MANIFEST.json" "$dir/AIDOCS/MANIFEST.json"
  return 0
}

# set_custom <project-root> [path...] - customizations[] set to exactly these paths, and
# emptied when none is given.
set_custom() {
  local root="$1"; shift
  node -e 'const fs=require("fs"),f=process.argv[1];const j=JSON.parse(fs.readFileSync(f));j.customizations=process.argv.slice(2);fs.writeFileSync(f,JSON.stringify(j,null,2)+"\n")' "$root/AIDOCS/_index.json" "$@"
}

# reg_get <project-root> <dot.path> - the registry value at a dotted path: JSON for an object or
# array, bare for a scalar, empty when absent. A key with a dot in it needs a read of its own.
reg_get() {
  node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const v=process.argv[2].split(".").reduce((o,k)=>(o==null?undefined:o[k]),j);process.stdout.write(v===undefined||v===null?"":typeof v==="object"?JSON.stringify(v):String(v))' "$1/AIDOCS/_index.json" "$2"
}

# reg_set <project-root> <dot.path> <json> - a JSON value written at a dotted path, making any
# missing parent on the way. A string carries its own quotes: reg_set "$P" privacy '"public"'.
reg_set() {
  node -e 'const fs=require("fs"),f=process.argv[1];const j=JSON.parse(fs.readFileSync(f,"utf8"));const keys=process.argv[2].split(".");let o=j;for(const k of keys.slice(0,-1)){if(o[k]===null||typeof o[k]!=="object")o[k]={};o=o[k];}o[keys.at(-1)]=JSON.parse(process.argv[3]);fs.writeFileSync(f,JSON.stringify(j,null,2)+"\n")' "$1/AIDOCS/_index.json" "$2" "$3"
}

# set_version <project-root> <version> - the registry's engine.version.
set_version() { reg_set "$1" engine.version "\"$2\""; }

# set_runtime <project-root> <dir> - the auto-memory runtime pointed at a scratch folder, with the
# seed at its default home. The folder rides as its own argument, so the shell converts the path.
set_runtime() {
  node -e 'const fs=require("fs"),f=process.argv[1];const j=JSON.parse(fs.readFileSync(f,"utf8"));j.auto_memory={seed:"./AIDOCS/automemory",path:process.argv[2]};fs.writeFileSync(f,JSON.stringify(j,null,2)+"\n")' "$1/AIDOCS/_index.json" "$2"
}

# git_baseline <dir> - everything committed in a fresh repository of its own, isolated from the
# checkout around it, with the identity and signing set inline so the commit lands anywhere.
git_baseline() {
  git -C "$1" init -q
  git -C "$1" add -A
  git -C "$1" -c user.email=t@t.t -c user.name=t -c commit.gpgsign=false commit -q -m baseline
}
