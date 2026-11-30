// graduate.mjs - ends onboarding, backing the `graduate` command: the -Setup body goes, the
// dispatch is rebuilt without it, INSTALL/ is removed, and the project is marked graduated so a
// later sync never brings -Setup back. Refused while a reconcile is pending, so a project never
// sheds its onboarding before it has distilled.

import { existsSync, rmSync, unlinkSync, writeFileSync } from "node:fs";

import { fromRoot, indexPath } from "./paths.mjs";
import { reconcileRouterQuickRef } from "./routerQuickRef.mjs";
import { reconcilePending } from "./state.mjs";
import { registeredSkills } from "./syncSkills.mjs";

export function cmdGraduate(index, args) {
  if (reconcilePending() && !args.includes("--force")) {
    console.error("graduate: refusing while reconcile_pending is set. Run /321 -Update to distill first, or --force for manual recovery.");
    process.exit(18);
  }
  const setupBody = fromRoot("AIDOCS/SKILL/SKILL_SETUP.md");
  const removedSetup = existsSync(setupBody);
  if (removedSetup) unlinkSync(setupBody);
  const skills = registeredSkills(index);
  if (skills) index.skills = skills;
  else delete index.skills?.dispatch?.setup;
  index.graduated = true;
  writeFileSync(indexPath(), `${JSON.stringify(index, null, 2)}\n`, "utf8");

  // The router would advertise -Setup until the next upgrade's copy, so its line goes now.
  const routerReport = reconcileRouterQuickRef(index);
  const install = fromRoot("INSTALL");
  const removedInstall = existsSync(install);
  if (removedInstall) rmSync(install, { recursive: true, force: true });

  console.log(`graduate: -Setup ${removedSetup ? "deregistered" : "absent"}, INSTALL/ ${removedInstall ? "removed" : "absent"}, marked graduated.`);
  if (routerReport?.dropped.length > 0) {
    console.log(`  router: pruned ${routerReport.dropped.length} stale quick-ref line(s) (${routerReport.dropped.join(", ")})`);
  }
  console.log("  run doctor to confirm the steady surface.");
}
