// paths.mjs - where things are in the project these scripts sit in, and how its registry is read.

import { existsSync, lstatSync, readFileSync, realpathSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// The project's folder, three up from AIDOCS/tools/lib.
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
export const REGISTRY = "AIDOCS/_index.json";
export const TOOLS = "AIDOCS/tools";
// This PC's own record, which sits beside the scripts and never travels.
export const STATE = `${TOOLS}/state.json`;

// Claude Code loads the rules and the skills from here by itself. The shared rules have a folder of
// their own, and a project has them by having it. A skill can't sit in a group folder, so the registry
// names the shared ones.
export const RULES = ".claude/rules/321_STD";
export const SKILLS = ".claude/skills";

// How 321_STD's own lines in a public project's .gitignore begin, the ones that keep the notes off git.
export const GATE = "# Privacy gate (public) - BEGIN";

// What 321_STD owns in a project, and an update replaces. Everything else is the project's own.
export const sharedFolders = (index) => [TOOLS, RULES, ...(index.engine?.skills ?? []).map((name) => `${SKILLS}/${name}`)];

export const fromRoot = (rel) => join(ROOT, rel);

// A regular file, never a folder.
export function isFile(path) { try { return statSync(path).isFile(); } catch { return false; } }

// A file's text, or null when it isn't a regular file (git publishes a link as its target path, never
// what it points at), runs past maxBytes, or reads as binary.
export function readText(path, maxBytes) {
  let bytes;
  try {
    const info = lstatSync(path);
    if (!info.isFile() || info.size > maxBytes) return null;
    bytes = readFileSync(path);
  } catch { return null; }
  return bytes.subarray(0, 8000).includes(0) ? null : bytes.toString("utf8");
}

export const readJSON = (path) => JSON.parse(readFileSync(path, "utf8"));

export function loadIndex() {
  if (!existsSync(fromRoot(REGISTRY))) throw new Error(`there's no ${REGISTRY} in ${ROOT}`);
  return readJSON(fromRoot(REGISTRY));
}

export function saveIndex(index, root = ROOT) { writeFileSync(join(root, REGISTRY), `${JSON.stringify(index, null, 2)}\n`, "utf8"); }

// Where a note is, and the push and audit files beside it. The place follows from the project's name, so
// nothing has to look it up: AIDOCS/<NAME>_SESSION.md.
export const notePath = (index, note) => `AIDOCS/${index.project_name}_${note}.md`;

// A note's text, or null when there's no regular file in its place.
export function readNote(index, note) {
  const path = fromRoot(notePath(index, note));
  return isFile(path) ? readFileSync(path, "utf8") : null;
}

// The path with its longest existing part resolved (links, junctions) and the rest put back.
export function canonicalPath(path) {
  let there = resolve(path);
  const rest = [];
  while (!existsSync(there)) {
    rest.unshift(basename(there));
    const parent = dirname(there);
    if (parent === there) break;
    there = parent;
  }
  try { there = realpathSync(there); } catch { /* the path as written has to do */ }
  return join(there, ...rest);
}

// Whether a path in the project is really there, with no link on the way. Every write that a registry, a
// name or an update decides goes through this, so none of them can land anywhere else.
export const inPlace = (root, rel) => relative(canonicalPath(root), canonicalPath(join(root, rel))).replaceAll("\\", "/") === rel;

// Claude Code's own folder for a project, where its transcripts are. It's named after the project's path:
// every character but a letter or a digit is a "-", and the drive letter is lowercase here. STD321_HOME
// stands in for the user's home, so the tests never touch the real one.
export function claudeProjectDir(root) {
  const key = resolve(root).replace(/^[A-Z](?=:)/, (drive) => drive.toLowerCase()).replace(/[^A-Za-z0-9]/g, "-");
  return join(process.env.STD321_HOME || homedir(), ".claude", "projects", key);
}
