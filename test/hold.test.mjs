// hold.test.mjs - the states an audit keeps: whole, without a trace in what's staged or committed, and gone only
// once nothing gets lost with them.

import assert from "node:assert/strict";
import { test } from "node:test";

import { project } from "./lib/project.mjs";

const states = (p) => p.git("for-each-ref", "--format=%(refname)", "refs/audit").split("\n").filter(Boolean);
const said = async (p, ...words) => { const { code, out } = await p.engine("hold", ...words); return [code, out]; };

test("each state is whole, stages and commits nothing, and has a patch that leads back to the one before", async () => {
  const p = await project("Held", { git: true });
  // As on Windows, where git changes the line ends of what it hands out.
  p.git("config", "core.autocrlf", "true");
  p.write("kept.txt", "one\r\ntwo\r\n");
  p.write("gone.txt", "soon\r\n");
  p.commit();
  p.write("new.txt", "in no commit yet\r\n");
  p.write("TEMP/scratch.txt", "ignored\n");
  p.git("add", "new.txt");
  p.write("new.txt", "and changed since\r\n");
  const [status, head] = [p.git("status", "--porcelain"), p.git("rev-parse", "HEAD")];
  assert.deepEqual(await said(p, "start"), [0, "hold: 01-start is the project as it is now\n"]);
  assert.equal(p.git("show", "refs/audit/01-start:new.txt"), "and changed since\n");
  assert.doesNotMatch(p.git("ls-tree", "-r", "--name-only", "refs/audit/01-start"), /TEMP/);

  p.write("kept.txt", "one\r\nthree\r\n");
  p.write("pic.bin", "a\0b");
  p.remove("gone.txt");
  assert.deepEqual(await said(p, "texts"), [0, "hold: 02-texts is the project as it is now. Since 01-start: 3 files changed, 1 insertion(+), 2 deletions(-), in TEMP/DEV-AUDIT/02-texts.patch\n"]);
  p.git("apply", "-R", "TEMP/DEV-AUDIT/02-texts.patch");
  assert.deepEqual([p.read("kept.txt"), p.read("gone.txt"), p.has("pic.bin")], ["one\r\ntwo\r\n", "soon\r\n", false]);
  assert.deepEqual([p.git("status", "--porcelain"), p.git("rev-parse", "HEAD")], [status, head]);
  assert.deepEqual(await said(p, "texts"), [0, "hold: 03-texts is the project as it is now. Since 02-texts: 3 files changed, 2 insertions(+), 1 deletion(-), in TEMP/DEV-AUDIT/03-texts.patch\n"]);
  assert.deepEqual(await said(p, "same"), [0, "hold: 04-same is the project as it is now. Nothing changed since 03-texts\n"]);
  assert.match((await said(p))[1], /^hold: 01-start, 02-texts, 03-texts, 04-same\n/);
});

test("the states stay while the first one has something that's in no commit", async () => {
  const p = await project("Released", { git: true });
  assert.deepEqual(await said(p), [0, "hold: there's no state yet\n"]);
  p.write("mine.txt", "made before the audit\n");
  p.write("AGENTS.md", `${p.read("AGENTS.md")}mine too\n`);
  await said(p, "start");
  p.remove("mine.txt");
  p.commit("the audit");
  await said(p, "after");
  const [code, out] = await said(p, "end");
  assert.equal(code, 1);
  assert.match(out, /^hold: no commit has mine\.txt as it is in 01-start, so nothing was taken away\. /);
  assert.equal(states(p).length, 2);
  // It says how, and that's enough.
  p.git("branch", "before-audit", p.git("commit-tree", "refs/audit/01-start", "-p", "HEAD", "-m", "Before the audit").trim());
  assert.match(out, /git commit-tree refs\/audit\/01-start -p HEAD -m /);
  assert.deepEqual(await said(p, "end"), [0, "hold: 2 states are gone. Their patches stay in TEMP/DEV-AUDIT\n"]);
  assert.deepEqual(states(p), []);
});

test("without a repository there's nothing to hold a state in, and a name has no spaces", async () => {
  const p = await project("Bare", { existing: { "ours.txt": "ours\n" } });
  const [code, out] = await said(p, "start");
  assert.equal(code, 1);
  assert.match(out, /^hold: this project has no repository/);
  assert.match((await said(p, "two words"))[1], /^hold takes a name without spaces or signs, or end, so nothing ran: two words/);
});
