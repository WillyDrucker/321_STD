// commands.test.mjs - the engine's command line, the index of the skills, and the shared skills: their
// shape, and that they name only what's there.

import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { COMMANDS } from "../AIDOCS/tools/lib/commands.mjs";
import { project, REAL, SKILLS } from "./lib/project.mjs";

const p = await project("CommandsProj");
const done = async (running) => { const { code, out } = await running; assert.equal(code, 0, out); return out; };
const real = (rel) => readFileSync(join(REAL, rel), "utf8");
const NAMES = ["321", "321-AutoPush", "321-DevAudit", "321-StartWatcher", "321-StopWatcher", "321-Update", "321-UpdateSync"];
const shared = NAMES.map((name) => ({ name, text: real(`${SKILLS}/${name}/SKILL.md`) }));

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

test("anything more behind a command stops it", async () => {
  for (const args of [["mark", "now"], ["doctor", "--root", "."], ["context", "--help"]]) {
    const { code, out } = await p.engine(...args);
    assert.deepEqual([code, out], [2, `${args[0]} takes no options, so nothing ran: ${args.slice(1).join(" ")}\n`]);
  }
  assert.ok(!p.has("AIDOCS/tools/state.json"), "nothing ran");
});

test("the index lists the shared skills, then the project's own, as soon as their folders are there", async () => {
  const list = async () => (await p.engine("skills")).out;
  const before = await list();
  assert.deepEqual([...before.matchAll(/^- `\/([\w-]+)`/gm)].map((m) => m[1]), [...NAMES.slice(1), "321-Compact"], "all but itself");
  for (const { name, text } of shared.slice(1)) assert.ok(before.includes(`: ${text.match(/^description: (.*)$/m)[1]}\n`), `${name}: its line is whole`);
  assert.match(before, /\n\*\*This project's own\*\*\n\nNone yet\. One is a folder in/);
  p.write(`${SKILLS}/known/SKILL.md`, "---\nuser-invocable: false\ndescription: What Claude should know.\n---\n");
  assert.match(await list(), /own\*\*\n\nNone yet\./, "one that nobody types isn't listed");
  const long = `Scrapes one provider. ${"Use it when the user asks for it. ".repeat(9)}`.trim();
  p.write(`${SKILLS}/321-Scrape/SKILL.md`, `---\r\ndescription: >-\r\n  ${long.replace(". ", ".\r\n  ")}\r\nargument-hint: "<provider>"\r\n---\r\n\r\n# Ours\r\n`);
  p.write(`${SKILLS}/backup/SKILL.md`, "Copy the data folder.\n");
  p.write(`${SKILLS}/unfinished/NOTES.md`, "no skill yet\n");
  const own = (await list()).split("**This project's own**\n\n")[1];
  assert.match(own, /^- `\/321-Scrape` `<provider>`: Scrapes one provider\. (?:Use it when the user asks for it\. ?)+\n- `\/backup`\n$/);
  assert.ok(own.split("\n")[0].length < 240, "a long one is cut after a sentence");
  p.registry((index) => { delete index.engine; });
  assert.match(await list(), /own\*\*[\s\S]*`\/321-Update`/, "a registry that doesn't say so makes none of them shared");
});

test("/321 finds the index wherever the session's shell stands", () => {
  const [{ text }] = shared;
  const command = text.match(/^!`(.*)`$/m)[1];
  assert.equal(text.match(/^allowed-tools: Bash\((.*)\)$/m)[1], command, "or Claude Code would ask first");
  const path = command.match(/^node "\$\{CLAUDE_SKILL_DIR\}\/(.*)" skills$/)[1];
  assert.equal(join(p.at(`${SKILLS}/321`), path), p.at("AIDOCS/tools/engine.mjs"));
});

test("every shared skill arrives, and nothing else is in the folder", () => {
  assert.deepEqual(readdirSync(join(REAL, SKILLS)).sort(), NAMES);
});

test("a shared skill has its folder's name, says what it's for, and takes no switch but -AUTO and -FULL", () => {
  for (const { name, text } of shared) {
    const front = text.match(/^---\n([\s\S]*?)\n---\n/)[1];
    assert.doesNotMatch(front, /^name:/m, name);
    assert.match(front, /^description: \S/m, name);
    assert.ok(text.includes(`\n# /${name}\n\n**Purpose:** `), `${name}: the heading`);
    const hint = front.match(/^argument-hint:(.*)$/m)?.[1];
    assert.ok([undefined, ' "[-FULL]"', ' "[-AUTO | -FULL]"'].includes(hint), `${name}: ${hint}`);
    for (const [, other] of text.matchAll(/\/(321-[A-Za-z]+)/g)) assert.ok(other === "321-Compact" || NAMES.includes(other), `${name} names /${other}`);
  }
});

test("no skill sets an effort or a model", () => {
  // Either one beats what the user picked, for the rest of the turn and for every skill it starts.
  const install = { name: "321-Install", text: real("plugin/skills/321-Install/SKILL.md") };
  const set = [...shared, install].filter(({ text }) => /^(effort|model):/m.test(text.match(/^---\n([\s\S]*?)\n---\n/)[1]));
  assert.deepEqual(set.map(({ name }) => name), []);
});

test("the plugin's install skill answers to its plain name", () => {
  // Without the field, Claude Code only knows it as /321_STD:321-Install.
  assert.match(real("plugin/skills/321-Install/SKILL.md"), /^---\nname: 321-Install\n[\s\S]*\n# \/321-Install\n\n\*\*Purpose:\*\* /);
});

test("the shared texts name only commands and files that are there", () => {
  const texts = [...shared, ...["AGENTS.md", "README.md", "AIDOCS/PROJECTNAME_SETUP.md", "AIDOCS/PROJECTNAME_DEV-AUDIT.md", "AIDOCS/PROJECTNAME_AUTO-PUSH.md", `${SKILLS}/321-StartWatcher/ADD-PROJECT.md`].map((name) => ({ name, text: real(name) }))];
  let named = 0;
  for (const { name, text } of texts) {
    for (const [, command, rest] of text.matchAll(/engine\.mjs ([a-z][a-z-]*)([^`\n]*)/g)) {
      named++;
      assert.ok(command === "help" || Object.hasOwn(COMMANDS, command), `${name} names ${command}`);
      assert.doesNotMatch(rest, /--/, `${name}: ${command} takes no options`);
    }
    for (const [, note] of text.matchAll(/AIDOCS\/(?:<PROJECT>|MY_PROJECT|PROJECTNAME)_([A-Z-]+)\.md/g)) assert.ok(p.has(`AIDOCS/CommandsProj_${note}.md`) || note === "SETUP", `${name} names ${note}`);
  }
  assert.ok(named >= 8, `only ${named} commands found`);
});

test("the line that installs and updates is the same everywhere, with options it has", async () => {
  const line = "npx --yes --allow-git=root github:WillyDrucker/321_STD";
  const help = await done(p.setup("--help"));
  for (const rel of ["README.md", "setup.mjs", "plugin/skills/321-Install/SKILL.md", "AIDOCS/tools/lib/doctorIntegrity.mjs", `${SKILLS}/321-UpdateSync/SKILL.md`]) {
    const found = [...real(rel).matchAll(/(npx [^\n`"]*321_STD)([^\n`"]*)/g)];
    assert.ok(found.length > 0 && found.every(([, one]) => one === line), rel);
    for (const [option] of found.flatMap(([, , rest]) => rest.match(/--[a-z-]+/g) ?? [])) assert.match(help, new RegExp(`^  ${option}`, "m"), rel);
  }
});
