// doctor.mjs - checks the project, backing the `doctor` command, and prints only what it finds. An
// error exits 20 and stops a push or a sync, a warning never does. The checks live in
// doctorIntegrity.mjs and doctorExposure.mjs.

import { runExposureChecks } from "./doctorExposure.mjs";
import { runIntegrityChecks } from "./doctorIntegrity.mjs";
import { engineDriftNote } from "./engineDrift.mjs";
import { plural } from "./text.mjs";

export function cmdDoctor(index) {
  const arms = [runIntegrityChecks(index), runExposureChecks(index)];
  const print = (kind, label) => {
    let count = 0;
    for (const [check, issues] of arms.flatMap((arm) => Object.entries(arm[kind]))) {
      count += issues.length;
      for (const issue of issues) console.log(`${label}: [${check}] ${issue}`);
    }
    return count;
  };
  const errors = print("errors", "error");
  const warnings = print("warns", "warning");
  const drift = engineDriftNote(index);
  if (drift) console.log(`note: ${drift}`);
  console.log(errors + warnings === 0 ? "doctor: everything is in order." : `doctor: ${errors} ${plural(errors, "error", "errors")}, ${warnings} ${plural(warnings, "warning", "warnings")}.`);
  if (errors > 0) process.exit(20);
}
