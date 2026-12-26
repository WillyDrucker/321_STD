// shared.mjs - which of the shared files this project has changed since they came. The next update
// replaces them, so doctor names them early and the update keeps a copy.

import { existsSync } from "node:fs";
import { join } from "node:path";

import { gitOutput, idsIn, idsOnDisk } from "./git.mjs";
import { REGISTRY, RULES, sharedFolders } from "./paths.mjs";

const versionIn = (text) => { try { return JSON.parse(text).engine.version; } catch { return null; } };

// The commit that brought the version on record has the files as they came. Without it there's nothing to
// compare with, as in a public project, where the registry may be off git.
export function changedHere(root, index) {
  const came = gitOutput(root, ["log", "-1", "--format=%H", "-G", '"version"', "--", REGISTRY]).trim();
  if (!came || versionIn(gitOutput(root, ["show", `${came}:./${REGISTRY}`])) !== index.engine?.version) return [];
  // A project goes without the shared rules by deleting their folder, so that's no change to name.
  const here = sharedFolders(index).filter((folder) => folder !== RULES || existsSync(join(root, RULES)));
  const then = idsIn(root, came, here);
  // A folder that commit doesn't have was off git then, as a public project's rules are. Nothing says how
  // its files came.
  const folders = here.filter((folder) => [...then.keys()].some((rel) => rel.startsWith(`${folder}/`)));
  if (folders.length === 0) return [];
  // What came since, unless git ignores it. What git stopped tracking still counts as it is on disk.
  const since = gitOutput(root, ["ls-files", "--cached", "--others", "--exclude-standard", "-z", "--", ...folders]).split("\0").filter((rel) => rel && !then.has(rel));
  const there = [...then.keys(), ...since].filter((rel) => existsSync(join(root, rel)));
  const now = idsOnDisk(root, there);
  return [...[...then.keys()].filter((rel) => now.get(rel) !== then.get(rel)), ...since.filter((rel) => now.has(rel))];
}
