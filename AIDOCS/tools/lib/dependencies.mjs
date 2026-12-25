// dependencies.mjs - the packages that came or went since MEMORY was last updated, the sign that its
// Stack, Architecture, Environment or Pipeline may no longer hold. Names only, since a new version
// of a package changes none of them.

import { readFileSync } from "node:fs";

import { fromRoot } from "./paths.mjs";

// The sorted names package.json lists, or null when there is none that reads.
export function dependencyNames() {
  try {
    const { dependencies, devDependencies } = JSON.parse(readFileSync(fromRoot("package.json"), "utf8"));
    return Object.keys({ ...dependencies, ...devDependencies }).sort();
  } catch { return null; }
}

const some = (names) => `${names.slice(0, 6).join(", ")}${names.length > 6 ? ` (+${names.length - 6})` : ""}`;

// One line naming what changed, or null. With nothing recorded yet there is nothing to compare.
export function dependencyChange(state) {
  const now = dependencyNames();
  const before = state.updatememory?.dependencies;
  if (!now || !before) return null;
  const added = now.filter((n) => !before.includes(n));
  const removed = before.filter((n) => !now.includes(n));
  const parts = [added.length && `added: ${some(added)}`, removed.length && `removed: ${some(removed)}`].filter(Boolean);
  return parts.length ? `dependencies changed since then (${parts.join(" | ")}). Check that MEMORY's Stack, Architecture, Environment and Pipeline still hold.` : null;
}
