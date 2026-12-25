// runbooks.test.mjs - the one-time move from runbooks behind a router to commands of their own: the
// shared ones arrive as commands, a project's own keep their names, and a copy of each old file stays.

import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { project, REAL } from "./lib/project.mjs";
import { inOrder, run, sync } from "./lib/shared-rules.mjs";

const OLD = "AIDOCS/SKILL";
const SKILLS = ".claude/skills";
const SHARED = readdirSync(join(REAL, SKILLS)).sort();
const commands = (p) => readdirSync(p.at(SKILLS)).sort();
const runbook = (name, more = "", body = "") => `---\nname: ${name}\ndescription: What ${name} does.\n${more}---\n\n# ${name}\n\n**Purpose:** t.\n${body}`;
const registryOf = (p) => JSON.parse(p.read("AIDOCS/_index.json"));

// A project as 0.2 left it: a router, the shared runbooks beside its own, and all of them registered.
async function from02(name, own, options) {
  const p = await project(name, options);
  for (const folder of SHARED) rmSync(p.at(`${SKILLS}/${folder}`), { recursive: true });
  p.write(`${SKILLS}/321/SKILL.md`, "the router\n");
  for (const [file, text] of Object.entries({ "SKILL_UPDATE.md": runbook("update"), "SKILL_DEV-AUDIT.md": runbook("devaudit"), ...own })) p.write(`${OLD}/${file}`, text);
  p.registry((index) => {
    delete index.paths.commands;
    Object.assign(index.paths, { skills_router: `./${SKILLS}/321/SKILL.md`, skills_bodies: `./${OLD}` });
    index.skills = { router: "/321", dispatch: {} };
    index.engine.version = "0.2.0";
    index.engine.operations_applied = index.engine.operations_applied.filter((op) => op !== "runbooks_become_commands");
  });
  return p;
}

