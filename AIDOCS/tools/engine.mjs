#!/usr/bin/env node
// engine.mjs - the way into the scripts. It finds the command in lib/commands.mjs, reads its options with
// Node's own parser and runs it on this project. A mistyped option stops here, so nothing runs by accident.

import { parseArgs } from "node:util";

import { COMMANDS, printHelp, usage } from "./lib/commands.mjs";
import { loadIndex } from "./lib/paths.mjs";

const refuse = (message) => { console.error(message); process.exit(2); };

function read(name, args) {
  try { return parseArgs({ args, options: COMMANDS[name].options ?? {} }).values; }
  catch (e) { return refuse(`${name}: ${e.message}\nUsage: ${usage(name)}`); }
}

function main([name, ...args]) {
  if (!name || ["help", "--help", "-h"].includes(name)) {
    printHelp();
    process.exit(name ? 0 : 1);
  }
  if (!Object.hasOwn(COMMANDS, name)) refuse(`Unknown command: ${name}. Commands: ${Object.keys(COMMANDS).sort().join(" ")}`);
  const options = read(name, args);
  COMMANDS[name].run(loadIndex(), options);
}

try { main(process.argv.slice(2)); } catch (e) { console.error(`fatal: ${e.message}`); process.exit(99); }
