// setup.test.mjs - what an install lays, what an update replaces, and that everything of the project's
// own stays as it is through both.

import assert from "node:assert/strict";
import { mkdirSync, readdirSync, renameSync, rmSync, symlinkSync } from "node:fs";
import { join, parse } from "node:path";
import { test } from "node:test";

import { done, IN_ORDER, newer, project, REAL, real, REGISTRY, RULES, SKILLS } from "./lib/project.mjs";

const shipped = readdirSync(join(REAL, SKILLS)).sort();
const refused = async (running, why, code = 20) => { const r = await running; assert.equal(r.code, code, r.out); assert.match(r.out, why); };

// A skill, a rule and own steps like the ones a project adds, and what its registry lists for them.
const OWN = {
  [`${SKILLS}/321-ScrapeProvider/SKILL.md`]: "---\ndescription: Scrape one provider. -ALL takes every one.\n---\n\n# /321-ScrapeProvider\n\nOurs.\n",
  [`${SKILLS}/321-ScrapeProvider/cases/odd.md`]: "# Odd cases\n",
  [`${SKILLS}/release-notes/SKILL.md`]: "Write the release notes.\n",
  ".claude/rules/PRICES.md": "# Prices\n\nIn euros.\n",
  "docs/scrape.md": "# How we scrape\r\n",
};

