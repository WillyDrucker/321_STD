// commands.test.mjs - the command surface: what's refused, what help prints, how a flag finds its
// runbook, and that the runbooks name only commands and options the engine has.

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

test("route finds a runbook by its flag, however it's typed, and writes nothing", async () => {
  for (const flag of ["-DevAudit", "-dev-audit", "devaudit", "--Dev-Audit"]) {
    const { code, out } = await p.engine("route", flag);
    assert.equal(code, 0);
    assert.match(out, /^route: -DevAudit -> \.\/AIDOCS\/SKILL\/SKILL_DEV-AUDIT\.md$/m);
    assert.match(out, /updatesession\.session: \.\/AIDOCS\/CommandsProj_SESSION\.md/);
  }
  const unknown = await p.engine("route", "-Nope");
  assert.equal(unknown.code, 2);
  assert.match(unknown.out, /no runbook for "Nope"\. The flags are .*-DevAudit/);
  assert.ok(!existsSync(p.at("AIDOCS/tools/state.json")));
});

test("the runbooks name only commands and options the engine has", () => {
  const dir = join(REAL, "AIDOCS/SKILL");
  const files = [...readdirSync(dir).map((f) => join(dir, f)), join(REAL, ".claude/skills/321/SKILL.md"), join(REAL, "INSTALL/setup.md"), join(REAL, "AIDOCS/PROJECTNAME_DEV-AUDIT.md"), join(REAL, "AIDOCS/PROJECTNAME_AUTO-PUSH.md")];
  const text = files.map((f) => readFileSync(f, "utf8")).join("\n");
  const named = [...text.matchAll(/engine\.mjs ([a-z][a-z-]*)/g)].map((m) => m[1]);
  assert.ok(named.length >= 8, `only ${named.length} commands found`);
  for (const name of named) assert.ok(Object.hasOwn(COMMANDS, name), `a runbook names ${name}`);
  for (const [, code] of text.matchAll(/`(?:node AIDOCS\/tools\/engine\.mjs )?([^`\n]+)`/g)) {
    const [name, ...rest] = code.split(" ");
    if (!Object.hasOwn(COMMANDS, name)) continue;
    for (const [, option] of rest.join(" ").matchAll(/--([a-z-]+)/g)) assert.ok(option === "root" || Object.hasOwn(COMMANDS[name].options ?? {}, option), `a runbook names ${name} --${option}`);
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
