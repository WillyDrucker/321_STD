// compareEngine.mjs - "is there anything to sync", backing the `compare` command: the local and
// the fetched engine.version, and the manifest ops the journal lacks. An update check, never an
// apply preview (that is upgrade --dry-run). Read-only, exits 0, or 20 with nothing fetched.

import { engineDriftNote } from "./engineDrift.mjs";
import { fetchedEngine } from "./fetchEngine.mjs";

export function cmdCompare(index) {
  // The commit reminder reads only the tree and git, so it prints before a missing fetch exits.
  const driftNote = engineDriftNote(index);
  if (driftNote) console.log(driftNote);

  const upstream = fetchedEngine("compare");
  const localVersion = index.engine?.version || "(unset)";
  const upstreamVersion = upstream.index.engine?.version || "(unset)";
  const applied = new Set(index.engine?.operations_applied || []);
  const pending = upstream.operations.filter((op) => !applied.has(op.name));

  if (localVersion === upstreamVersion) console.log(`compare: local and upstream both ${localVersion}.`);
  else console.log(`compare: local ${localVersion} -> upstream ${upstreamVersion}.`);

  if (pending.length === 0) {
    if (localVersion === upstreamVersion) console.log("  up to date - no operations pending, nothing to sync.");
    else console.log("  engine-only refresh - the version bumped but no structural operations are pending. -UpdateSync copies the new engine code.");
    return;
  }
  console.log(`  ${pending.length} operation(s) pending (in the upstream manifest, not yet in engine.operations_applied[]):`);
  for (const op of pending) console.log(`    - ${op.name} (${op.type})`);
  console.log("  Run /321 -UpdateSync to apply.");
}
