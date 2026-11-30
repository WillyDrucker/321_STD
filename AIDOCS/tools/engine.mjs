#!/usr/bin/env node
// engine.mjs - the 321 engine's entry point. It resolves the command, applies the global
// --root, and hands off to the handler in lib/. The two tables below are the whole command
// surface, and `help` prints what each command does.

import { cmdBigsix } from "./lib/bigsix.mjs";
import { cmdCommit } from "./lib/commit.mjs";
import { cmdCompare } from "./lib/compareEngine.mjs";
import { cmdContext } from "./lib/context.mjs";
import { cmdDoctor } from "./lib/doctor.mjs";
import { cmdFetchEngine } from "./lib/fetchEngine.mjs";
import { cmdGraduate } from "./lib/graduate.mjs";
import { printHelp } from "./lib/help.mjs";
import { cmdInit } from "./lib/init.mjs";
import { cmdMergeStatus } from "./lib/mergeStatus.mjs";
import { cmdMigrateArchive } from "./lib/migrateArchive.mjs";
import { cmdMigrateImport } from "./lib/migrateImport.mjs";
import { cmdMigrateRestore } from "./lib/migrateRestore.mjs";
import { cmdMigrateVerdict } from "./lib/migrateVerdict.mjs";
import { cmdOrphans } from "./lib/orphans.mjs";
import { loadIndex, setRoot } from "./lib/paths.mjs";
import { cmdPrivacy } from "./lib/privacy.mjs";
import { cmdReview } from "./lib/review.mjs";
import { cmdRoute } from "./lib/route.mjs";
import { cmdScan } from "./lib/scan.mjs";
import { cmdScrub } from "./lib/scrub.mjs";
import { cmdState } from "./lib/state.mjs";
import { cmdSyncAutoMemory } from "./lib/syncAutoMemory.mjs";
import { cmdSyncBacklog } from "./lib/syncBacklogIssue.mjs";
import { cmdSyncSkills } from "./lib/syncSkills.mjs";
import { cmdUpgrade } from "./lib/upgrade.mjs";
import { cmdValidate } from "./lib/validate.mjs";
import { cmdWatermark } from "./lib/watermark.mjs";

// Commands that run without the registry, each handler taking its args: init lays one,
// migrate-archive moves it aside, and the rest read only their own inputs.
const STANDALONE = {
  init: cmdInit,
  "fetch-engine": cmdFetchEngine,
  "migrate-archive": cmdMigrateArchive,
  "migrate-restore": cmdMigrateRestore,
  "migrate-verdict": cmdMigrateVerdict,
  bigsix: cmdBigsix,
  state: cmdState,
  context: cmdContext,
  watermark: cmdWatermark,
};

// Commands that act on the project through its registry, each handler taking (index, args).
const ON_REGISTRY = {
  doctor: cmdDoctor,
  scrub: cmdScrub,
  scan: cmdScan,
  route: cmdRoute,
  validate: cmdValidate,
  commit: cmdCommit,
  "sync-backlog": cmdSyncBacklog,
  compare: cmdCompare,
  "merge-status": cmdMergeStatus,
  orphans: cmdOrphans,
  upgrade: cmdUpgrade,
  "sync-skills": cmdSyncSkills,
  "sync-automemory": cmdSyncAutoMemory,
  review: cmdReview,
  privacy: cmdPrivacy,
  "migrate-import": cmdMigrateImport,
  graduate: cmdGraduate,
};

function main() {
  const [, , cmd, ...rawArgs] = process.argv;
  if (!cmd || ["help", "--help", "-h"].includes(cmd)) {
    printHelp();
    process.exit(cmd ? 0 : 1);
  }
  const standalone = Object.hasOwn(STANDALONE, cmd);
  if (!standalone && !Object.hasOwn(ON_REGISTRY, cmd)) {
    console.error(`Unknown command: ${cmd}. Commands: ${[...Object.keys(STANDALONE), ...Object.keys(ON_REGISTRY)].sort().join(" ")}`);
    process.exit(2);
  }
  const at = rawArgs.indexOf("--root");
  if (at >= 0) setRoot(rawArgs[at + 1]);
  const args = at >= 0 ? rawArgs.filter((_, i) => i !== at && i !== at + 1) : rawArgs;
  if (standalone) STANDALONE[cmd](args);
  else ON_REGISTRY[cmd](loadIndex(), args);
}

try { main(); } catch (e) { console.error(`fatal: ${e.message}`); process.exit(99); }
