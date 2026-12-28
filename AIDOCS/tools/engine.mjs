#!/usr/bin/env node
// engine.mjs - the way into the scripts. It finds the command in lib/commands.mjs and runs it on this
// project. A command takes nothing, one of its own words or a name, so anything more on the line stops it, and
// nothing runs by accident.

import { COMMANDS, printHelp } from "./lib/commands.mjs";
import { loadIndex } from "./lib/paths.mjs";

const refuse = (message) => { console.error(message); process.exit(2); };

async function main([name, ...args]) {
  if (!name || ["help", "--help", "-h"].includes(name)) {
    printHelp();
    process.exit(name ? 0 : 1);
  }
  if (!Object.hasOwn(COMMANDS, name)) refuse(`Unknown command: ${name}. Commands: ${Object.keys(COMMANDS).sort().join(" ")}`);
  const { run, words = [], named = false } = COMMANDS[name];
  const takes = named ? `a name without spaces or signs, or ${words.join(", ")}` : words.length > 0 ? `one of ${words.join(", ")}` : "no options";
  if (args.length > 1 || !args.every((word) => words.includes(word) || (named && /^\w[\w-]*$/.test(word)))) refuse(`${name} takes ${takes}, so nothing ran: ${args.join(" ")}`);
  await run(loadIndex(), ...args);
}

try { await main(process.argv.slice(2)); } catch (e) { console.error(`fatal: ${e.message}`); process.exit(99); }
