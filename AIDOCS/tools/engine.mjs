#!/usr/bin/env node
// engine.mjs - the 321 engine's entry point. It finds the command in lib/commands.mjs, reads its
// options with Node's own parser, and runs it on this project or on the one --root names. A
// mistyped option stops here, so `upgrade --dryrun` never runs a real upgrade.

import { parseArgs } from "node:util";

import { COMMANDS, printHelp, usage } from "./lib/commands.mjs";
import { loadIndex, setRoot } from "./lib/paths.mjs";

const refuse = (message) => { console.error(message); process.exit(2); };

function read(name, { options, takes, takesFlag }, args) {
  // route's argument is a /321 flag, which opens with a hyphen of its own.
  const given = takesFlag ? args.map((a) => (a.startsWith("--root") ? a : a.replace(/^-+/, ""))) : args;
  try { return parseArgs({ args: given, options: { root: { type: "string" }, ...options }, allowPositionals: Boolean(takes) }); }
  catch (e) { return refuse(`${name}: ${e.message}\nUsage: ${usage(name)}`); }
}

function main([name, ...args]) {
  if (!name || ["help", "--help", "-h"].includes(name)) {
    printHelp();
    process.exit(name ? 0 : 1);
  }
  if (!Object.hasOwn(COMMANDS, name)) refuse(`Unknown command: ${name}. Commands: ${Object.keys(COMMANDS).sort().join(" ")}`);
  const command = COMMANDS[name];
  const { values: { root, ...options }, positionals } = read(name, command, args);
  if (root !== undefined) setRoot(root);
  command.run(command.standalone ? null : loadIndex(), options, positionals);
}

try { main(process.argv.slice(2)); } catch (e) { console.error(`fatal: ${e.message}`); process.exit(99); }
