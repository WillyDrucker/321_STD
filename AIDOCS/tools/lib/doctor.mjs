// doctor.mjs - validates the project against its registry, backing the `doctor` command. It runs
// the structural, exposure, and content arms, prints each group, and exits by the worst error:
// 20 for a structural break or a leak (a sync or a push stops), 10 for content debt with the
// structure intact, 0 otherwise. The rules live in the arms.

import { runContentChecks } from "./doctorContent.mjs";
import { runExposureChecks } from "./doctorExposure.mjs";
import { runIntegrityChecks } from "./doctorIntegrity.mjs";
import { engineDriftNote } from "./engineDrift.mjs";

// The warnings a reconcile pass clears as it distills, counted apart from the steady advisory
// ones so a graduated project's warnings never read as a reconcile in flight.
const RECONCILE_WARN = new Set(["Size caps", "Import residue", "Banned prose in historical (reconcile target)"]);

export function cmdDoctor(index) {
  const integrity = runIntegrityChecks(index);
  const exposure = runExposureChecks(index);
  const content = runContentChecks(index);
  const warnChecks = { ...integrity.warns, ...exposure.warns, ...content.warns };

  const structuralErrors = printErrorTier({ ...integrity.errors, ...exposure.errors });
  const contentErrors = printErrorTier(content.errors);
  const errors = structuralErrors + contentErrors;

  let reconcileWarns = 0, otherWarns = 0;
  for (const [name, issues] of Object.entries(warnChecks)) {
    console.log(`[${name}]`);
    if (issues.length === 0) { console.log("  ok"); continue; }
    if (RECONCILE_WARN.has(name)) reconcileWarns += issues.length; else otherWarns += issues.length;
    for (const i of issues) console.log(`  - ${i} (warning)`);
  }

  // The commit reminder rides with every verdict and never changes the exit.
  const driftNote = engineDriftNote(index);
  if (driftNote) console.log(`\n${driftNote}`);

  if (errors === 0 && reconcileWarns === 0 && otherWarns === 0) {
    console.log("\ndoctor: all checks passed.");
    return;
  }
  if (errors === 0) {
    // A graduated project has no migration in flight, so its reconcile-class warnings are
    // plain distillation targets.
    const reconcileHint = index.graduated === true
      ? "distillation targets (run /321 -Update to distill)"
      : "expected mid-migration, cleared by distillation";
    const msgs = [];
    if (reconcileWarns) msgs.push(`${reconcileWarns} reconcile warning(s) - ${reconcileHint}`);
    if (otherWarns) msgs.push(`${otherWarns} advisory warning(s) - steady-state (privacy drift, sub-section budget), not a reconcile target`);
    console.log(`\ndoctor: structure clean. ${msgs.join(". ")}.`);
    return;
  }

  const warnTail = reconcileWarns + otherWarns ? `, ${reconcileWarns + otherWarns} warning(s)` : "";
  if (structuralErrors > 0) {
    console.log(`\ndoctor: ${errors} issue(s)${warnTail} found (${structuralErrors} structural). Exit 20.`);
    process.exit(20);
  }
  console.log(`\ndoctor: ${contentErrors} content issue(s)${warnTail} found, structure clean - pre-existing content debt, not a structural failure. Exit 10.`);
  process.exit(10);
}

// One error group printed, its issue count returned.
function printErrorTier(checks) {
  let count = 0;
  for (const [name, issues] of Object.entries(checks)) {
    console.log(`[${name}]`);
    if (issues.length === 0) { console.log("  ok"); continue; }
    count += issues.length;
    for (const i of issues) console.log(`  - ${i}`);
  }
  return count;
}