test("each runbook becomes a command, and the project's own keep the names they had", async () => {
  // The lines that only look like a command or like its first lines stay as they are.
  const alike = "git -C ../321 -c color.ui=false status\n```yaml\nname: x\nflag: verbose\n```\n";
  const p = await from02("Moving", {
    "SKILL_DB-BACKUP.md": runbook("dbbackup", 'argument-hint: "[-FULL]"\n', `Then run \`/321 -Update -FULL\`.\n${alike}`),
    "SKILL_AUTO-PUSH-IPHONE.md": runbook("autopushiphone", 'flag: "-AutoPushiPhone"\n').replaceAll("\n", "\r\n"),
    "NOTES.txt": "not a runbook\n",
  });
  assert.match(await run(p, "doctor"), /only half done, with the old rules or runbooks still in place/);
  const before = [p.read("AIDOCS/_index.json"), readdirSync(p.at(OLD)).length, commands(p)];
  assert.match(await sync(p, undefined, "--dry-run"), /The project's own are \/321-AutoPushiPhone, \/321-DbBackup/);
  assert.deepEqual([p.read("AIDOCS/_index.json"), readdirSync(p.at(OLD)).length, commands(p)], before, "a dry run changes nothing");

  await run(p, "upgrade");
  assert.deepEqual(commands(p), [...SHARED, "321-AutoPushiPhone", "321-DbBackup"].sort());
  assert.equal(p.read(`${SKILLS}/321-DbBackup/SKILL.md`), '---\ndescription: What dbbackup does.\nargument-hint: "[-FULL]"\n---\n\n# dbbackup\n\n**Purpose:** t.\nThen run `/321-Update -FULL`.\n' + alike);
  assert.equal(p.read(`${SKILLS}/321-AutoPushiPhone/SKILL.md`), "---\r\ndescription: What autopushiphone does.\r\n---\r\n\r\n# autopushiphone\r\n\r\n**Purpose:** t.\r\n", "Windows line endings stay");
  assert.equal(p.read(`${SKILLS}/321-Update/SKILL.md`), readFileSync(join(REAL, SKILLS, "321-Update/SKILL.md"), "utf8"));
  assert.deepEqual(readdirSync(p.at("TEMP/old-runbooks")).sort(), ["SKILL_AUTO-PUSH-IPHONE.md", "SKILL_DB-BACKUP.md", "SKILL_DEV-AUDIT.md", "SKILL_UPDATE.md"]);
  assert.deepEqual(readdirSync(p.at(OLD)), ["NOTES.txt"], "what isn't a runbook stays where it was");
  const { skills, paths } = registryOf(p);
  assert.deepEqual([skills, paths.skills_router, paths.skills_bodies, paths.commands], [undefined, undefined, undefined, `./${SKILLS}`]);
  assert.match(await run(p, "doctor"), /AIDOCS\/SKILL still holds NOTES\.txt, .* move anything else you still need, then delete the folder/);
  rmSync(p.at(OLD), { recursive: true });
  await inOrder(p);
  assert.match(await sync(p), /^upgrade: 0 applied/);
});

test("a shared runbook the project made its own stays its own", async () => {
  const p = await from02("Customized", { "SKILL_DEV-AUDIT.md": runbook("devaudit", "", "Our own step.\n") });
  p.registry((index) => { index.customizations = [`./${OLD}/SKILL_DEV-AUDIT.md`]; });
  assert.match(await sync(p), /SKIP \.claude\/skills\/321-DevAudit\/SKILL\.md \(customizations\[\]\)/);
  assert.match(p.read(`${SKILLS}/321-DevAudit/SKILL.md`), /Our own step/);
  assert.deepEqual(registryOf(p).customizations, [`${SKILLS}/321-DevAudit/SKILL.md`]);
  assert.ok(!existsSync(p.at(OLD)));
  await inOrder(p);
});

test("a run that stopped before the registry was saved finishes, and a command deleted on purpose stays away", async () => {
  const p = await from02("Stopped", { "SKILL_DEV-AUDIT.md": runbook("devaudit", "", "Our own step.\n"), "SKILL_AUTO-PUSH-IPHONE.md": runbook("autopushiphone", 'flag: "-AutoPushiPhone"\n') });
  p.registry((index) => { index.customizations = ["SKILL_DEV-AUDIT.md", "SKILL_START-WATCHER.md", "SKILL_AUTO-PUSH-IPHONE.md"].map((file) => `${OLD}/${file}`); });
  const before = p.read("AIDOCS/_index.json");
  await sync(p);
  const after = p.read("AIDOCS/_index.json");
  p.write("AIDOCS/_index.json", before);
  await sync(p);
  assert.equal(p.read("AIDOCS/_index.json"), after);
  assert.match(p.read(`${SKILLS}/321-DevAudit/SKILL.md`), /Our own step/);
  assert.deepEqual(registryOf(p).customizations, ["321-DevAudit", "321-StartWatcher", "321-AutoPushiPhone"].map((name) => `${SKILLS}/${name}/SKILL.md`));
  assert.ok(!existsSync(p.at(`${SKILLS}/321-StartWatcher`)));
});

test("a name that's taken stays with who has it, and the files that still name the old place are listed", async () => {
  const p = await from02("Taken", { "SKILL_DB-BACKUP.md": runbook("dbbackup"), "SKILL_WEB-PUSH.md": runbook("webpush", "", `The site's own are in ../Site/${OLD}.\n`) }, { git: true });
  p.write(`${SKILLS}/321-DbBackup/SKILL.md`, "another command\n");
  p.write("WDDOCS/guide.md", `Open ${OLD}/SKILL_DB-BACKUP.md first.\n`);
  p.write("src/kit.mjs", 'const body = "SKILL_DB-BACKUP.md";\n');
  p.write("WDDOCS/other.md", "Nothing about it.\n");
  p.write(`${SKILLS}/deploy/SKILL.md`, "After SKILL_DB-BACKUP.md.\n");
  p.git("add", "-A");
  // As in a public project, whose notes git doesn't track.
  p.write("AIDOCS/Taken_AUTO-PUSH.md", `${p.read("AIDOCS/Taken_AUTO-PUSH.md")}\nSKILL_DB-BACKUP.md comes first.\n`);
  p.git("rm", "-q", "--cached", "AIDOCS/Taken_AUTO-PUSH.md");
  const out = await sync(p);
  assert.match(out, /SKILL_DB-BACKUP\.md stayed in AIDOCS\/SKILL, since a different command has the name/);
  assert.match(out, /These files still name the old ones: \.claude\/skills\/deploy\/SKILL\.md, WDDOCS\/guide\.md, src\/kit\.mjs, AIDOCS\/Taken_AUTO-PUSH\.md, \.claude\/skills\/321-WebPush\/SKILL\.md$/m);
  assert.equal(p.read(`${SKILLS}/321-DbBackup/SKILL.md`), "another command\n");
  assert.match(await run(p, "doctor"), /AIDOCS\/SKILL still holds SKILL_DB-BACKUP\.md, where nothing finds it any more/);
});

test("a runbook git ignores waits until its new place is ignored too", async () => {
  const p = await from02("Hidden", { "SKILL_BILL.md": runbook("bill") });
  const ignore = (line) => p.write(".gitignore", `${p.read(".gitignore")}${line}\n`);
  ignore(`${OLD}/SKILL_BILL.md`);
  p.git("init", "-q");
  await run(p, "fetch-engine", "--from", REAL);
  const { code, out } = await p.engine("upgrade");
  assert.equal(code, 20, out);
  assert.match(out, /moves to \.claude\/skills\/321-Bill\/SKILL\.md and wouldn't ignore it there/);
  assert.deepEqual(commands(p), ["321"]);
  ignore(`${SKILLS}/321-Bill/`);
  await run(p, "upgrade");
  assert.ok(existsSync(p.at(`${SKILLS}/321-Bill/SKILL.md`)));
});

test("a link where the runbooks are, or where one would land, stops the upgrade before anything changes", async () => {
  for (const [name, link] of [["LinkedRunbooks", OLD], ["LinkedCommand", `${SKILLS}/321-Deploy`], ["LinkedCopies", "TEMP/old-runbooks"]]) {
    const p = await from02(name, { "SKILL_DEPLOY.md": runbook("deploy") });
    const outside = join(p.root, "..", "elsewhere");
    mkdirSync(outside);
    writeFileSync(join(outside, "SKILL_DEPLOY.md"), "someone else's");
    rmSync(p.at(link), { recursive: true, force: true });
    symlinkSync(outside, p.at(link), "junction");
    await run(p, "fetch-engine", "--from", REAL);
    const { code, out } = await p.engine("upgrade");
    assert.equal(code, 20, out);
    assert.match(out, new RegExp(`${link.replaceAll(".", "\\.")}\\S* leads out of the project through a link`));
    assert.deepEqual(readdirSync(outside), ["SKILL_DEPLOY.md"]);
    assert.equal(readFileSync(join(outside, "SKILL_DEPLOY.md"), "utf8"), "someone else's");
    assert.ok(!existsSync(p.at(`${SKILLS}/321-Update`)));
  }
});
