// upgrade.test.mjs - what an install, an upgrade, a graduation and a flip to public leave alone:
// the project's own files, its record of updates, and anything a link leads to.

import assert from "node:assert/strict";
import { chmodSync, existsSync, readdirSync, readFileSync, renameSync, symlinkSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { project, REAL } from "./lib/project.mjs";

const NOTE = "AIDOCS/UpProj_MEMORY.md";
const fetched = async (p) => { const { code, out } = await p.engine("fetch-engine", "--from", REAL); assert.equal(code, 0, out); };
async function upgrade(p, code = 0) {
  const r = await p.engine("upgrade");
  assert.equal(r.code, code, r.out);
  return r.out;
}

test("an upgrade keeps the project's record, its other files and what a link leads to", async () => {
  const p = await project("UpProj");
  await fetched(p);
  p.write("INSTALL/engine/AIDOCS/tools/state.json", '{"updatesession":{"runs":90}}');
  p.write("AIDOCS/tools/state.json", '{"updatesession":{"runs":3}}');
  p.write("AIDOCS/tools/lib/dropped.mjs", "export const dead = 1;\n");
  p.write("AIDOCS/tools/staging/review-notes.md", "- why we changed it\n");
  p.write("elsewhere/precious.mjs", "export const precious = 1;\n");
  symlinkSync(p.at("elsewhere"), p.at("AIDOCS/tools/linked"), "junction");
  const out = await upgrade(p);
  assert.match(out, /REMOVE AIDOCS\/tools\/lib\/dropped\.mjs\n/);
  assert.match(out, /LEFT [^\n]*AIDOCS\/tools\/staging\/review-notes\.md/);
  assert.equal(JSON.parse(p.read("AIDOCS/tools/state.json")).updatesession.runs, 3);
  assert.ok(existsSync(p.at("elsewhere/precious.mjs")) && existsSync(p.at("AIDOCS/tools/staging/review-notes.md")));
});

test("an upgrade changes nothing when it can't do all of it", async () => {
  const p = await project("UpProj");
  await fetched(p);
  p.write("AIDOCS/tools/lib/scan.mjs", `// ours\n${p.read("AIDOCS/tools/lib/scan.mjs")}`);
  p.registry((index) => { index.customizations = ["AIDOCS/tools/lib/scan.mjs"]; });
  assert.match(await upgrade(p, 20), /a script can't be kept back/);
  p.registry((index) => { index.customizations = []; });
  p.write(".claude/skills/321-Update/SKILL.md", "ours");
  const outside = join(p.root, "..", "elsewhere");
  renameSync(p.at(".claude/skills"), outside);
  symlinkSync(outside, p.at(".claude/skills"), "junction");
  assert.match(await upgrade(p, 20), /\.claude\/skills\/321\S* leads out of the project through a link/);
  assert.equal(readFileSync(join(outside, "321-Update/SKILL.md"), "utf8"), "ours");
  assert.ok(!existsSync(p.at("TEMP/engine-backup-pre-upgrade")), "stopped before the first write");
});

test("INSTALL loses what 321 put there, and keeps the rest", async () => {
  const p = await project("UpProj");
  p.write("INSTALL/our-runbook.md", "ours");
  assert.match((await p.engine("graduate")).out, /it stays/);
  assert.deepEqual(readdirSync(p.at("INSTALL")), ["our-runbook.md"]);
  p.write("INSTALL/setup.md", "how we set up");
  await fetched(p);
  await upgrade(p);
  assert.deepEqual(readdirSync(p.at("INSTALL")).sort(), ["our-runbook.md", "setup.md"]);
  renameSync(p.at("INSTALL"), p.at("elsewhere"));
  symlinkSync(p.at("elsewhere"), p.at("INSTALL"), "junction");
  assert.equal((await p.engine("graduate")).code, 0);
  assert.equal(p.read("elsewhere/setup.md"), "how we set up");
});

test("init stays away from what it would replace or delete later", async () => {
  const p = await project("UpProj");
  const refused = async (folder, what) => {
    const { code, out } = await p.engine("init", p.at(folder), "--name", "Other", "--force");
    assert.equal(code, 5, out);
    assert.match(out, what);
  };
  p.write("own-guide/INSTALL/setup.md", "how we set up");
  await refused("own-guide", /needs INSTALL\/setup\.md and INSTALL\/engine for itself/);
  p.write("own-engine/INSTALL/engine/local.md", "ours");
  await refused("own-engine", /Move it first/);
  p.write("lost-registry/AIDOCS/Other_SESSION.md", "our notes");
  await refused("lost-registry", /AIDOCS\/_index\.json is gone/);
  assert.equal(p.read("lost-registry/AIDOCS/Other_SESSION.md"), "our notes");
});

test("going public changes nothing when git won't let go of a staged edit", async () => {
  const p = await project("UpProj", { git: true });
  const before = p.read(".gitignore");
  p.write(NOTE, `${p.read(NOTE)}staged\n`);
  p.git("add", NOTE);
  p.write(NOTE, `${p.read(NOTE)}and edited again\n`);
  const { code, out } = await p.engine("privacy", "--set", "public");
  assert.equal(code, 20, out);
  assert.match(out, /nothing changed/);
  assert.equal(p.read(".gitignore"), before);
  assert.equal(JSON.parse(p.read("AIDOCS/_index.json")).privacy, "private");
  p.git("add", NOTE);
  const config = p.read(".git/config");
  p.write(".git/config", "[broken");
  assert.equal((await p.engine("privacy", "--set", "public")).code, 20, "a git that can't answer is no yes");
  p.write(".git/config", config);
  chmodSync(p.at(".gitignore"), 0o444);
  assert.notEqual((await p.engine("privacy", "--set", "public")).code, 0);
  chmodSync(p.at(".gitignore"), 0o644);
  assert.equal(JSON.parse(p.read("AIDOCS/_index.json")).privacy, "private");
  assert.match(p.git("ls-files", NOTE), /MEMORY/);
  assert.equal((await p.engine("privacy", "--set", "public")).code, 0);
  assert.equal(p.git("ls-files", NOTE), "");
  assert.match(p.read(NOTE), /and edited again/);
});

test("two reports filed under one name are both kept", async () => {
  const p = await project("UpProj");
  p.registry((index) => { index.privacy = "full"; });
  for (const text of ["the first", "the second"]) {
    p.write("REVIEW/20260101-0000_Some_REVIEW.md", text);
    assert.equal((await p.engine("review", "--done", "20260101-0000_Some_REVIEW.md")).code, 0);
  }
  assert.deepEqual(readdirSync(p.at("REVIEW/DONE")).map((f) => p.read(`REVIEW/DONE/${f}`)).sort(), ["the first", "the second"]);
});
