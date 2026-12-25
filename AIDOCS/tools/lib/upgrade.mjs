// upgrade.mjs - drives the project up to the fetched engine, backing the `upgrade` command: the
// manifest ops the journal lacks, the engine-class copy, a public project's gate, the skill
// dispatch, and the version bump, in one pass. The ops and the copy rehearse first, and a failure
// stops the run before a write.

import { engineDriftNote } from "./engineDrift.mjs";
import { fetchedEngine } from "./fetchEngine.mjs";
import { clearInstall } from "./graduate.mjs";
import { customizedPaths, repoRoot, saveIndex } from "./paths.mjs";
import { refreshGate } from "./privacy.mjs";
import { reconcileRouterQuickRef } from "./routerQuickRef.mjs";
import { stampSynced } from "./state.mjs";
import { flagFromFilename, registeredSkills } from "./syncSkills.mjs";
import { copyEngineClass, snapshotPriorEngine } from "./upgradeCopy.mjs";
import { HANDLERS } from "./upgradeOps.mjs";

const LABEL = { applied: "APPLY", deferred: "DEFER", noop: "NO-OP" };

function refuse(message, notes = []) {
  console.error(message);
  for (const n of notes) console.error(`  ${n}`);
  process.exit(20);
}

// Each missing op through its handler. A throw is collected, so one run shows every failure,
// and a deferred op (a customizations[] skip) stays out of the journal so the next run retries.
function runOps(missing, index, source, root, dryRun) {
  const notes = [];
  const counts = { applied: 0, noop: 0, deferred: 0, unsupported: 0, failed: 0 };
  for (const op of missing) {
    const handler = HANDLERS[op.type];
    if (!handler) { notes.push(`SKIP ${op.name} (unknown type "${op.type}", engine refresh needed)`); counts.unsupported++; continue; }
    try {
      const result = handler(op, index, source, root, dryRun);
      const kind = result.applied ? "applied" : result.deferred ? "deferred" : "noop";
      notes.push(`${LABEL[kind]} ${op.name}: ${result.note}`);
      counts[kind]++;
      if (!dryRun && !result.deferred) index.engine.operations_applied.push(op.name);
    } catch (e) {
      notes.push(`FAIL ${op.name}: ${e.message}`);
      counts.failed++;
    }
  }
  return { notes, counts };
}

