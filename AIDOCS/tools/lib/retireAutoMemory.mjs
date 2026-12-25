// retireAutoMemory.mjs - the one-time step away from the rules 0.1 shipped, backing the
// `automemory_retire` manifest op. They contradict the shared rules of today, so both copies go, the
// project's and the one in Claude's memory. What goes is kept in TEMP first, and a project's own
// notes stay where they are.

import { cpSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { claudeProjectDir, customizedPaths, isContained } from "./paths.mjs";

export const OLD_RULES = "AIDOCS/automemory";
const KEPT = "TEMP/old-rules";
const INDEX = "MEMORY.md";
// The profile shipped as a form with this line in it. Once it's filled in, it's the project's own.
const FORM = { file: "user_name.md", line: "(Rename this file to" };

// The index without its lines for the old rules, or null when that leaves nothing but headings.
function trimIndex(text, old) {
  const lines = text.split("\n");
  const rest = lines.filter((line) => !old.has(line.match(/^\s*- .*?\]\((?:\.\/)?([^)]+)\)/)?.[1]));
  return rest.length === lines.length || rest.some((line) => line.trim() && !line.startsWith("#")) ? rest.join("\n") : null;
}

// Takes the old rules out of one folder. `own` names those the project made its own.
function retireFrom(dir, keep, { files, own }, dryRun) {
  if (!existsSync(dir)) return { gone: 0, left: 0 };
  const read = (name) => readFileSync(join(dir, name), "utf8");
  const notes = readdirSync(dir).filter((name) => name.endsWith(".md") && name !== INDEX);
  const gone = notes.filter((name) => files.includes(name) && !own.has(name) && (name !== FORM.file || read(name).includes(FORM.line)));
  const left = notes.filter((name) => !gone.includes(name));
  const index = existsSync(join(dir, INDEX)) ? read(INDEX) : "";
  const trimmed = trimIndex(index, new Set(files.filter((name) => !left.includes(name))));
  if (!dryRun) {
    // All of it is kept before any of it goes, and the index only when it changes, so a run that
    // finishes an earlier one never keeps the trimmed index over the whole one.
    for (const name of trimmed === index ? gone : [...gone, INDEX]) cpSync(join(dir, name), join(keep, name));
    for (const name of gone) rmSync(join(dir, name));
    if (trimmed === null) rmSync(join(dir, INDEX));
    else if (trimmed !== index) writeFileSync(join(dir, INDEX), trimmed, "utf8");
  }
  return { gone: gone.length, left: left.length };
}

export function applyAutoMemoryRetire({ files }, index, _source, root, dryRun) {
  const project = join(root, OLD_RULES);
  if (!isContained(root, project)) throw new Error(`${OLD_RULES} leads out of the project through a link`);
  const inFolder = (path) => typeof path === "string" && path.replace(/\\/g, "/").replace(/^\.\//, "").startsWith(`${OLD_RULES}/`);
  const own = new Set([...customizedPaths(index)].filter(inFolder).map((path) => path.slice(OLD_RULES.length + 1)));
  const recorded = index.auto_memory !== undefined;
  // Where Claude Code keeps this folder's memory. The path 0.1 recorded isn't asked, since a second copy
  // of the project carries the first one's.
  const memory = join(claudeProjectDir(root), "memory");

  const here = retireFrom(project, join(root, KEPT, "project"), { files, own }, dryRun);
  const claude = retireFrom(memory, join(root, KEPT, "claude"), { files, own }, dryRun);
  if (!dryRun && existsSync(project) && readdirSync(project).every((name) => name === ".gitkeep")) rmSync(project, { recursive: true });
  delete index.auto_memory;
  index.customizations = (index.customizations ?? []).filter((path) => !inFolder(path));

  if (here.gone + claude.gone === 0) return { applied: recorded, note: "no rules from before 0.2 left to take out" };
  const stay = here.left + claude.left > 0 ? `. The project's own notes stay, ${here.left} there and ${claude.left} in Claude's memory` : "";
  return { applied: true, note: `took the old rules out of ${OLD_RULES} (${here.gone}) and Claude's memory (${claude.gone}), with copies in ${KEPT}${stay}` };
}
