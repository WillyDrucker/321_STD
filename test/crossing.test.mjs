// crossing.test.mjs - a project from before 0.2 moves to the shared rules: the old ones leave the
// project and Claude's memory with a copy of each kept, and every note of its own stays.

import assert from "node:assert/strict";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { test } from "node:test";

import { claudeProjectDir } from "../AIDOCS/tools/lib/paths.mjs";
import { project, REAL } from "./lib/project.mjs";
import { inOrder, RULES, rules, run, SHARED, sync } from "./lib/shared-rules.mjs";

const OLD = JSON.parse(readFileSync(join(REAL, "AIDOCS/MANIFEST.json"), "utf8")).operations.find((op) => op.type === "automemory_retire").files;

// A project as 0.1 left it: the old rules and notes of its own in both places, each with an index.
async function from01(name, options) {
  const p = await project(name, options);
  rmSync(p.at(".claude/rules"), { recursive: true });
  const claude = join(p.home, ".claude/projects", basename(claudeProjectDir(p.root)), "memory");
  const inClaude = (file, text) => { mkdirSync(claude, { recursive: true }); writeFileSync(join(claude, file), text, "utf8"); };
  const line = (file) => `- [${file}](${file}) - what it says\n`;
  for (const file of OLD) {
    const text = file === "user_name.md" ? "(Rename this file to `user_<your-name>.md`.)\n" : `the old ${file}\n`;
    p.write(`AIDOCS/automemory/${file}`, text);
    inClaude(file, text);
  }
  p.write("AIDOCS/automemory/project_ours.md", "a decision of ours\n");
  p.write("AIDOCS/automemory/MEMORY.md", [...OLD, "project_ours.md"].map(line).join(""));
  inClaude("project_ours.md", "a decision of ours\n");
  inClaude("reference_only_here.md", "only Claude has this one\n");
  inClaude("MEMORY.md", `# Our notes\n\n${[...OLD, "project_ours.md", "reference_only_here.md"].map(line).join("")}`);
  p.write("AGENTS.md", "# Old\n\n## Permissions\n\nFull access.\n\n## Hard rules\n\n- [Code comments](feedback_code_comments.md) - four lines.\n");
  p.registry((index) => {
    index.auto_memory = { seed: "./AIDOCS/automemory", path: claude.replace(p.home, "~").replace(/\\/g, "/"), agents_mirror: false };
    index.engine.version = "0.1.30";
    index.engine.operations_applied = index.engine.operations_applied.filter((op) => !/shared_rules|automemory_rules/.test(op));
  });
  return { ...p, claude };
}

