// routerQuickRef.mjs - keeps the router's "How to invoke" block honest: a /321 -Flag line whose
// skill body is gone (a graduated -Setup, a skill_delete) is dropped. The live flags come from
// the bodies on disk, never the registry, which lags the copy step mid-upgrade. New lines arrive
// with upstream's router copy, so this only prunes. upgrade and graduate run it.

import { readFileSync, writeFileSync } from "node:fs";

import { fromRoot, isFile, ROUTER } from "./paths.mjs";
import { registeredSkills } from "./syncSkills.mjs";

const BLOCK_RE = /(## How to invoke\s*\n+\s*```\n)([\s\S]*?)(\n?```\n)/;

// The router text with every quick-ref line for a flag outside `live` dropped, and the flags
// dropped. Pure, so the copy step can ask what a router will read once pruned.
export function pruneQuickRef(content, live) {
  const m = content.match(BLOCK_RE);
  if (!m) return { text: content, dropped: [] };
  const dropped = [];
  const kept = [];
  for (const line of m[2].split("\n")) {
    const flag = line.match(/^\/321\s+(-\S+)/)?.[1];
    if (flag && !live.has(flag)) dropped.push(flag);
    else kept.push(line);
  }
  return { text: content.slice(0, m.index) + m[1] + kept.join("\n") + m[3] + content.slice(m.index + m[0].length), dropped };
}

export function reconcileRouterQuickRef(index, dryRun = false) {
  const routerPath = fromRoot(ROUTER);
  const skills = registeredSkills(index);
  if (!skills || !isFile(routerPath)) return null;
  const { text, dropped } = pruneQuickRef(readFileSync(routerPath, "utf8"), new Set(Object.values(skills.dispatch).map((d) => d.flag)));
  if (dropped.length > 0 && !dryRun) writeFileSync(routerPath, text, "utf8");
  return { dropped };
}