test("a new project gets every file, with its name in each, and a repository", async () => {
  const p = await project("321New", { guide: true });
  const laid = p.all();
  assert.deepEqual(Object.keys(laid).filter((rel) => rel.startsWith("AIDOCS/321New_")).sort(), ["AUTO-PUSH", "BACKLOG", "DEV-AUDIT", "IDEAS", "MEMORY", "SESSION", "SESSION_EXTENDED", "SETUP"].map((note) => `AIDOCS/321New_${note}.md`));
  assert.deepEqual(readdirSync(p.at(SKILLS)).sort(), shipped);
  assert.deepEqual(readdirSync(p.at(".claude/rules")), ["321_STD"], "321_STD's own rules stay in 321_STD");
  assert.ok(!Object.values(laid).some((text) => text.includes("PROJECTNAME")));
  assert.deepEqual(p.index(), { project_name: "321New", privacy: "private", engine: { version: JSON.parse(real("package.json")).version, skills: shipped } });
  assert.ok(p.has(".git") && p.has(".gitignore"));
  assert.equal(p.read("CLAUDE.md").trim(), "@AGENTS.md", "Claude reads this one, and it only sends it there");
  assert.match(p.installed, /Now follow AIDOCS\/321New_SETUP\.md in .*321New\. It's the second half of the install\.\n$/);
  assert.deepEqual(readdirSync(p.base), ["321New"], "nothing in the user's home");
  assert.match((await p.engine("doctor")).out, /^warning: \[Setup\] the setup isn't finished\. Follow AIDOCS\/321New_SETUP\.md to its end\ndoctor: 0 errors, 1 warning\.\n$/);
  p.remove("SETUP");
  assert.equal(await done(p.engine("doctor")), IN_ORDER);
  assert.match(await done(p.setup()), /^321_STD: 321New is up to date, at \d+\.\d+\.\d+\.\ndoctor: everything is in order\.\n$/);
  p.remove("MEMORY");
  await refused(p.setup(), /is up to date[^\n]*\nerror: \[Notes\] MEMORY: there's no file/);
  assert.match(await done(p.setup("--dry-run")), /^321_STD: 321New is up to date, at \S+\n$/);
});

test("a project that was there keeps its files, and gets the ones and the ignored lines it lacks", async () => {
  const ours = { "AGENTS.md": "# Ours\n", "README.md": "# Ours\n", ...OWN };
  const p = await project("Already", { existing: { ...ours, ".gitignore": ".env\nTEMP/\nours/", [`${SKILLS}/321-Update/SKILL.md`]: "Update our own app.\n", [`${RULES}/OLD.md`]: "# Old\n" } });
  for (const [rel, text] of Object.entries(ours)) assert.equal(p.read(rel), text, rel);
  assert.ok(p.has("MEMORY") && !p.has(".git"), "a folder with files in it gets no repository");
  assert.match(p.installed, /already there, and left as they are: AGENTS\.md\n {2}\.gitignore: added the lines it lacked/);
  const ignored = p.read(".gitignore").split("\n");
  assert.deepEqual(ignored.slice(0, 2), ["# What 321_STD keeps on this PC", "AIDOCS/ENV/**/*.key"]);
  assert.deepEqual(ignored.slice(-4), ["", ".env", "TEMP/", "ours/"], "its own lines come last, so they decide");
  assert.deepEqual([".env", "TEMP/", ".mcp.json", "node_modules/", ""].map((line) => ignored.filter((one) => one === line).length), [1, 1, 1, 0, 1]);
  p.git("init", "-q");
  for (const rel of [".mcp.json", "TEMP/x.txt", "AIDOCS/ENV/site.key", "WDDOCS/SESSION_HANDOFF.md"]) p.write(rel, "x\n");
  assert.match((await p.engine("doctor")).out, /\ndoctor: 0 errors, 2 warnings\.\n$/, "a commit would take none of them");
  assert.equal(p.read(`${SKILLS}/321-Update/SKILL.md`), real(`${SKILLS}/321-Update/SKILL.md`));
  const [, , kept] = p.installed.match(/replaced, with the old text in (TEMP\/BEFORE-UPDATE\/\d{8}-\d{4}): (.*321-Update\/SKILL\.md.*OLD\.md)\n/);
  assert.ok(kept.includes("OLD.md") && !p.has(`${RULES}/OLD.md`));
  const [folder] = readdirSync(p.at("TEMP/BEFORE-UPDATE"));
  assert.equal(p.read(`TEMP/BEFORE-UPDATE/${folder}/claude/skills/321-Update/SKILL.md`), "Update our own app.\n");
  assert.deepEqual([p.read(`TEMP/BEFORE-UPDATE/${folder}/.gitignore`), p.has("TEMP/BEFORE-UPDATE/.gitignore"), p.has("TEMP/.gitignore")], ["*\n", false, false], "the project's TEMP is its own");
});

test("a project can go without the shared rules, and no update brings them", async () => {
  const p = await project("NoRules", { args: ["--no-rules"] });
  assert.doesNotMatch(p.read("AGENTS.md"), /321_STD/);
  assert.match(p.read("AGENTS.md"), /## Rules\n\n- This project's rules are in \.claude\/rules\. [^\n]*\n\n## Only here/, "the project's own are still named");
  assert.equal(await done(p.from(newer())), `321_STD: NoRules, ${JSON.parse(real("package.json")).version} -> 9.9.9\n${IN_ORDER}`);
  assert.ok(!p.has(".claude/rules"));
  const dropped = await project("Dropped", { git: true });
  dropped.remove(RULES);
  dropped.write("AGENTS.md", dropped.read("AGENTS.md").replace(/^- The shared rules are .*\n- If AGENTS\.md or one of .*$/m, "- This project's rules are in .claude/rules. Read them first."));
  assert.equal(await done(dropped.engine("doctor")), IN_ORDER);
  await done(dropped.from(newer()));
  assert.ok(!dropped.has(RULES));
});

test("an update brings every shared file, and leaves everything of the project's own as it is", async () => {
  const p = await project("Grown", { existing: OWN });
  p.write("UPDATE", "# Grown - Update\n\nWrite the hours down too.\n");
  p.write("SESSION", p.read("SESSION").replaceAll("\n", "\r\n"));
  p.registry((index) => { index.files = { "scrape.how": "./docs/scrape.md" }; index.exposure = { skip_secret_scan: ["vendor/**"] }; });
  p.commit("a project at work");
  const std = newer((next) => {
    next.write(`${SKILLS}/321-Update/SKILL.md`, "the new update\n");
    next.write(`${SKILLS}/321-Tidy/SKILL.md`, "a new skill\n");
    next.write(`${SKILLS}/321-Tidy/HOW.md`, "its second file\n");
    next.remove(`${SKILLS}/321-StopWatcher`);
    next.remove(`${SKILLS}/321-StartWatcher/ADD-PROJECT.md`);
    next.write(`${RULES}/BRAND-NEW.md`, "# Brand new\n");
    next.remove(`${RULES}/SIMPLE.md`);
    next.write("AIDOCS/tools/lib/extra/new.mjs", "export {};\n");
    next.write("AGENTS.md", "# A new template\n");
    next.write("MEMORY", "# A new template\n");
  });
  const before = p.all();
  const dry = await done(p.from(std, "--dry-run"));
  assert.match(dry, /-> 9\.9\.9\. A dry run, so nothing changed\n/);
  assert.deepEqual(p.all(), before);
  assert.ok(!p.has("TEMP"));

  const out = await done(p.from(std));
  assert.match(out, /new or changed: BRAND-NEW\.md, 321-Tidy\/HOW\.md, \/321-Tidy, \/321-Update, one script\n/);
  assert.match(out, /gone: SIMPLE\.md, 321-StartWatcher\/ADD-PROJECT\.md, \/321-StopWatcher\n/);
  assert.doesNotMatch(out, /had changed|old text/, "git has all of it");
  const now = p.all();
  const shared = (rel) => /^AIDOCS\/tools\/|^\.claude\/rules\/321_STD\/|^\.claude\/skills\/321-(?!Scrape)/.test(rel) || rel === REGISTRY;
  const own = (all) => Object.fromEntries(Object.entries(all).filter(([rel]) => !shared(rel)));
  assert.deepEqual(own(now), own(before));
  assert.equal(now[`${SKILLS}/321-Update/SKILL.md`], "the new update\n");
  assert.equal(now[`${SKILLS}/321-Tidy/HOW.md`], "its second file\n");
  assert.ok(!p.has(`${SKILLS}/321-StopWatcher`), "with its folder");
  assert.deepEqual(p.index(), { ...JSON.parse(before[REGISTRY]), engine: { version: "9.9.9", skills: [...shipped.filter((name) => name !== "321-StopWatcher"), "321-Tidy"].sort() } });
  assert.match(await done(p.from(std)), /is up to date, at 9\.9\.9/);
  await done(p.setup());
  assert.ok(!p.has(`${SKILLS}/321-Tidy`) && !p.has("AIDOCS/tools/lib/extra") && p.has(`${SKILLS}/321-ScrapeProvider/cases/odd.md`), "what 321_STD drops goes, folder and all");
});

test("a shared file the project changed is named by doctor, then by the update, which keeps its old text", async () => {
  const p = await project("Changed", { git: true });
  const [skill, rule, extra, script] = [`${SKILLS}/321-AutoPush/SKILL.md`, `${RULES}/NAMING.md`, `${RULES}/OURS.md`, "AIDOCS/tools/lib/text.mjs"];
  p.write(skill, `${p.read(skill)}\n6. Ring the bell.\n`);
  p.commit("we ring a bell");
  p.write(rule, "# Naming\n\nIn German.\n");
  p.write(extra, "# Ours\n");
  assert.match((await p.engine("doctor")).out, /^warning: \[Shared files\] \.claude\/rules\/321_STD\/NAMING\.md, \.claude\/skills\/321-AutoPush\/SKILL\.md, \.claude\/rules\/321_STD\/OURS\.md came from 321_STD and changed here, .* in a rule in \.claude\/rules or in a skill of its own\n/);
  p.remove(script);
  const texts = Object.fromEntries([skill, rule, extra].map((rel) => [rel, p.read(rel)]));
  const out = await done(p.setup());
  assert.match(out, /^321_STD: Changed, \d+\.\d+\.\d+\n {2}new or changed: NAMING\.md, \/321-AutoPush, one script\n {2}gone: OURS\.md\n/);
  assert.match(out, /the project had changed these itself, so see what still counts: .*NAMING\.md.*AutoPush.*OURS\.md\n {2}the old text of 3 is in TEMP\/BEFORE-UPDATE\//);
  const [folder] = readdirSync(p.at("TEMP/BEFORE-UPDATE"));
  for (const [rel, text] of Object.entries(texts)) assert.equal(p.read(`TEMP/BEFORE-UPDATE/${folder}/${rel.replace(/^\./, "")}`), text, rel);
  // Claude would follow a rule in there again if it found it.
  assert.ok(!p.has(`TEMP/BEFORE-UPDATE/${folder}/.claude`));
  assert.equal(p.read(skill), real(skill));
  assert.equal(await done(p.engine("doctor")), IN_ORDER);
});

test("without git to bring it back, the old text of all that's replaced is kept", async () => {
  const p = await project("NoGit");
  rmSync(p.at(".git"), { recursive: true, force: true });
  const out = await done(p.from(newer((next) => next.write(`${RULES}/CODE.md`, "# New\n"))));
  assert.match(out, /new or changed: CODE\.md\n {2}the old text of 1 is in TEMP\/BEFORE-UPDATE\//);
});

test("a project's own skill with the name of a new shared one stops the update, and an unfinished update doesn't", async () => {
  const p = await project("Taken", { git: true });
  p.write(`${SKILLS}/321-Tidy/SKILL.md`, "Tidy our shop.\n");
  const std = newer((next) => next.write(`${SKILLS}/321-Tidy/SKILL.md`, "a new skill\n"));
  const before = p.all();
  await refused(p.from(std), /Taken has a skill of its own named 321-Tidy, and 321_STD has one with that name now\. Rename the project's first\. Nothing changed\./);
  assert.deepEqual(p.all(), before);
  // As an update leaves it that broke off before the registry.
  p.write(`${SKILLS}/321-Tidy/SKILL.md`, "a new skill\n");
  await done(p.from(std));
  assert.ok(p.index().engine.skills.includes("321-Tidy"));
});

test("two updates in the same minute keep both old texts", async () => {
  const p = await project("Twice");
  for (const text of ["first\n", "second\n", "third\n"]) {
    p.write(`${RULES}/CODE.md`, text);
    await done(p.setup());
  }
  const folders = readdirSync(p.at("TEMP/BEFORE-UPDATE")).sort();
  assert.deepEqual(folders.map((folder) => p.read(`TEMP/BEFORE-UPDATE/${folder}/claude/rules/321_STD/CODE.md`)), ["first\n", "second\n", "third\n"]);
});

test("a shared file whose name changed its capitals comes back under today's name", async () => {
  const p = await project("Capitals");
  for (const [from, to] of [["AIDOCS/tools/lib/notes.mjs", "AIDOCS/tools/lib/Notes.mjs"], [`${SKILLS}/321-Update/SKILL.md`, `${SKILLS}/321-Update/skill.md`]]) {
    renameSync(p.at(from), p.at(`${from}.aside`));
    renameSync(p.at(`${from}.aside`), p.at(to));
  }
  assert.match(await done(p.setup()), /doctor: everything is in order/);
  assert.ok(readdirSync(p.at("AIDOCS/tools/lib")).includes("notes.mjs"));
  assert.deepEqual(readdirSync(p.at(`${SKILLS}/321-Update`)), ["SKILL.md"]);
});

test("a name in the registry that no shared skill has points an update at nothing", async () => {
  const p = await project("Names", { existing: OWN });
  p.registry((index) => { index.engine.skills.push("", "..", "../../docs", "release-notes", 42); });
  await done(p.setup());
  for (const [rel, text] of Object.entries(OWN)) assert.equal(p.read(rel), text, rel);
  assert.deepEqual(p.index().engine.skills, shipped);
});

test("an update that broke off while it changed the rules brings them on the next run", async () => {
  const p = await project("Broke", { git: true });
  const std = newer((next) => {
    for (const rule of readdirSync(next.at(RULES))) { next.write(`${RULES}/NEW-${rule}`, "# New\n"); next.remove(`${RULES}/${rule}`); }
    next.write("AIDOCS/tools/lib/fresh.mjs", "export {};\n");
  });
  // The disk is full, once the old rules are gone and before a new one is there.
  p.env.NODE_OPTIONS = `--import=data:text/javascript,${encodeURIComponent('import fs from "node:fs"; import { syncBuiltinESMExports } from "node:module"; fs.cpSync = () => { throw new Error("no space left"); }; syncBuiltinESMExports();')}`;
  await refused(p.from(std), /no space left\. If anything changed already, running this again finishes it\./);
  assert.ok(!p.has(`${RULES}/CODE.md`) && !p.has(`${RULES}/NEW-CODE.md`));
  p.env.NODE_OPTIONS = "";
  await done(p.from(std));
  assert.ok(p.has(`${RULES}/NEW-CODE.md`));
});

test("a file beside the shared skills, such as the one a Mac leaves, is no skill", async () => {
  const p = await project("Finder");
  await done(p.from(newer((next) => next.write(`${SKILLS}/.DS_Store`, "x"))));
  assert.deepEqual(p.index().engine.skills, shipped);
});

test("Windows line endings alone are no change", async () => {
  const p = await project("Windows");
  for (const rel of [`${RULES}/CODE.md`, "AIDOCS/tools/lib/text.mjs"]) p.write(rel, p.read(rel).replaceAll("\n", "\r\n"));
  assert.match(await done(p.setup()), /is up to date/);
});

test("a copy from before this way of updating is refused, and set up anew once its registry is gone", async () => {
  const p = await project("TooOld");
  p.write("SESSION", `${p.read("SESSION")}\n- We opened.\n`);
  p.registry((index) => { index.engine = { version: "0.1.30" }; });
  const notes = p.read("SESSION");
  await refused(p.setup(), /TooOld has a copy that's too old to update \(0\.1\.30\)\. Delete AIDOCS\/_index\.json and run this again with --name TooOld\. /);
  p.registry((index) => { index.privacy = "public"; });
  await refused(p.setup(), /run this again with --name TooOld --public\. /);
  p.remove(REGISTRY);
  assert.match(await done(p.setup()), /already there, and left as they are: .*TooOld_SESSION\.md/);
  assert.equal(p.read("SESSION"), notes);
  assert.ok(Array.isArray(p.index().engine.skills));
});

test("what can't be a project's folder or name is refused before anything is written", async () => {
  const p = await project("Refusals");
  await refused(p.setupAt(p.base), /is no project's folder/);
  await refused(p.setupAt(parse(p.root).root), /is no project's folder/);
  await refused(p.setupAt(REAL), /this is 321_STD itself/);
  for (const name of ["_foo", "a b", "", "ü"]) await refused(p.setupAt(join(p.base, "other"), "--name", name), /can't be a project's name/);
  await refused(p.setupAt(join(p.base, "other"), "--name", "-foo"), /--name/, 2);
  await refused(p.setupAt(join(p.base, "other"), "--dryrun"), /Unknown option '--dryrun'[\s\S]*--dry-run/, 2);
  await refused(p.setupAt(join(p.base, "other"), "again"), /One folder at a time, not 2/, 2);
  await refused(p.setup("--no-rules"), /this project is set up already, and --no-rules is only for a new one/);
  await refused(p.setup("--public", "--private"), /Only one of --public, --private and --local/, 2);
  assert.deepEqual(readdirSync(p.base), ["Refusals"]);
  p.write(REGISTRY, "{");
  await refused(p.setup(), /JSON/);
});

test("without a folder's name it's the current one, but never a part of a project", async () => {
  const p = await project("Where");
  assert.match(await done(p.setupIn(p.root)), /Where is up to date/);
  mkdirSync(p.at("src/deep"), { recursive: true });
  const before = p.all();
  await refused(p.setupIn(p.at("src/deep")), /this folder is part of .*Where, which has 321_STD\. Run this there/);
  assert.match(await done(p.setupIn(p.at("src/deep"), ".", "--dry-run")), /deep, private, at/);
  assert.deepEqual([p.all(), readdirSync(p.at("src/deep"))], [before, []]);
});

test("a link in the way stops an install and an update before anything changes", async () => {
  const p = await project("Linked", { git: true });
  const outside = join(p.base, "elsewhere");
  mkdirSync(outside);
  for (const [link, std] of [[".gitignore", newer()], [RULES, newer()], [`${SKILLS}/321-Tidy`, newer((next) => next.write(`${SKILLS}/321-Tidy/SKILL.md`, "new\n"))], ["TEMP", newer((next) => next.write(`${RULES}/CODE.md`, "# New\n"))]]) {
    if (p.has(link)) p.remove(link);
    symlinkSync(outside, p.at(link), "junction");
    const index = p.read(REGISTRY);
    await refused(p.from(std), new RegExp(`${link.replace(/\./g, "\\.")}\\S* leads elsewhere through a link`));
    assert.deepEqual([readdirSync(outside), p.read(REGISTRY)], [[], index], link);
    rmSync(p.at(link));
    p.git("checkout", "--", ".");
  }
  p.remove(REGISTRY);
  p.remove(RULES);
  symlinkSync(outside, p.at(RULES), "junction");
  await refused(p.setup(), /leads elsewhere through a link/);
  assert.deepEqual([readdirSync(outside), p.has(REGISTRY)], [[], false]);
  // One that stays in the project would have the update clear a folder of the project's own.
  const q = await project("Inside", { existing: { "docs/invoice.md": "ours\n" } });
  q.remove(RULES);
  symlinkSync(q.at("docs"), q.at(RULES), "junction");
  await refused(q.setup(), /\.claude\/rules\/321_STD leads elsewhere through a link/);
  assert.equal(q.read("docs/invoice.md"), "ours\n");
});
