// paths.mjs - where things live and how the registry resolves. SOURCE_ROOT is the engine's own
// project, the skeleton init copies from. The active root is the project the commands act on:
// SOURCE_ROOT by default, since a steady project runs its own engine, or --root's target.

import { existsSync, lstatSync, readFileSync, realpathSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
// The engine's own project root, three folders up from AIDOCS/tools/lib.
export const SOURCE_ROOT = resolve(HERE, "..", "..", "..");

let activeRoot = SOURCE_ROOT;
export function setRoot(dir) { activeRoot = resolve(dir); }
export function repoRoot() { return activeRoot; }

export function indexPath() { return join(activeRoot, "AIDOCS", "_index.json"); }
export function stagingDir() { return join(activeRoot, "AIDOCS", "tools", "staging"); }
export function statePath() { return join(activeRoot, "AIDOCS", "tools", "state.json"); }
// Where fetch-engine lands an engine source for an upgrade or a re-setup (gitignored).
export function installEngineDir() { return join(activeRoot, "INSTALL", "engine"); }

// The auto-memory seed folder, where init lays the rules and upstream ships them, and the kinds
// of file it holds: a shared or project rule, and the user profile.
export const AUTOMEMORY_SEED = "AIDOCS/automemory";
export const RULE_FILE = /^(feedback_|reference_|project_).+\.md$/;
export const PROFILE_FILE = /^user_.+\.md$/;

// The router body, the one engine-class file outside AIDOCS.
export const ROUTER = ".claude/skills/321/SKILL.md";

// The engine-class paths: what an upgrade refreshes from upstream (the seed through the
// auto-memory sync), what the snapshot and the orphan pass cover, and what the drift check
// watches. A project file with no upstream counterpart survives by absence.
export const ENGINE_CLASS = [
  "AIDOCS/tools",
  "AIDOCS/SKILL",
  AUTOMEMORY_SEED,
  ROUTER,
];

// A registry-relative value ("./AIDOCS/x") as an absolute path under the active root.
export function fromRoot(rel) { return join(activeRoot, rel.replace(/^\.\//, "")); }

// A regular file, never a folder, so a registry entry that points at a folder is not read.
export function isFile(p) { try { return statSync(p).isFile(); } catch { return false; } }

// A file's text, or null when it is not a regular file (git publishes a link as its target
// path, never what it points at), runs past maxBytes, or reads as binary.
export function readText(abs, maxBytes) {
  let buf;
  try {
    const st = lstatSync(abs);
    if (!st.isFile() || st.size > maxBytes) return null;
    buf = readFileSync(abs);
  } catch { return null; }
  return buf.subarray(0, 8000).includes(0) ? null : buf.toString("utf8");
}

export function readJSON(path) { return JSON.parse(readFileSync(path, "utf8")); }

// The registry is load-bearing, so a missing or malformed one fails loud.
export function loadIndex() {
  const p = indexPath();
  if (!existsSync(p)) throw new Error(`registry not found at ${p}`);
  return readJSON(p);
}

// A registered file's absolute path by its key ("updatememory.memory"), throwing when the
// key is not registered.
export function resolveFile(index, key) {
  const rel = index.files?.[key];
  if (!rel) throw new Error(`no file registered under key "${key}"`);
  return fromRoot(rel);
}

// A registered file's text by its key, or null when the key is unregistered or the path is
// not a regular file. The doctor checks read through this.
export function readRegisteredFile(index, key) {
  const rel = index.files?.[key];
  if (!rel) return null;
  const abs = fromRoot(rel);
  return isFile(abs) ? readFileSync(abs, "utf8") : null;
}

// The path with its longest existing ancestor realpathed (symlinks, junctions, case) and the
// rest re-appended, so a symlink in the existing part cannot carry it outside a root.
export function canonicalPath(p) {
  let abs = resolve(p);
  const tail = [];
  while (!existsSync(abs)) {
    tail.unshift(basename(abs));
    const parent = dirname(abs);
    if (parent === abs) break;
    abs = parent;
  }
  try { abs = realpathSync(abs); } catch { /* best-effort: the lexical form stands */ }
  return tail.length ? join(abs, ...tail) : abs;
}

// Root itself or inside it, compared on canonical paths: the gate every write a manifest or a
// verdict names passes, so a crafted path cannot leave the project through a link.
export function isContained(root, candidate) {
  const rel = relative(canonicalPath(root), canonicalPath(candidate));
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

// STD321_MEMORY_HOME redirects the memory home so the suite never touches the real ~/.claude.
function memoryHome() { return process.env.STD321_MEMORY_HOME || homedir(); }

// Claude Code's memory folder for a project, keyed off its path: the drive letter lowercased,
// and the colon, separators, and underscores each a "-". init records the result as
// auto_memory.path, and later passes read that record rather than re-derive it.
export function claudeMemoryDir(root) {
  const key = resolve(root).replace(/^([A-Za-z]):/, (_, d) => `${d.toLowerCase()}:`).replace(/[:\\/_]/g, "-");
  return join(memoryHome(), ".claude", "projects", key, "memory");
}

// The runtime path is stored home-relative ("~/.claude/...") so a tracked registry never names
// a user or a machine layout. A path outside home passes through unchanged.
export function toHomeRef(abs) {
  const home = memoryHome();
  return abs.startsWith(home) ? `~${abs.slice(home.length)}`.replace(/\\/g, "/") : abs.replace(/\\/g, "/");
}
export function fromHomeRef(ref) {
  return ref?.startsWith("~") ? join(memoryHome(), ref.slice(1)) : ref;
}

// The local-time YYYYMMDD-HHMM stamp a dated file name carries, local because people read the
// names. One pass shares one stamp, so the files it writes pair up by name.
export function fileStamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`;
}

// customizations[] as root-relative paths. The entries are hand-written, so "./x", "x", and a
// backslashed path name one file, and a prefixed entry would otherwise protect nothing.
export function customizedPaths(index) {
  const entries = Array.isArray(index.customizations) ? index.customizations : [];
  return new Set(entries.filter((p) => typeof p === "string").map((p) => p.replace(/\\/g, "/").replace(/^\.\//, "")));
}

// The seed folder, root-relative.
export function autoMemorySeed(index) {
  return (index.auto_memory?.seed || AUTOMEMORY_SEED).replace(/^\.\//, "");
}

// The runtime folder the model loads, absolute, or null when the registry names none to trust.
// A bare relative value would resolve against the process cwd and send a --root run's rules
// wherever the engine was launched, so only an absolute or home-relative path counts.
export function autoMemoryRuntime(index) {
  const ref = index.auto_memory?.path;
  const external = typeof ref === "string" && ref.length > 0 && (ref.startsWith("~") || isAbsolute(ref));
  return external ? fromHomeRef(ref) : null;
}
