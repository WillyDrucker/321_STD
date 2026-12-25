// rules.test.mjs - the shared rules: a project has them by having the folder, a sync makes that folder
// a copy of upstream's, and a public project keeps it off git.

import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { project, REAL } from "./lib/project.mjs";
import { inOrder, RULES, rules, run, SHARED, sync } from "./lib/shared-rules.mjs";

test("an install lays the rules and AGENTS.md says where they are", async () => {
  const p = await project("RulesProj");
  assert.deepEqual(rules(p), SHARED);
  assert.ok(SHARED.length >= 10 && SHARED.every((f) => f === f.toUpperCase().replace(/MD$/, "md")), SHARED.join(" "));
  assert.match(p.read("AGENTS.md"), /## Rules\n\n- The shared rules are in \.claude\/rules\/321_STD\./);
  assert.ok(!existsSync(join(p.home, ".claude")), "an install writes nothing in the user's home");
  assert.deepEqual(readdirSync(p.at(".claude/rules")), ["321_STD"], "321_STD's own rules stay in 321_STD");
  await inOrder(p);
});

test("an install keeps the files that are there, and what had a shared file's name goes into the setup's archive", async () => {
  const [command, files] = [".claude/skills/321-Update/SKILL.md", { "AGENTS.md": "# Ours\n", ".gitignore": "ours/\n", [`${RULES}/CODE.md`]: "# Code\n\nChanged here.\n" }];
  files[command] = "Update our own app.\n";
  const p = await project("Already", { files });
  assert.deepEqual([p.read("AGENTS.md"), p.read(".gitignore")], [files["AGENTS.md"], files[".gitignore"]]);
  assert.equal(p.read(`${RULES}/CODE.md`), readFileSync(join(REAL, RULES, "CODE.md"), "utf8"));
  assert.equal(p.read("AIDOCS/Already_SETUP_ARCHIVE/321_STD/CODE.md"), files[`${RULES}/CODE.md`]);
  assert.equal(p.read(command), readFileSync(join(REAL, command), "utf8"));
  assert.equal(p.read("AIDOCS/Already_SETUP_ARCHIVE/321-Update/SKILL.md"), files[command]);

  // A public one's .gitignore keeps its lines too, and still gets the gate.
  const open = await project("OpenOne", { git: true, init: ["--privacy", "public"], files: { ".gitignore": "ours/\n" } });
  assert.match(open.read(".gitignore"), /^ours\/\n\n# Privacy gate \(public\) - BEGIN/);
  assert.equal(open.git("ls-files", ".claude/rules", "AIDOCS/OpenOne_SESSION.md"), "");
});

test("an install stops at a rules folder that leads out of the project", async () => {
  const p = await project("Sharer");
  const shared = p.at("elsewhere");
  mkdirSync(shared);
  mkdirSync(p.at("other/.claude"), { recursive: true });
  symlinkSync(shared, p.at("other/.claude/rules"), "junction");
  const { code, out } = await p.engine("init", p.at("other"), "--name", "Other");
  assert.equal(code, 5, out);
  assert.match(out, /\.claude\/rules\/321_STD leads out of the project through a link/);
  assert.deepEqual([readdirSync(shared), readdirSync(p.at("other"))], [[], [".claude"]], "nothing was laid");
  await run(p, "init", p.at("other"), "--name", "Other", "--no-rules");
  mkdirSync(p.at("third/.claude/skills"), { recursive: true });
  symlinkSync(shared, p.at("third/.claude/skills/321-Update"), "junction");
  assert.match((await p.engine("init", p.at("third"), "--name", "Third")).out, /\.claude\/skills\/321-Update leads out of the project through a link/);
  assert.deepEqual(readdirSync(shared), []);
});

test("a project can go without them, and no sync brings them", async () => {
  const p = await project("NoRules", { init: ["--no-rules"] });
  const without = async () => {
    assert.ok(!existsSync(p.at(".claude/rules")));
    assert.doesNotMatch(p.read("AGENTS.md"), /321_STD|## Rules/);
    await inOrder(p);
  };
  await without();
  assert.match(p.read("AGENTS.md"), /## Start[\s\S]*## Only here/, "the parts around it stay");
  await sync(p);
  await without();

  const dropped = await project("Dropped");
  rmSync(dropped.at(RULES), { recursive: true });
  await sync(dropped);
  assert.ok(!existsSync(dropped.at(RULES)));
  assert.match((await dropped.engine("doctor")).out, /AGENTS\.md sends an AI to \.claude\/rules\/321_STD, which isn't there/);
});

test("a sync makes the folder a copy of upstream's, and leaves the project's own rules alone", async () => {
  const p = await project("SyncRules");
  p.write(`${RULES}/NAMING.md`, "# Naming\n\nOurs.\n");
  p.write(`${RULES}/KEPT.md`, "# Kept\n");
  p.write(`${RULES}/DROPPED.md`, "# Dropped\n");
  p.write(`${RULES}/NUDGES.md`, "# Our nudges\n");
  p.write(".claude/rules/OURS.md", "# Ours\n");
  p.registry((index) => { index.customizations = [`${RULES}/NUDGES.md`, `${RULES}/KEPT.md`]; });
  const newer = () => p.write(`INSTALL/engine/${RULES}/BRAND-NEW.md`, "# Brand new\n");
  assert.match(await sync(p, newer, "--dry-run"), /2 changed, .* 1 removed/);
  assert.equal(p.read(`${RULES}/NAMING.md`), "# Naming\n\nOurs.\n", "a dry run changes nothing");
  const out = await sync(p, newer);
  assert.match(out, /REPLACE \.claude\/rules\/321_STD\/NAMING\.md \(/, "what it replaces is named, and what's new isn't");
  assert.match(out, /REMOVE \.claude\/rules\/321_STD\/DROPPED\.md\n/);
  assert.match(out, /SKIP \.claude\/rules\/321_STD\/NUDGES\.md/);
  assert.match(out, /LEFT \.claude\/rules\/321_STD\/KEPT\.md/);
  assert.deepEqual(rules(p), [...SHARED, "BRAND-NEW.md", "KEPT.md"].sort());
  assert.equal(p.read(`${RULES}/NAMING.md`), readFileSync(join(REAL, RULES, "NAMING.md"), "utf8"));
  assert.equal(p.read(`${RULES}/NUDGES.md`), "# Our nudges\n");
  assert.equal(p.read(".claude/rules/OURS.md"), "# Ours\n");
  assert.equal(p.read(`TEMP/engine-backup-pre-upgrade/${RULES}/NAMING.md`), "# Naming\n\nOurs.\n");
  await sync(p);
  assert.equal(p.read(`TEMP/engine-backup-pre-upgrade-older/${RULES}/NAMING.md`), "# Naming\n\nOurs.\n", "a second sync leaves the first one's copy");
});

test("doctor says when AGENTS.md keeps the rules from any other AI", async () => {
  const p = await project("AgentsProj");
  p.write("AGENTS.md", p.read("AGENTS.md").replace(/## Rules[\s\S]*?(?=## Only here)/, ""));
  const { code, out } = await p.engine("doctor");
  assert.equal(code, 0, out);
  assert.match(out, /warning: \[Rules and commands\] AGENTS\.md doesn't say that the shared rules are in/);
  p.write("project_plan.md", "# Plan\n");
  p.write("AGENTS.md", `${readFileSync(join(REAL, "AGENTS.md"), "utf8")}\n- [The plan](project_plan.md)\n`);
  await inOrder(p);
});

test("a public project keeps the rules off git, and its gate follows a new version", async () => {
  const p = await project("PublicRules", { git: true, init: ["--privacy", "public"] });
  assert.equal(p.git("ls-files", ".claude/rules"), "");
  await inOrder(p);
  p.git("add", "-f", `${RULES}/CODE.md`);
  const { code, out } = await p.engine("doctor");
  assert.equal(code, 20, out);
  assert.match(out, /tracked a shared rule "\.claude\/rules\/321_STD\/CODE\.md"/);
  p.git("rm", "-q", "--cached", `${RULES}/CODE.md`);
  // The gate as an older version wrote it, with lines of the project's own around it, in Windows line endings.
  const current = p.read(".gitignore");
  const older = `mine-before/\n${current.replace(".claude/rules/*\n", "")}\nmine-after/\n`;
  p.write(".gitignore", older.replace(/\n/g, "\r\n"));
  assert.match((await p.engine("doctor")).out, /unignored a shared rule/);
  assert.match(await sync(p, undefined, "--dry-run"), /\.gitignore \(dry-run\): brought the public gate up to date/);
  assert.match(p.read(".gitignore"), /mine-after/);
  await sync(p);
  assert.equal(p.read(".gitignore"), `mine-before/\n${current}\nmine-after/\n`.replace(/\n/g, "\r\n"));
  await inOrder(p);
  assert.doesNotMatch(await sync(p), /public gate/, "a gate that's current is left alone");
});

test("going public names the project's own rules it takes off git", async () => {
  const p = await project("GoPublic", { git: true });
  p.write(".claude/rules/OURS.md", "# Ours\n");
  p.write("AIDOCS/GUIDE/GUIDE_BACKLOG.md", "a guide of our own\n");
  p.write("AIDOCS/GoPublic_SESSION_ARCHIVE/old.md", "an old entry\n");
  p.git("add", "-A");
  p.git("commit", "-q", "-m", "a rule of our own");
  const out = await run(p, "privacy", "--set", "public");
  assert.match(out, /no longer tracks the project's own rules \(\.claude\/rules\/OURS\.md\)/);
  assert.equal(p.git("ls-files", ".claude/rules"), "");
  assert.equal(p.read(".claude/rules/OURS.md"), "# Ours\n");
  const kept = p.git("ls-files", "AIDOCS");
  assert.match(kept, /GUIDE_BACKLOG\.md/, "a guide that's named like a note stays public");
  assert.doesNotMatch(kept, /GoPublic_(?:MEMORY|SESSION|BACKLOG|DEV-AUDIT|AUTO-PUSH)/);
});

test("a gate that lost a marker, or has one twice, stops before anything changes", async () => {
  const p = await project("BrokenGate", { git: true, init: ["--privacy", "public"] });
  const whole = p.read(".gitignore");
  const registry = p.read("AIDOCS/_index.json");
  const end = "# Privacy gate - END\n";
  await run(p, "fetch-engine", "--from", REAL);
  for (const broken of [whole.replace(end, "private-drafts/\n"), whole.replace(end, `private-drafts/\n${whole}`), `${whole}${end}`]) {
    p.write(".gitignore", broken);
    for (const args of [["privacy", "--set", "private"], ["privacy", "--set", "public"], ["upgrade", "--dry-run"], ["upgrade"]]) {
      const { code, out } = await p.engine(...args);
      assert.notEqual(code, 0, args.join(" "));
      assert.match(out, /the public gate in \.gitignore needs its first line and its last line, "# Privacy gate - END", once each/);
      assert.deepEqual([p.read(".gitignore"), p.read("AIDOCS/_index.json")], [broken, registry]);
    }
  }
  assert.ok(!existsSync(p.at("TEMP/engine-backup-pre-upgrade")));
});