export function cmdUpgrade(index, options) {
  const root = repoRoot();
  const dryRun = options["dry-run"] === true;
  const tag = dryRun ? " (dry-run)" : "";
  const { source, index: sourceIndex, operations } = fetchedEngine("upgrade");

  index.engine = index.engine || {};
  index.engine.operations_applied = index.engine.operations_applied || [];
  index.customizations = index.customizations || [];
  const skip = customizedPaths(index);
  const scripts = [...skip].filter((p) => p.startsWith("AIDOCS/tools/"));
  if (scripts.length > 0) refuse(`upgrade${tag}: a script can't be kept back, since the ones around it change. Nothing changed.`, [`Take ${scripts.join(", ")} off customizations, and send what you changed there to 321_STD with review.`]);
  const journal = new Set(index.engine.operations_applied);
  const missing = operations.filter((op) => !journal.has(op.name));

  // A dry run reports the rehearsal itself. A real run snapshots the engine-class state only
  // once the rehearsal passes, before any handler writes: AIDOCS/ is gitignored on a public
  // project, so the snapshot is its only way back.
  const rehearsal = runOps(missing, dryRun ? index : structuredClone(index), source, root, true);
  if (rehearsal.counts.failed > 0) refuse(`upgrade${tag}: ${rehearsal.counts.failed} operation(s) failed - nothing changed. Resolve and re-run.`, rehearsal.notes);
  let copyReport;
  try { copyReport = copyEngineClass(source, root, skip, true); refreshGate(index, root, true); }
  catch (e) { refuse(`upgrade${tag}: ${e.message}. Nothing changed.`); }
  if (!dryRun) {
    try { snapshotPriorEngine(root); }
    catch (e) { refuse(`upgrade: the copy of the current engine into TEMP/ failed (${e.message}) - nothing changed. Resolve and re-run.`, []); }
  }
  // Before the first new file lands, so nothing private is ever open to the next commit.
  const gateChanged = refreshGate(index, root, dryRun);
  const { notes, counts } = dryRun ? rehearsal : runOps(missing, index, source, root, false);
  // FRICTION: a write that fails mid-apply leaves the earlier ops' files in place, and the
  // journal is never written. Every op is idempotent, so the re-run resumes.
  if (counts.failed > 0) refuse(`upgrade: ${counts.failed} operation(s) failed while applying - the copy step did not run. Resolve and re-run.`, notes);

  if (!dryRun) copyReport = copyEngineClass(source, root, skip, false);
  // The copy lands upstream's router verbatim, so its quick-ref may advertise a flag this
  // project no longer registers. The live flag set comes from the bodies on disk.
  const routerReport = reconcileRouterQuickRef(index, dryRun);
  const priorDispatch = JSON.stringify(index.skills?.dispatch ?? {});
  const skills = registeredSkills(index);
  if (skills) index.skills = skills;
  const dispatchChanged = JSON.stringify(index.skills?.dispatch ?? {}) !== priorDispatch;

  const oldVersion = index.engine.version || "(unset)";
  const newVersion = sourceIndex.engine?.version;
  const versionNote = newVersion && newVersion !== oldVersion ? `engine.version: ${oldVersion} -> ${newVersion}` : null;
  if (versionNote && !dryRun) index.engine.version = newVersion;
  if (!dryRun) { saveIndex(index); stampSynced(); }

  console.log(`upgrade${tag}: ${counts.applied} applied, ${counts.noop} no-op, ${counts.deferred} deferred, ${counts.unsupported} unsupported, ${counts.failed} failed`);
  console.log(`copy${tag}: ${copyReport.changed} changed, ${copyReport.identical} identical, ${copyReport.skipped.length} skipped, ${copyReport.removed.length} removed`);
  for (const n of notes) console.log(`  ${n}`);
  for (const s of copyReport.skipped) console.log(`  SKIP ${s} (customizations[])`);
  if (copyReport.removed.length > 0) console.log(`  REMOVE ${copyReport.removed.join(", ")}`);
  if (copyReport.left.length > 0) console.log(`  LEFT ${copyReport.left.join(", ")} (not in 321_STD, so it's the project's to keep or delete)`);
  if (gateChanged) console.log(`  .gitignore${tag}: brought the public gate up to date`);
  if (versionNote) console.log(`  ${versionNote}`);
  if (routerReport?.dropped.length > 0) console.log(`  router${tag}: pruned ${routerReport.dropped.length} stale quick-ref line(s) (${routerReport.dropped.join(", ")})`);
  if (dispatchChanged) console.log(`  skills${tag}: dispatch rebuilt, ${Object.keys(index.skills.dispatch).length} registered`);

  // An internal op name says nothing about the flag a user types, so a renamed skill is
  // reported as the flag change it is, unless a later op took the new one away again.
  const live = new Set(Object.values(index.skills?.dispatch ?? {}).map((d) => d.flag));
  const renamed = missing.filter((op) => op.type === "skill_rename" && index.engine.operations_applied.includes(op.name))
    .map((op) => [flagFromFilename(op.from).flag, op.flag_to || flagFromFilename(op.to).flag]).filter(([, to]) => live.has(to));
  if (renamed.length > 0) {
    console.log("");
    console.log("Command flag changes from this upgrade:");
    for (const [from, to] of renamed) console.log(`  ${from} -> ${to}`);
  }

  if (!dryRun) {
    try { clearInstall(["engine"]); }
    catch (e) { console.warn(`upgrade: INSTALL/engine couldn't be removed (${e.message}). The upgrade itself is done, so delete it by hand.`); }
  }

  // The bump just landed in the working tree while HEAD carries the old version, so the
  // commit reminder fires exactly when it is owed.
  const driftNote = engineDriftNote(index);
  if (driftNote) console.log(`  ${driftNote}`);
}
