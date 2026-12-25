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
  assert.match(await done(p.engine("privacy")), /^privacy: private\. Git tracks the notes, the rules and WDDOCS\.\n$/);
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

test("privacy --set flips the gate, takes what's private now out of git, and keeps the project's own lines", async () => {
  const p = await project("Flips", { git: true });
  p.write(".gitignore", `${p.read(".gitignore")}\nours/\n`);
  const before = p.read(".gitignore");
  p.write(".claude/rules/OURS.md", "# Ours\n");
  p.commit();
  const out = await done(p.engine("privacy", "--set", "public"));
  assert.match(out, /^privacy: set to public\. [^\n]*\n {2}git no longer tracks the project's own rules \(\.claude\/rules\/OURS\.md\)/);
  assert.equal(p.git("ls-files", ".claude/rules", "AIDOCS/*.md"), "");
  assert.ok(p.has(".claude/rules/OURS.md") && p.read(".gitignore").startsWith(before.trimEnd()));
  assert.equal(p.index().privacy, "public");
  assert.equal(await done(p.engine("doctor")), ORDER);
  await done(p.engine("privacy", "--set", "private"));
  assert.equal(p.read(".gitignore"), before);
  assert.equal((await p.engine("privacy", "--set", "full")).code, 5);
});

test("a change of setting that fails changes nothing, or leaves doctor to say how it goes on", async () => {
  for (const [was, args] of [["private", []], ["public", ["--public"]]]) {
    const p = await project(`Halfway-${was}`, { git: true, args });
    const set = was === "public" ? "private" : "public";
    const [before, tracked] = [p.all(), p.git("ls-files")];
    chmodSync(p.at(REGISTRY), 0o444);
    assert.equal((await p.engine("privacy", "--set", set)).code, 99);
    chmodSync(p.at(REGISTRY), 0o644);
    assert.deepEqual([p.all(), p.git("ls-files")], [before, tracked]);
    chmodSync(p.at(".gitignore"), 0o444);
    assert.equal((await p.engine("privacy", "--set", set)).code, 99);
    chmodSync(p.at(".gitignore"), 0o644);
    assert.match((await p.engine("doctor")).out, new RegExp(`privacy --set ${set}`));
  }
});

test("doctor stops a public project without the gate, and only warns a private one that has it", async () => {
  const p = await project("Drift", { git: true });
  p.registry((index) => { index.privacy = "public"; });
  const open = await p.engine("doctor");
  assert.equal(open.code, 20);
  assert.match(open.out, /error: \[Privacy gate\] the project is public, .* privacy --set public/);
  await done(p.engine("privacy", "--set", "public"));
  p.registry((index) => { index.privacy = "private"; });
  assert.match(await done(p.engine("doctor")), /warning: \[Privacy drift\] the project is private, .* privacy --set private/);
  p.remove(".gitignore");
  assert.match((await p.engine("doctor")).out, /error: \[Privacy gate\] there's no \.gitignore/);
});

test("an install adds the gate to a .gitignore that's there, and an update brings an older gate up to date", async () => {
  const p = await project("Gate", { args: ["--public"], existing: { ".gitignore": "ours/\r\n" } });
  assert.match(p.installed, /\.gitignore: added the lines that keep the notes off git/);
  const whole = p.read(".gitignore");
  assert.match(whole, /^ours\/\r\n\r\n# Privacy gate \(public\) - BEGIN[^\n]*\r\n[\s\S]*# Privacy gate - END\r\n$/);
  assert.doesNotMatch(whole, /[^\r]\n/);
  p.write(".gitignore", `before/\r\n${whole.replace("AIDOCS/*\r\n", "AIDOCS/*_SESSION.md\r\n")}after/\r\n`);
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
    for (const running of [() => p.engine("privacy", "--set", "private"), () => p.engine("privacy", "--set", "public"), () => p.from(std)]) {
      const { code, out } = await running();
      assert.notEqual(code, 0);
      assert.match(out, /the public gate in \.gitignore needs its first line and its last line, "# Privacy gate - END", once each/);
      assert.deepEqual(p.all(), before);
    }
  }
});