test("a project from before 0.2 gets the new rules and loses the old ones, and keeps every note of its own", async () => {
  const p = await from01("Crossing");
  assert.match(await run(p, "doctor"), /only half done, with the old rules or runbooks still in place\. Run `node AIDOCS\/tools\/engine\.mjs fetch-engine`/);
  const before = [p.read("AIDOCS/_index.json"), readdirSync(p.claude).length];
  const dry = await sync(p, undefined, "--dry-run");
  assert.match(dry, new RegExp(`took the old rules out of AIDOCS/automemory \\(${OLD.length}\\) and Claude's memory \\(${OLD.length}\\)`));
  assert.deepEqual([p.read("AIDOCS/_index.json"), readdirSync(p.claude).length], before, "a dry run changes nothing");
  assert.ok(!existsSync(p.at("TEMP/old-rules")) && !existsSync(p.at(RULES)));

  const out = await run(p, "upgrade");
  assert.match(out, /The project's own notes stay, 1 there and 2 in Claude's memory/);
  assert.deepEqual(rules(p), SHARED);
  assert.deepEqual(readdirSync(p.at("AIDOCS/automemory")).sort(), ["MEMORY.md", "project_ours.md"]);
  assert.equal(p.read("AIDOCS/automemory/MEMORY.md"), "- [project_ours.md](project_ours.md) - what it says\n");
  assert.deepEqual(readdirSync(p.claude).sort(), ["MEMORY.md", "project_ours.md", "reference_only_here.md"]);
  assert.equal(readFileSync(join(p.claude, "MEMORY.md"), "utf8"), "# Our notes\n\n- [project_ours.md](project_ours.md) - what it says\n- [reference_only_here.md](reference_only_here.md) - what it says\n");
  assert.equal(p.read("TEMP/old-rules/claude/feedback_naming.md"), "the old feedback_naming.md\n");
  assert.equal(readdirSync(p.at("TEMP/old-rules/project")).length, OLD.length + 1);
  assert.equal(JSON.parse(p.read("AIDOCS/_index.json")).auto_memory, undefined);

  // What only the project's own session can settle is named until it's done.
  const doctor = await run(p, "doctor");
  assert.match(doctor, /AGENTS\.md doesn't say that the shared rules are in/);
  assert.match(doctor, /AGENTS\.md still points at the rules from before 0\.2/);
  assert.match(doctor, /1 note of the project's own sits in AIDOCS\/automemory, where nothing reads it any more/);
  p.write("AGENTS.md", readFileSync(join(REAL, "AGENTS.md"), "utf8"));
  rmSync(p.at("AIDOCS/automemory"), { recursive: true });
  await inOrder(p);
  rmSync(p.at(RULES), { recursive: true });
  await sync(p);
  assert.ok(!existsSync(p.at(RULES)), "it's laid once, so a project that deletes it has decided");
});

test("what a project made its own is no old rule: a customized one, a filled-in profile", async () => {
  const p = await from01("OwnOnes");
  p.registry((index) => { index.customizations = ["./AIDOCS/automemory/feedback_naming.md", "AIDOCS/OwnOnes_DEV-AUDIT.md"]; });
  writeFileSync(join(p.claude, "user_name.md"), "Someone who builds things.\n", "utf8");
  await sync(p);
  assert.deepEqual(readdirSync(p.at("AIDOCS/automemory")).sort(), ["MEMORY.md", "feedback_naming.md", "project_ours.md"]);
  assert.deepEqual(readdirSync(p.claude).sort(), ["MEMORY.md", "feedback_naming.md", "project_ours.md", "reference_only_here.md", "user_name.md"]);
  assert.match(readFileSync(join(p.claude, "MEMORY.md"), "utf8"), /\(feedback_naming\.md\)[\s\S]*\(user_name\.md\)/);
  assert.deepEqual(JSON.parse(p.read("AIDOCS/_index.json")).customizations, ["AIDOCS/OwnOnes_DEV-AUDIT.md"]);
});

test("a move that stopped halfway finishes on the next sync, and the newest text of each rule is what's kept", async () => {
  const p = await from01("Halfway");
  p.write("TEMP/old-rules/claude/feedback_code_comments.md", "taken before it stopped\n");
  p.write("TEMP/old-rules/claude/feedback_naming.md", "an earlier text\n");
  rmSync(join(p.claude, "feedback_code_comments.md"));
  await sync(p);
  assert.equal(p.read("TEMP/old-rules/claude/feedback_code_comments.md"), "taken before it stopped\n");
  assert.equal(p.read("TEMP/old-rules/claude/feedback_naming.md"), "the old feedback_naming.md\n");
  assert.match(p.read("TEMP/old-rules/claude/MEMORY.md"), /feedback_naming\.md/);
  assert.deepEqual(readdirSync(p.claude).sort(), ["MEMORY.md", "project_ours.md", "reference_only_here.md"]);

  // Every rule was taken before it stopped, and only the index still names them.
  const indexOnly = await from01("IndexOnly");
  const whole = readFileSync(join(indexOnly.claude, "MEMORY.md"), "utf8");
  for (const file of OLD) rmSync(join(indexOnly.claude, file));
  await sync(indexOnly);
  assert.equal(indexOnly.read("TEMP/old-rules/claude/MEMORY.md"), whole);
  assert.doesNotMatch(readFileSync(join(indexOnly.claude, "MEMORY.md"), "utf8"), /feedback_/);
});

test("a second copy of a project leaves the first one's memory alone, and an index without old rules too", async () => {
  const p = await from01("SecondCopy");
  const first = join(p.home, ".claude/projects/c--first-copy/memory");
  cpSync(p.claude, first, { recursive: true });
  p.registry((index) => { index.auto_memory.path = "~/.claude/projects/c--first-copy/memory"; });
  p.write("AIDOCS/automemory/MEMORY.md", "# We keep the old API\n");
  await sync(p);
  assert.equal(readdirSync(first).length, OLD.length + 3);
  assert.equal(readdirSync(p.claude).length, 3);
  assert.equal(p.read("AIDOCS/automemory/MEMORY.md"), "# We keep the old API\n");
});

test("with nothing of the project's own the old folder goes, and one behind a link stops the upgrade", async () => {
  const p = await from01("NothingOwn");
  rmSync(p.at("AIDOCS/automemory/project_ours.md"));
  p.write("AIDOCS/automemory/MEMORY.md", p.read("AIDOCS/automemory/MEMORY.md").replace(/.*project_ours.*\n/, ""));
  p.write("AIDOCS/automemory/.gitkeep", "");
  await sync(p);
  assert.ok(!existsSync(p.at("AIDOCS/automemory")));

  const linked = await from01("Linked");
  rmSync(linked.at("AIDOCS/automemory"), { recursive: true });
  symlinkSync(linked.claude, linked.at("AIDOCS/automemory"), "junction");
  await run(linked, "fetch-engine", "--from", REAL);
  const { code, out } = await linked.engine("upgrade");
  assert.equal(code, 20, out);
  assert.match(out, /AIDOCS\/automemory leads out of the project through a link/);
  assert.equal(readdirSync(linked.claude).length, OLD.length + 3, "nothing was taken");
  assert.ok(!existsSync(linked.at(RULES)));
});

test("the public gate still covers the old notes until they've moved", async () => {
  const p = await from01("PublicOld", { git: true, init: ["--privacy", "public"] });
  p.write(".gitignore", p.read(".gitignore").replace("TEMP/\n", ""));
  await sync(p);
  assert.ok(existsSync(p.at("TEMP/old-rules/claude/MEMORY.md")) && existsSync(p.at("TEMP/engine-backup-pre-upgrade")));
  assert.equal(p.git("ls-files", "--others", "--exclude-standard", "AIDOCS/automemory", ".claude/rules", "TEMP"), "", "nor does git take what the move kept");
  assert.ok(existsSync(dirname(p.at("AIDOCS/automemory/project_ours.md"))));
});
