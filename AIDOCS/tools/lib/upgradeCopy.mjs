// upgradeCopy.mjs - the engine-class copy step of an upgrade, and the snapshot taken before
// anything mutates. The copy walks the SOURCE tree, so a project file with no upstream
// counterpart is never touched, a customizations[] path is skipped and reported, and a
// byte-identical file counts apart from a change, so a same-version sweep never churns.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

import { AUTOMEMORY_SEED, ENGINE_CLASS } from "./paths.mjs";

// The engine-class paths copied to TEMP/engine-backup-pre-upgrade/ before anything changes them,
// the only way back on a public project, where AIDOCS/ is gitignored. One slot, so the newest
// rollback target is the only one, and a failed snapshot warns rather than stopping the upgrade.
export function snapshotPriorEngine(root) {
  const dst = join(root, "TEMP", "engine-backup-pre-upgrade");
  try {
    if (existsSync(dst)) rmSync(dst, { recursive: true, force: true });
    mkdirSync(dst, { recursive: true });
    for (const rel of ENGINE_CLASS) {
      const src = join(root, rel);
      if (!existsSync(src)) continue;
      const dstPath = join(dst, rel);
      mkdirSync(dirname(dstPath), { recursive: true });
      cpSync(src, dstPath, { recursive: true });
    }
  } catch (e) {
    console.warn(`upgrade: pre-upgrade engine snapshot failed (${e.message}). Continuing - re-fetch from upstream is the recovery if the upgrade misbehaves.`);
  }
}

// Replaces each engine-class file that differs from the source, outside customizations[].
// A graduated project drops SKILL_SETUP.md if a source copy lands. dryRun counts what
// would copy without writing.
export function copyEngineClass(source, root, skip, graduated, dryRun) {
  const counters = { changed: 0, identical: 0, skipped: 0, skipList: [] };

  for (const rel of ENGINE_CLASS) {
    // Rules move through the auto-memory sync, where the newer body wins. A copy here
    // would overwrite a project's newer rule before that comparison runs.
    if (rel === AUTOMEMORY_SEED) continue;
    const src = join(source, rel);
    const dst = join(root, rel);
    if (!existsSync(src)) continue;
    if (statSync(src).isDirectory()) {
      copyDirRecursive(src, dst, rel, skip, counters, dryRun);
    } else {
      copyFile(src, dst, rel, skip, counters, dryRun);
    }
  }

  if (graduated && !dryRun) {
    const setupBody = join(root, "AIDOCS", "SKILL", "SKILL_SETUP.md");
    if (existsSync(setupBody)) rmSync(setupBody, { force: true });
  }

  return counters;
}

function copyDirRecursive(srcDir, dstDir, relRoot, skip, counters, dryRun) {
  if (!dryRun && !existsSync(dstDir)) mkdirSync(dstDir, { recursive: true });
  for (const entry of readdirSync(srcDir)) {
    const srcEntry = join(srcDir, entry);
    const dstEntry = join(dstDir, entry);
    const relEntry = `${relRoot}/${entry}`;
    if (statSync(srcEntry).isDirectory()) {
      copyDirRecursive(srcEntry, dstEntry, relEntry, skip, counters, dryRun);
    } else {
      copyFile(srcEntry, dstEntry, relEntry, skip, counters, dryRun);
    }
  }
}

function copyFile(srcFile, dstFile, relPath, skip, counters, dryRun) {
  // customizations[] is the user's opt-out, reported so the skip is never silent.
  if (skip.has(relPath)) {
    counters.skipList.push(`${relPath} (customizations[])`);
    counters.skipped++;
    return;
  }
  // A byte-identical file is left alone and counted apart, so a same-version sweep reads
  // "0 changed" and an unlisted hand edit the copy replaces shows as a change.
  if (sameContent(srcFile, dstFile)) {
    counters.identical++;
    return;
  }
  if (!dryRun) {
    const dir = dirname(dstFile);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    cpSync(srcFile, dstFile);
  }
  counters.changed++;
}

// Byte-equal, or false when either side is missing or unreadable, which copies.
function sameContent(a, b) {
  try {
    return readFileSync(a).equals(readFileSync(b));
  } catch {
    return false;
  }
}
