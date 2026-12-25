// commands.mjs - every command the engine has, in one table: what runs it, the options it takes and
// what `help` says about it. An option that isn't listed here is refused.

import { cmdCompare } from "./compareEngine.mjs";
import { cmdContext } from "./context.mjs";
import { cmdDoctor } from "./doctor.mjs";
import { cmdFetchEngine } from "./fetchEngine.mjs";
import { cmdGraduate } from "./graduate.mjs";
import { cmdInit } from "./init.mjs";
import { cmdMark } from "./mark.mjs";
import { cmdMergeStatus } from "./mergeStatus.mjs";
import { cmdPrivacy } from "./privacy.mjs";
import { cmdReview } from "./review.mjs";
import { cmdRoute } from "./route.mjs";
import { cmdScan } from "./scan.mjs";
import { cmdSyncBacklog } from "./syncBacklogIssue.mjs";
import { cmdSyncSkills } from "./syncSkills.mjs";
import { cmdUpgrade } from "./upgrade.mjs";

const on = { type: "boolean" };
const value = (hint) => ({ type: "string", hint });

// `run` gets the project's registry, the options and the other arguments. `takes` names those other
// arguments, and `takesFlag` marks one that opens with a hyphen itself.
export const COMMANDS = {
  route: {
    heading: "Every day",
    run: cmdRoute,
    takes: "<flag>",
    takesFlag: true,
    about: "Find the runbook for a /321 flag, and the project's files. Capitals and hyphens don't matter.",
  },
  context: {
    run: cmdContext,
    about: "Where an update starts: when the notes were last updated, what was said since then that this session no longer has in front of it, which dependencies came or went, the branch and the last commits.",
  },
  mark: {
    run: cmdMark,
    about: "Where an update ends: check the notes, move the oldest entries past the caps into the archive, delete archives after 30 days and record the update. Exit 13 names what to fix, with nothing recorded.",
  },
  "sync-backlog": {
    run: cmdSyncBacklog,
    about: "Copy BACKLOG into the tracker issue that integrations.backlog_issue names. mark runs it too.",
  },
  doctor: {
    run: cmdDoctor,
    about: "Check the project: its files are where the registry says, the notes and runbooks have their shape, and git would publish no secret and nothing the privacy setting keeps local. Exit 20 on an error. exposure.skip_secret_scan in the registry lists path globs the secret check leaves out.",
  },
  scan: {
    run: cmdScan,
    about: "Measure what a script can for an audit: long files, long comments, doc links that lead nowhere, damaged text and identical files. It never judges, so it always exits 0.",
  },

  review: {
    heading: "Syncing with 321_STD",
    run: cmdReview,
    options: { note: value("<text>"), send: on, skip: value("<name>,..."), to: value("<dir>"), all: on, done: value("<file>") },
    about: "List what this project changed in the shared files since the last sync or send. --note keeps the reason, --send files a report in the 321_STD checkout's REVIEW folder. In 321_STD it lists that folder, and --done files a report as read.",
  },
  "fetch-engine": {
    run: cmdFetchEngine,
    options: { from: value("<dir>"), repo: value("<url>"), ref: value("<branch>") },
    standalone: true,
    about: "Put a copy of 321_STD in INSTALL/engine, from a folder or a repository. The default is engine.upstream in the registry.",
  },
  compare: {
    run: cmdCompare,
    about: "Say whether there's anything to sync: both versions, and the changes not applied yet.",
  },
  "merge-status": {
    run: cmdMergeStatus,
    options: { "auto-drop-clean": on },
    about: "Compare each file under customizations with 321_STD's. --auto-drop-clean takes the ones off the list that match again or no longer exist.",
  },
  upgrade: {
    run: cmdUpgrade,
    options: { "dry-run": on },
    about: "Bring the project up to the fetched version: the scripts, the shared runbooks, the shared rules and the router. Files under customizations stay. Every change is rehearsed first, so a failure stops it before anything is written.",
  },
  "sync-skills": {
    run: cmdSyncSkills,
    options: { "dry-run": on },
    about: "Register the runbooks in AIDOCS/SKILL, after one is added, renamed or removed.",
  },

  init: {
    heading: "The project",
    run: cmdInit,
    takes: "<folder>",
    options: { name: value("<PROJECT>"), privacy: value("<public | private>"), upstream: value("<url>"), "no-rules": on, force: on },
    standalone: true,
    about: "Lay the project's files into a folder. What's already there stays, unless --force. --no-rules leaves the shared rules out, and no sync adds them later. It's refused where 321 is set up already, since upgrade is the way to a newer version.",
  },
  privacy: {
    run: cmdPrivacy,
    options: { set: value("<public | private>") },
    about: "Show whether git tracks the project's notes and rules, or change it. public keeps them on this PC.",
  },
  graduate: {
    run: cmdGraduate,
    about: "End the setup: remove INSTALL and mark the project as set up.",
  },
};

export function usage(name) {
  const { takes, options = {} } = COMMANDS[name];
  return [name, takes, ...Object.entries(options).map(([key, o]) => `[--${key}${o.hint ? ` ${o.hint}` : ""}]`)].filter(Boolean).join(" ");
}

export function printHelp() {
  console.log("node AIDOCS/tools/engine.mjs <command> [--root <project folder>]");
  for (const [name, { heading, about }] of Object.entries(COMMANDS)) {
    if (heading) console.log(`\n${heading}`);
    console.log(`  ${usage(name)}\n      ${about}`);
  }
}
