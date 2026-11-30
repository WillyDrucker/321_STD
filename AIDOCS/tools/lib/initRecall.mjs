// initRecall.mjs - the values a reinstall recalls, so a re-run keeps what the first install
// recorded: the privacy mode, the runtime memory path, and engine.upstream. Each reads the live
// registry first, then the copy migrate-archive moved into <NAME>_SETUP_ARCHIVE/ for a migration.

import { existsSync } from "node:fs";
import { join } from "node:path";

import { readJSON } from "./paths.mjs";

function recallField(target, name, pluck) {
  for (const p of [
    join(target, "AIDOCS", "_index.json"),
    join(target, "AIDOCS", `${name}_SETUP_ARCHIVE`, "AIDOCS", "_index.json"),
  ]) {
    if (!existsSync(p)) continue;
    try { const v = pluck(readJSON(p)); if (v) return v; } catch { /* best-effort: a malformed registry is skipped */ }
  }
  return undefined;
}

// The recorded mode, or private: tracking everything is the safe default, since a missed recall
// then never hides a private project's knowledge.
export function recallPrivacy(target, name) {
  return recallField(target, name, (j) => j.privacy) ?? "private";
}

// The recorded runtime path, absolute (a legacy install) or home-relative, or null so the caller
// derives one.
export function recallMemoryPath(target, name) {
  return recallField(target, name, (j) => j.auto_memory?.path) ?? null;
}

// The recorded upstream, or "" as the template ships it. A migration moves the registry aside
// before init re-runs, so without the recall the project would lose its sync source. An explicit
// --upstream still wins.
export function recallUpstream(target, name) {
  return recallField(target, name, (j) => j.engine?.upstream) ?? "";
}
