// doctor.mjs - checks the project, backing the `doctor` command, and prints only what it finds. An
// error exits 20 and stops a push, a warning never does. The checks live in doctorIntegrity.mjs and
// doctorExposure.mjs.

import { runExposureChecks } from "./doctorExposure.mjs";
import { runIntegrityChecks } from "./doctorIntegrity.mjs";
import { plural } from "./text.mjs";

export function cmdDoctor(index) {
  const arms = [runIntegrityChecks(index), runExposureChecks(index)];
  const print = (kind, label) => {
    const found = arms.flatMap((arm) => Object.entries(arm[kind])).flatMap(([check, issues]) => issues.map((issue) => `${label}: [${check}] ${issue}`));
    for (const line of found) console.log(line);
    return found.length;
  };
  const errors = print("errors", "error");
  const warnings = print("warns", "warning");
  console.log(errors + warnings === 0 ? "doctor: everything is in order." : `doctor: ${errors} ${plural(errors, "error", "errors")}, ${warnings} ${plural(warnings, "warning", "warnings")}.`);
  if (errors > 0) process.exit(20);
}
