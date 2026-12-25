// commands.mjs - every command the engine has, in one table: what runs it, the options it takes and
// what `help` says about it. An option that isn't listed here is refused.

import { cmdContext } from "./context.mjs";
import { cmdDoctor } from "./doctor.mjs";
import { cmdMark } from "./mark.mjs";
import { cmdPrivacy } from "./privacy.mjs";
import { cmdScan } from "./scan.mjs";
import { cmdSkills } from "./skills.mjs";

// `run` gets the project's registry and the options.
export const COMMANDS = {
  context: {
    run: cmdContext,
    about: "Where an update starts: when the notes were last updated, what was said since then that this session no longer has in front of it, which dependencies came or went, the branch and the last commits.",
  },
  mark: {
    run: cmdMark,
    about: "Where an update ends: check the notes and their limits, move the oldest entries of a long log into the archive, delete archives after 30 days and record the update. Exit 13 names what to fix, with nothing recorded.",
  },
  doctor: {
    run: cmdDoctor,
    about: "Check the project: its files are in their places, the notes have their shape, the shared files are as they came, and git would publish no secret and nothing the privacy setting keeps local. Exit 20 on an error. exposure.skip_secret_scan in the registry lists path globs the secret check leaves out.",
  },
  scan: {
    run: cmdScan,
    about: "Measure what a script can for an audit: long files, long comments, doc links that lead nowhere, damaged text and identical files. It never judges, so it always exits 0.",
  },
  skills: {
    run: cmdSkills,
    about: "List the project's skills with a line on each, the shared ones and its own. /321 shows it.",
  },
  privacy: {
    run: cmdPrivacy,
    options: { set: { type: "string", hint: "<public | private>" } },
    about: "Show whether git tracks the project's notes and rules, or change it. public keeps them on this PC.",
  },
};

export function usage(name) {
  const options = Object.entries(COMMANDS[name].options ?? {});
  return [name, ...options.map(([key, { hint }]) => `[--${key} ${hint}]`)].join(" ");
}

export function printHelp() {
  console.log("node AIDOCS/tools/engine.mjs <command>\n");
  for (const [name, { about }] of Object.entries(COMMANDS)) console.log(`  ${usage(name)}\n      ${about}`);
}
