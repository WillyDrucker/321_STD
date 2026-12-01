// upgrade.mjs - drives the project up to the fetched engine, backing the `upgrade` command: the
// manifest ops the journal lacks, the engine-class copy, the auto-memory settle, the skill
// dispatch, and the version bump, in one pass. Two-phase, as commit is: every op rehearses
// against a copy of the registry first, and a failure stops the run before a write.

import { existsSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { engineDriftNote } from "./engineDrift.mjs";
import { fetchedEngine } from "./fetchEngine.mjs";
import { installLog } from "./installLog.mjs";
import { orphansLeft } from "./orphans.mjs";
import { customizedPaths, indexPath, repoRoot } from "./paths.mjs";
import { reconcileRouterQuickRef } from "./routerQuickRef.mjs";
import { migrateLegacyWatermarkKeys, reconcilePending, stampSynced } from "./state.mjs";
import { syncAutoMemory } from "./syncAutoMemory.mjs";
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

export function cmdUpgrade(index, args) {
  const root = repoRoot();
  const dryRun = args.includes("--dry-run");
  const tag = dryRun ? " (dry-run)" : "";
  // An op or the copy could overwrite a hand edit the reconcile pass has in flight.
  if (reconcilePending() && !args.includes("--force")) refuse("upgrade: refusing while reconcile_pending is set. Run /321 -Update to distill first, or --force for manual recovery.");
  const { source, index: sourceIndex, operations } = fetchedEngine("upgrade");

  index.engine = index.engine || {};
  index.engine.operations_applied = index.engine.operations_applied || [];
  index.customizations = index.customizations || [];
  const journal = new Set(index.engine.operations_applied);
  const missing = operations.filter((op) => !journal.has(op.name));

  // A dry run reports the rehearsal itself. A real run snapshots the engine-class state only
  // once the rehearsal passes, before any handler writes: AIDOCS/ is gitignored on a public
  // project, so the snapshot is its only way back.
  const rehearsal = runOps(missing, dryRun ? index : structuredClone(index), source, root, true);
  if (rehearsal.counts.failed > 0) refuse(`upgrade${tag}: ${rehearsal.counts.failed} operation(s) failed - nothing changed. Resolve and re-run.`, rehearsal.notes);
  if (!dryRun) snapshotPriorEngine(root);
  const { notes, counts } = dryRun ? rehearsal : runOps(missing, index, source, root, false);
  // FRICTION: a write that fails mid-apply leaves the earlier ops' files in place, and the
  // journal is never written. Every op is idempotent, so the re-run resumes.
  if (counts.failed > 0) refuse(`upgrade: ${counts.failed} operation(s) failed while applying - the copy step did not run. Resolve and re-run.`, notes);

  const copyReport = copyEngineClass(source, root, customizedPaths(index), index.graduated, dryRun);
  const autoMemoryReport = syncAutoMemory(source, index, dryRun);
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
  if (!dryRun) writeFileSync(indexPath(), `${JSON.stringify(index, null, 2)}\n`, "utf8");
  // state.json's watermark keys sit outside the manifest's reach, so a legacy key folds here.
  const watermarkRenames = dryRun ? [] : migrateLegacyWatermarkKeys();
  if (!dryRun) stampSynced();

  console.log(`upgrade${tag}: ${counts.applied} applied, ${counts.noop} no-op, ${counts.deferred} deferred, ${counts.unsupported} unsupported, ${counts.failed} failed`);
  console.log(`copy${tag}: ${copyReport.changed} changed, ${copyReport.identical} identical, ${copyReport.skipped} skipped`);
  for (const n of notes) console.log(`  ${n}`);
  for (const s of copyReport.skipList) console.log(`  SKIP ${s}`);
  if (autoMemoryReport) console.log(`  ${autoMemoryReport}${tag}`);
  if (versionNote) console.log(`  ${versionNote}`);
  if (routerReport?.dropped.length > 0) console.log(`  router${tag}: pruned ${routerReport.dropped.length} stale quick-ref line(s) (${routerReport.dropped.join(", ")})`);
  if (dispatchChanged) console.log(`  skills${tag}: dispatch rebuilt, ${Object.keys(index.skills.dispatch).length} registered`);
  if (watermarkRenames.length > 0) console.log(`  state${tag}: migrated legacy watermark key(s) (${watermarkRenames.join(", ")})`);

  // An internal op name says nothing about the flag a user types, so a renamed skill is
  // reported as the flag change it is.
  const renamed = missing.filter((op) => op.type === "skill_rename" && index.engine.operations_applied.includes(op.name));
  if (renamed.length > 0) {
    console.log("");
    console.log("Command flag changes from this upgrade:");
    for (const op of renamed) console.log(`  ${flagFromFilename(op.from).flag} -> ${op.flag_to || flagFromFilename(op.to).flag}`);
  }

  if (!dryRun) {
    // Read while the fetched engine is still here, since the cleanup below removes it on a
    // graduated project. Best-effort: a failed read never fails the upgrade.
    try { for (const l of orphansLeft(index, source) ?? []) console.log(`  ${l}`); } catch { /* best-effort */ }
    const graduated = index.graduated === true;
    // A graduated project's INSTALL/ goes with the cleanup, so its log would have no home.
    if (!graduated) installLog(root, `upgrade: ${counts.applied} applied, ${counts.noop} no-op, ${counts.unsupported} unsupported, ${copyReport.changed} changed, ${copyReport.identical} identical, ${copyReport.skipped} skipped${versionNote ? `, ${versionNote}` : ""}`);
    try {
      cleanupInstallAfterUpgrade(root, graduated);
    } catch (e) {
      console.warn(`upgrade: cleanup of INSTALL/ failed (${e.message}). The upgrade itself succeeded - remove INSTALL/engine by hand.`);
    }
  }

  // The bump just landed in the working tree while HEAD carries the old version, so the
  // commit reminder fires exactly when it is owed.
  const driftNote = engineDriftNote(index);
  if (driftNote) console.log(`  ${driftNote}`);
}

// A graduated project's INSTALL/ existed only for this upgrade, so it all goes. Mid-onboarding,
// the runbooks and INSTALL.log stay and only the fetched engine is removed.
function cleanupInstallAfterUpgrade(root, graduated) {
  const installDir = join(root, "INSTALL");
  if (!existsSync(installDir)) return;
  rmSync(graduated ? installDir : join(installDir, "engine"), { recursive: true, force: true });
}
