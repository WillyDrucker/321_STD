// commands.test.mjs - the engine's command line: what's refused and what help prints. And the shared
// commands a person types: their shape, and that they name only what the engine has.

import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { COMMANDS } from "../AIDOCS/tools/lib/commands.mjs";
import { project, REAL } from "./lib/project.mjs";

const p = await project("CommandsProj");

test("an unknown command exits 2 and lists the commands, and help names every one", async () => {
  const unknown = await p.engine("no-such-command");
  assert.equal(unknown.code, 2);
  const help = await p.engine("help");
  assert.equal(help.code, 0);
  for (const name of Object.keys(COMMANDS)) {
    assert.match(unknown.out, new RegExp(` ${name}( |$)`, "m"));
    assert.match(help.out, new RegExp(`^  ${name}( |$)`, "m"));
  }
  assert.equal((await p.engine()).code, 1);
});

test("a mistyped option, a missing value or a stray argument stops the command and shows how it's used", async () => {
  for (const [args, says] of [
    [["upgrade", "--dryrun"], /Unknown option '--dryrun'[\s\S]*Usage: upgrade \[--dry-run\]/],
    [["privacy", "--set"], /Usage: privacy \[--set <public \| private>\]/],
    [["mark", "now"], /Unexpected argument 'now'/],
    [["doctor", "--root"], /--root/],
  ]) {
    const { code, out } = await p.engine(...args);
    assert.equal(code, 2, args.join(" "));
    assert.match(out, says);
  }
  assert.ok(!existsSync(p.at("AIDOCS/tools/state.json")), "nothing ran");
});

const FOLDERS = join(REAL, ".claude/skills");
const NAMES = ["321", "321-AutoPush", "321-DevAudit", "321-StartWatcher", "321-StopWatcher", "321-Update", "321-UpdateSync"];
const shared = NAMES.map((name) => ({ name, text: readFileSync(join(FOLDERS, name, "SKILL.md"), "utf8") }));

test("every shared command arrives, and nothing else does", () => {
  assert.deepEqual(readdirSync(FOLDERS).sort(), NAMES);
  assert.deepEqual(readdirSync(p.at(".claude/skills")).sort(), NAMES);
});

test("the shared commands name only what the engine has", () => {
  const others = ["INSTALL/setup.md", "AGENTS.md", "AIDOCS/PROJECTNAME_DEV-AUDIT.md", "AIDOCS/PROJECTNAME_AUTO-PUSH.md"].map((f) => readFileSync(join(REAL, f), "utf8"));
  const text = [...shared.map((c) => c.text), ...others].join("\n");
  const named = [...text.matchAll(/engine\.mjs ([a-z][a-z-]*)/g)].map((m) => m[1]);
  assert.ok(named.length >= 8, `only ${named.length} commands found`);
  for (const name of named) assert.ok(Object.hasOwn(COMMANDS, name), `one names ${name}`);
  // /321-UpdateSync gives its steps without the path to the engine.
  for (const [, name] of shared.find((c) => c.name === "321-UpdateSync").text.matchAll(/`([a-z][a-z-]*)(?: --[^`]*)?`/g)) assert.ok(["help", "customizations"].includes(name) || Object.hasOwn(COMMANDS, name), `/321-UpdateSync names ${name}`);
  for (const [, code] of text.matchAll(/`(?:node AIDOCS\/tools\/engine\.mjs )?([^`\n]+)`/g)) {
    const [name, ...rest] = code.split(" ");
    if (!Object.hasOwn(COMMANDS, name)) continue;
    for (const [, option] of rest.join(" ").matchAll(/--([a-z-]+)/g)) assert.ok(option === "root" || Object.hasOwn(COMMANDS[name].options ?? {}, option), `one names ${name} --${option}`);
  }
});

test("a shared command has its folder's name, says what it's for, and takes no switch but -AUTO and -FULL", () => {
  for (const { name, text } of shared) {
    const front = text.match(/^---\n([\s\S]*?)\n---\n/)[1];
    assert.doesNotMatch(front, /^name:/m, name);
    assert.match(front, /^description: \S/m, name);
    assert.ok(text.includes(`\n# /${name}\n`), `${name}: the heading`);
    const hint = front.match(/^argument-hint:(.*)$/m)?.[1];
    assert.ok([undefined, ' "[-FULL]"', ' "[-AUTO | -FULL]"'].includes(hint), `${name}: ${hint}`);
    for (const [, other] of text.matchAll(/\/(321-[A-Za-z]+)/g)) assert.ok(other === "321-Compact" || shared.some((c) => c.name === other), `${name} names /${other}`);
  }
});

test("sync-backlog does nothing until a tracker issue is named, and refuses a bad one", async () => {
  assert.match((await p.engine("sync-backlog")).out, /mirror is off/);
  for (const bad of ["5", true, -3, [5], 0, { number: 5, repo: "no-slash" }]) {
    p.registry((index) => { index.integrations = { backlog_issue: bad }; });
    const { code, out } = await p.engine("sync-backlog");
    assert.equal(code, 0);
    assert.match(out, /must be|mirror is off/, JSON.stringify(bad));
  }
});
