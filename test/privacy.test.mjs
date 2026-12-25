// privacy.test.mjs - the public gate: what it keeps off git, how it goes in and out, and that the
// project's own lines around it are never touched.

import assert from "node:assert/strict";
import { chmodSync } from "node:fs";
import { test } from "node:test";

import { newer, project, REGISTRY, RULES } from "./lib/project.mjs";

const ORDER = "doctor: everything is in order.\n";
const done = async (running) => { const { code, out } = await running; assert.equal(code, 0, out); return out; };
const END = "# Privacy gate - END\n";

test("a private project keeps its notes and rules in git, and scratch, keys and this PC's files out", async () => {
  const p = await project("Private", { git: true });
  const ignored = (rel) => { try { p.git("check-ignore", "-q", "--no-index", rel); return true; } catch { return false; } };
  for (const rel of ["AIDOCS/Private_SESSION.md", `${RULES}/CODE.md`, "AIDOCS/ENV/Private_ENV_DEV.md", "WDDOCS/DESIGN.md"]) assert.ok(!ignored(rel), rel);
  for (const rel of ["TEMP/x.txt", "AIDOCS/ENV/Private_ENV_CODE.md", "AIDOCS/ENV/site.key", "AIDOCS/tools/state.json", "WDDOCS/RELEASES/x.md", "WDDOCS/SESSION_HANDOFF.md", ".env", ".mcp.json"]) assert.ok(ignored(rel), rel);
  assert.match(await done(p.setup("--private")), /^321_STD: Private is private already\. Git can take the notes, the rules and WDDOCS\. /);
});

test("a public project keeps the notes, the rules and the documents off git, and doctor finds one that got in", async () => {
  const p = await project("Public", { git: true, args: ["--public"] });
  p.write("WDDOCS/PLANS.md", "# Plans\n");
  p.write("AIDOCS/ENV/Public_ENV_DEV.md", "PORT=1\n");
  p.write("AIDOCS/Public_SESSION_ARCHIVE/20260101-0000_Public_SESSION.md", "old\n");
  p.write("AIDOCS/OURS.md", "# A document of our own\n");
  p.write("AIDOCS/Plans/launch.txt", "in March\n");
  p.commit();
  assert.equal(p.git("ls-files", ".claude/rules", "WDDOCS"), "");
  assert.match(p.git("ls-files", "AIDOCS"), /^AIDOCS\/_index\.json\n(AIDOCS\/tools\/\S+\.mjs\n)+$/, "the registry and the scripts, and no more");
  assert.match(p.git("ls-files", ".claude/skills"), /321-Update\/SKILL\.md/);
  assert.equal(await done(p.engine("doctor")), ORDER);
  const gated = [[`${RULES}/CODE.md`, "a shared rule"], ["AIDOCS/Public_IDEAS.md", "project knowledge"], ["AIDOCS/Plans/launch.txt", "project knowledge"], ["WDDOCS/PLANS.md", "a WDDOCS doc"], ["AIDOCS/ENV/Public_ENV_DEV.md", "project knowledge"]];
  p.git("add", "-f", ...gated.map(([rel]) => rel));
  const { code, out } = await p.engine("doctor");
  assert.equal(code, 20);
  for (const [rel, what] of gated) assert.ok(out.includes(`tracked ${what} "${rel}"`), rel);
  const tracked = async () => (await p.engine("doctor")).out.match(/tracked .*?"\S+"/g)?.length ?? 0;
  p.remove(gated[2][0]);
  assert.equal(await tracked(), gated.length, "a commit would still take a staged one that's gone from the disk");
  p.git("commit", "-q", "-m", "by mistake");
  assert.equal(await tracked(), gated.length - 1, "and the next one takes it out again");
});

