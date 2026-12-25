// mark.mjs - closes an update once the notes are edited, backing the `mark` command. It checks them,
// archives the oldest of a long log, clears archives after 30 days and records the update. A broken
// note, or text past its limit, stops it before a write.

import { archiveOldest, clearOldArchives } from "./archive.mjs";
import { dependencyNames } from "./dependencies.mjs";
import { checkLimits, checkShape, newestBullets } from "./notes.mjs";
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
    process.exit(13);
  }

  const newest = newestBullets(index);
  archiveOldest(index);
  const cleared = clearOldArchives(index);
  if (cleared) console.log(`mark: cleared ${cleared} archive ${plural(cleared, "file", "files")} older than 30 days.`);
  // The next update reads on from where this session's context did, since a message can land while the
  // notes are written. A session that read nothing covers nothing, so the start stays.
  const { read } = state;
  saveState({
    update: {
      at: new Date().toISOString(),
      covered_to: read?.by === sessionId() ? read.at : new Date(coveredTo(state)).toISOString(),
      newest,
      // A package.json that can't be read right now keeps the last list.
      dependencies: dependencyNames() ?? state.update?.dependencies,
    },
  });
  console.log("mark: the update is recorded.");
}
