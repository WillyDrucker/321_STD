// installLog.mjs - onboarding's audit trail: the mechanical onboarding commands append what they
// did to INSTALL/INSTALL.log, so the -Setup pass reads that history before it judges content. It
// writes only while INSTALL/ exists, so it falls silent once graduate removes the folder, and
// append order is the clock, so the lines carry no dates.

import { appendFileSync, existsSync } from "node:fs";
import { join } from "node:path";

export function installLog(root, line) {
  const dir = join(root, "INSTALL");
  if (!existsSync(dir)) return;
  appendFileSync(join(dir, "INSTALL.log"), line.endsWith("\n") ? line : `${line}\n`, "utf8");
}
