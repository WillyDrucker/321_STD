#!/usr/bin/env node
// engine.mjs - the way into the scripts. It finds the command in lib/commands.mjs and runs it on this
// project. No command takes options, so anything more on the line stops it, and nothing runs by accident.

import { COMMANDS, printHelp } from "./lib/commands.mjs";
import { loadIndex } from "./lib/paths.mjs";

const refuse = (message) => { console.error(message); process.exit(2); };

function main([name, ...args]) {
  if (!name || ["help", "--help", "-h"].includes(name)) {
    printHelp();
    process.exit(name ? 0 : 1);
  }
  if (!Object.hasOwn(COMMANDS, name)) refuse(`Unknown command: ${name}. Commands: ${Object.keys(COMMANDS).sort().join(" ")}`);
  if (args.length > 0) refuse(`${name} takes no options, so nothing ran: ${args.join(" ")}`);
  COMMANDS[name].run(loadIndex());
}

try { main(process.argv.slice(2)); } catch (e) { console.error(`fatal: ${e.message}`); process.exit(99); }
