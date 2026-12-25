// upgradeCopy.mjs - the engine-class copy step of an upgrade, and the snapshot taken before
// anything mutates. The scripts and the shared rules become a copy of upstream's, so what upstream
// dropped goes. Everywhere else a project file with no upstream counterpart is never touched, and a
// customizations[] path is skipped and reported.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { engineClass, isContained, removeFolder, RULES } from "./paths.mjs";

// The engine-class paths copied to TEMP/engine-backup-pre-upgrade/ before anything changes them. The
// copy before it moves to -older, so a run that finishes a failed one, or a second sync right after
// the first, still leaves the files as they were. A failed snapshot throws, so nothing is replaced
// without one.
export function snapshotPriorEngine(root) {
  const dst = join(root, "TEMP", "engine-backup-pre-upgrade");
  if (existsSync(dst)) {
    // Not a rename, which Windows refuses for the same reason removeFolder tries again.
    removeFolder(`${dst}-older`);
    cpSync(dst, `${dst}-older`, { recursive: true });
    removeFolder(dst);
  }
  mkdirSync(dst, { recursive: true });
  // What an upgrade keeps in TEMP may hold private notes, so git passes over the folder even in a
  // project whose own .gitignore doesn't name it.
  writeFileSync(join(root, "TEMP", ".gitignore"), "*\n", "utf8");
  for (const rel of engineClass(root)) {
    const src = join(root, rel);
    if (!existsSync(src)) continue;
    const dstPath = join(dst, rel);
    mkdirSync(dirname(dstPath), { recursive: true });
    cpSync(src, dstPath, { recursive: true });
  }
}

// This PC's record of the project's updates, so upstream's own never takes its place.
const STATE = "AIDOCS/tools/state.json";
// The folders that are upstream's alone, each with the kind of file that goes once upstream drops it.
const UPSTREAM_ONLY = { "AIDOCS/tools": /\.mjs$|^\.gitkeep$/, [RULES]: /\.md$/ };

// Replaces each engine-class file that differs from the source, outside customizations[], and
// says what it did, with the commands and rules it replaces by name. dryRun writes nothing, so a run
// that would leave the project through a link throws before the first write.
export function copyEngineClass(source, root, skip, dryRun) {
  const report = { changed: 0, identical: 0, replaced: [], skipped: [], removed: [], left: [] };

  const copy = (rel) => {
    const [from, to] = [join(source, rel), join(root, rel)];
    if (!isContained(root, to)) throw new Error(`${rel} leads out of the project through a link`);
    if (statSync(from).isDirectory()) { for (const name of readdirSync(from)) copy(`${rel}/${name}`); return; }
    if (rel === STATE) return;
    if (skip.has(rel)) { report.skipped.push(rel); return; }
    if (sameContent(from, to)) { report.identical++; return; }
    if (!rel.startsWith("AIDOCS/tools/") && existsSync(to)) report.replaced.push(rel);
    if (!dryRun) { mkdirSync(dirname(to), { recursive: true }); cpSync(from, to); }
    report.changed++;
  };

  // Anything else upstream doesn't have, a link and a customized file included, stays and is named.
  const dropRetired = (rel, kind) => {
    for (const entry of readdirSync(join(root, rel), { withFileTypes: true })) {
      const path = `${rel}/${entry.name}`;
      if (entry.isDirectory()) dropRetired(path, kind);
      else if (path === STATE || existsSync(join(source, path))) continue;
      else if (entry.isFile() && kind.test(entry.name) && !skip.has(path)) {
        report.removed.push(path);
        if (!dryRun) rmSync(join(root, path));
      } else report.left.push(path);
    }
    if (!dryRun && readdirSync(join(root, rel)).length === 0) rmdirSync(join(root, rel));
  };

  // A project without the rules folder goes without the shared rules, so it isn't laid here.
  const picked = (rel) => existsSync(join(source, rel)) && (rel !== RULES || existsSync(join(root, rel)));
  for (const rel of engineClass(source)) if (picked(rel)) copy(rel);
  for (const [rel, kind] of Object.entries(UPSTREAM_ONLY)) if (picked(rel) && existsSync(join(root, rel))) dropRetired(rel, kind);
  return report;
}

// Byte-equal, or false when either side is missing or unreadable, which copies.
function sameContent(a, b) {
  try {
    return readFileSync(a).equals(readFileSync(b));
  } catch {
    return false;
  }
}