test("--public takes what's private now out of git, --private opens it again, and the project's own lines stay", async () => {
  const p = await project("Flips", { git: true });
  p.write(".gitignore", `${p.read(".gitignore")}\nours/\n`);
  p.write(".claude/rules/OURS.md", "# Ours\n");
  p.commit();
  const [before, all] = [p.read(".gitignore"), p.all()];
  assert.match(await done(p.setup("--public", "--dry-run")), /^321_STD: Flips would be public\. A dry run, so nothing changed\n321_STD: Flips is up to date, at \S+\n$/);
  assert.deepEqual(p.all(), all);
  const out = await done(p.setup("--public"));
  assert.match(out, /^321_STD: Flips is public now\. [^\n]*\n {2}earlier commits still have them, [^\n]*\n {2}git no longer tracks the project's own rules \(\.claude\/rules\/OURS\.md\)[^\n]*\n321_STD: Flips is up to date, [^\n]*\ndoctor: everything is in order\.\n$/);
  assert.equal(p.git("ls-files", ".claude/rules", "AIDOCS/*.md"), "");
  assert.ok(p.has(".claude/rules/OURS.md") && p.read(".gitignore").startsWith(before.trimEnd()));
  assert.equal(p.index().privacy, "public");
  p.git("add", "-f", ".claude/rules/OURS.md");
  assert.match(await done(p.setup("--public")), /^321_STD: Flips is public already\. /);
  assert.match(p.git("ls-files", ".claude/rules"), /OURS/, "one that's meant for everyone stays in git");
  assert.match(await done(p.setup("--private")), /^321_STD: Flips is private now\. /);
  assert.equal(p.read(".gitignore"), before);
  assert.deepEqual(Object.keys(p.all()), Object.keys(all));
});

test("one run brings a project up to date and changes its setting", async () => {
  const p = await project("Both");
  const out = await done(p.from(newer((next) => next.write(`${RULES}/CODE.md`, "# New\n")), "--public"));
  assert.match(out, /^321_STD: Both is public now\. [^\n]*\n321_STD: Both, \S+ -> 9\.9\.9\n {2}new or changed: CODE\.md\n[^\n]*\n?doctor: everything is in order\.\n$/);
  const { privacy, engine } = p.index();
  p.commit("the first one");
  assert.deepEqual([privacy, engine.version, p.git("ls-files", ".claude/rules")], ["public", "9.9.9", ""]);
});

test("a change of setting that fails changes nothing, or leaves doctor to say how it goes on", async () => {
  for (const [was, args] of [["private", []], ["public", ["--public"]]]) {
    const p = await project(`Halfway-${was}`, { git: true, args });
    const set = was === "public" ? "private" : "public";
    const [before, tracked] = [p.all(), p.git("ls-files")];
    chmodSync(p.at(REGISTRY), 0o444);
    assert.equal((await p.setup(`--${set}`)).code, 20);
    chmodSync(p.at(REGISTRY), 0o644);
    assert.deepEqual([p.all(), p.git("ls-files")], [before, tracked]);
    chmodSync(p.at(".gitignore"), 0o444);
    assert.equal((await p.setup(`--${set}`)).code, 20);
    chmodSync(p.at(".gitignore"), 0o644);
    assert.match((await p.engine("doctor")).out, new RegExp(`321_STD --${set}\``));
    assert.match(await done(p.setup(`--${set}`)), new RegExp(` is ${set} now\\. [\\s\\S]*everything is in order`), "and running it again finishes it");
  }
});

test("when git won't let go of a note, the setting stays as it was", async () => {
  const p = await project("Refused", { git: true });
  // Staged, and changed again since, so the staged text is nowhere else.
  p.write("IDEAS", `${p.read("IDEAS")}\n- One.\n`);
  p.git("add", "AIDOCS");
  p.write("IDEAS", `${p.read("IDEAS")}- Two.\n`);
  const state = () => [p.all(), p.git("ls-files", "-s")];
  const before = state();
  const { code, out } = await p.setup("--public");
  assert.equal(code, 20);
  assert.match(out, /^321_STD: git won't stop tracking the notes, so nothing changed\. [\s\S]*Refused_IDEAS\.md/);
  assert.deepEqual(state(), before);
});

test("doctor stops a public project without the gate, and only warns a private one that has it", async () => {
  const p = await project("Drift", { git: true });
  p.registry((index) => { index.privacy = "public"; });
  const open = await p.engine("doctor");
  assert.equal(open.code, 20);
  assert.match(open.out, /error: \[Privacy gate\] the project is public, .*321_STD --public`/);
  await done(p.setup("--public"));
  p.registry((index) => { index.privacy = "private"; });
  assert.match(await done(p.engine("doctor")), /warning: \[Privacy drift\] the project is private, .*321_STD --private`/);
  await done(p.setup("--private"));
  assert.equal(await done(p.engine("doctor")), ORDER);
  p.remove(".gitignore");
  assert.match((await p.engine("doctor")).out, /error: \[Privacy gate\] there's no \.gitignore/);
});

test("an install adds the gate to a .gitignore that's there, and an update brings an older gate up to date", async () => {
  const p = await project("Gate", { args: ["--public"], existing: { ".gitignore": "ours/\r\n" } });
  assert.match(p.installed, /\.gitignore: added the lines that keep the notes off git/);
  const whole = p.read(".gitignore");
  assert.match(whole, /^ours\/\r\n\r\n# Privacy gate \(public\) - BEGIN[^\n]*\r\n[\s\S]*# Privacy gate - END\r\n$/);
  assert.doesNotMatch(whole, /[^\r]\n/);
  // The first line as 0.4.0 wrote it.
  const older = whole.replace(/(# Privacy gate \(public\) - BEGIN)[^\r]*/, "$1. Managed by `engine.mjs privacy`. Do not edit between the markers.").replace("AIDOCS/*\r\n", "AIDOCS/*_SESSION.md\r\n");
  p.write(".gitignore", `before/\r\n${older}after/\r\n`);
  assert.match(await done(p.setup("--dry-run")), /\.gitignore: the lines that keep the notes off git/);
  assert.match(p.read(".gitignore"), /_SESSION\.md/);
  await done(p.setup());
  assert.equal(p.read(".gitignore"), `before/\r\n${whole}after/\r\n`);
  assert.match(await done(p.setup()), /is up to date/);
});

test("a gate that lost a marker, or has one twice, stops everything before a change", async () => {
  const p = await project("Broken", { git: true, args: ["--public"] });
  const whole = p.read(".gitignore");
  const std = newer();
  for (const broken of [whole.replace(END, "private-drafts/\n"), whole.replace(END, `private-drafts/\n${whole}`), `${whole}${END}`]) {
    p.write(".gitignore", broken);
    const before = p.all();
    for (const running of [() => p.setup("--private"), () => p.setup("--public"), () => p.from(std)]) {
      const { code, out } = await running();
      assert.notEqual(code, 0);
      assert.match(out, /the public gate in \.gitignore needs its first line and its last line, "# Privacy gate - END", once each/);
      assert.deepEqual(p.all(), before);
    }
  }
});
