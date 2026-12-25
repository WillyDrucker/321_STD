// paths.mjs - where things live and how the registry resolves. SOURCE_ROOT is the engine's own
// project, the skeleton init copies from. The active root is the project the commands act on:
// SOURCE_ROOT by default, since a steady project runs its own engine, or --root's target.

import { existsSync, lstatSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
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
export function statePath() { return join(activeRoot, "AIDOCS", "tools", "state.json"); }
// Where fetch-engine lands an engine source for an upgrade or a re-setup (gitignored).
export function installEngineDir() { return join(activeRoot, "INSTALL", "engine"); }

// The shared rules, which Claude Code loads from here by itself. A project has them by having the
// folder, so a sync brings it up to date and never adds it.
export const RULES = ".claude/rules/321_STD";

// The router body.
export const ROUTER = ".claude/skills/321/SKILL.md";

// The engine-class paths: what an upgrade refreshes from upstream, what the snapshot covers, and
// what the drift check watches. A project's own runbook survives there. The scripts and the rules
// folder become a copy of upstream's.
export const ENGINE_CLASS = [
  "AIDOCS/tools",
  "AIDOCS/SKILL",
  RULES,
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

export function saveIndex(index) { writeFileSync(indexPath(), `${JSON.stringify(index, null, 2)}\n`, "utf8"); }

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

// STD321_HOME stands in for the user's home, so the tests never touch the real ~/.claude.
export function home() { return process.env.STD321_HOME || homedir(); }

// Claude Code's own folder for a project, with its transcripts and its memory folder. It's named
// after the project's path: every character but a letter or a digit is a "-", and the drive letter
// is lowercase here.
export function claudeProjectDir(root) {
  const key = resolve(root).replace(/^[A-Z](?=:)/, (d) => d.toLowerCase()).replace(/[^A-Za-z0-9]/g, "-");
  return join(home(), ".claude", "projects", key);
}

// customizations[] as root-relative paths. The entries are hand-written, so "./x", "x", and a
// backslashed path name one file, and a prefixed entry would otherwise protect nothing.
export function customizedPaths(index) {
  const entries = Array.isArray(index.customizations) ? index.customizations : [];
  return new Set(entries.filter((p) => typeof p === "string").map((p) => p.replace(/\\/g, "/").replace(/^\.\//, "")));
}
