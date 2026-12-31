// mark.mjs - closes an update once the notes are edited, backing the `mark` command. It checks them,
// archives the oldest of a long log, clears archives after 30 days and records the update. A broken
// note, or text past its limit, stops it before a write.

import { rmSync } from "node:fs";

import { archiveOldest, clearOldArchives } from "./archive.mjs";
import { checkLimits, checkShape, newestBullets } from "./notes.mjs";
import { fromRoot, SAID } from "./paths.mjs";
import { coveredTo, loadState, saveState, sessionId } from "./state.mjs";
import { plural } from "./text.mjs";

export function cmdMark(index) {
  const state = loadState();
  // A lost section is reported alone, since the rest can't be read without it.
  const broken = checkShape(index);
  const issues = broken.length > 0 ? broken : checkLimits(index, state.update?.newest ?? null);
  if (issues.length > 0) {
    console.error("mark: fix these and run it again. Nothing was recorded.");
    for (const issue of issues) console.error(`  - ${issue}`);
    process.exitCode = 13;
    return;
  }

  const newest = newestBullets(index);
  archiveOldest(index);
  const cleared = clearOldArchives(index);
  if (cleared) console.log(`mark: cleared ${cleared} archive ${plural(cleared, "file", "files")} older than 30 days.`);
  // The next update goes on from what this session's context showed, since a message can land and a package
  // come while the notes are written. A session that read nothing covers nothing.
  const read = state.read?.by === sessionId() ? state.read : { at: new Date(coveredTo(state)).toISOString() };
  saveState({
    update: {
      at: new Date().toISOString(),
      covered_to: read.at,
      newest,
      // A package.json that couldn't be read keeps the last list.
      dependencies: read.dependencies ?? state.update?.dependencies,
    },
  });
  rmSync(fromRoot(SAID), { force: true });
  console.log("mark: the update is recorded.");
}
