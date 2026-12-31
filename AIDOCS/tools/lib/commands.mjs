// commands.mjs - every command the engine has, in one table: what runs it and what `help` says about it.

import { cmdContext } from "./context.mjs";
import { cmdDoctor } from "./doctor.mjs";
import { cmdHold } from "./hold.mjs";
import { cmdMark } from "./mark.mjs";
import { cmdScan } from "./scan.mjs";
import { cmdServer, ORDERS } from "./server.mjs";
import { cmdSkills } from "./skills.mjs";

// `run` gets the project's registry, and one of `words` if the command has any, or a name where it's `named`.
export const COMMANDS = {
  context: {
    run: cmdContext,
    about: "Where an update starts: when the notes were last updated, which dependencies came or went, the branch and the last commits. What was said since then that this session no longer has in front of it goes in TEMP/SAID-SINCE.md. `mark` then counts all of it as read, so a subagent never runs this.",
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
    about: "List what a script can find for an audit: long files and comments, doc links that lead nowhere, damaged text, identical files and names that say nothing, then what's only worth a look. What the audit file has settled stays off. It never judges, so nothing it finds fails it.",
  },
  hold: {
    run: cmdHold,
    named: true,
    words: ["end"],
    about: "Keep the project as it is now under a name, such as a section of an audit, with nothing staged or committed. What changed since the last one goes in a patch in TEMP/DEV-AUDIT. Without a name it lists them, and `end` takes them away, once a commit has all that was there at the start.",
  },
  server: {
    run: cmdServer,
    words: ORDERS,
    about: "The project's dev server, as the registry's `server` names it. In a terminal, `start` keeps it for as long as the server is up. Anywhere else it comes back once the server answers, and `stop`, `restart`, `status` and `log` work from everywhere. `ports` lists every project on this PC with its port and what runs there.",
  },
  skills: {
    run: cmdSkills,
    about: "List the project's skills with a line on each, the shared ones and its own. /321 shows it.",
  },
};

export function printHelp() {
  console.log("node AIDOCS/tools/engine.mjs <command>\n");
  for (const [name, { words = [], named, about }] of Object.entries(COMMANDS)) console.log(`  ${[name, [...(named ? ["<name>"] : []), ...words].join("|")].join(" ").trim()}\n      ${about}`);
}
