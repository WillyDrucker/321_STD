// lock.test.mjs - what keeps a local project on this PC: that no push to the internet gets past it, how it
// goes on and off, and that it touches nothing of anyone else's.

import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { done, IN_ORDER, newer, project, REGISTRY } from "./lib/project.mjs";

const NEVER = "never-leaves-this-pc";
// Where git would push to, asked without going there.
function pushesTo(p, address) {
  p.git("remote", "add", "try", address);
  try { return p.git("remote", "get-url", "--push", "try").trim(); } finally { p.git("remote", "remove", "try"); }
}
// Whether the hook lets an address through. Without a hook, git does.
function passesHook(p, address) {
  try { p.git("hook", "run", "--ignore-missing", "pre-push", "--", "origin", address); return true; } catch (e) {
    assert.match(e.stderr, /^This project never leaves this PC, so nothing was pushed\./m);
    return false;
  }
}
const isLocked = (p) => [pushesTo(p, "https://a.b/c").startsWith(NEVER), !passesHook(p, "https://a.b/c")];

test("a local project commits everything, and git refuses every push but one to a folder or a drive", async () => {
  const p = await project("Stays", { git: true });
  p.git("init", "-q", "--bare", "../copy.git");
  assert.match(await done(p.setup("--local", "--dry-run")), /^321_STD: Stays would be local\. A dry run, so nothing changed\n/);
  assert.deepEqual([p.index().privacy, isLocked(p)], ["private", [false, false]]);
  assert.match(await done(p.setup("--local")), /^321_STD: Stays is local now\. [^\n]*\n321_STD: Stays, \S+\n {2}git: the lock on every push to the internet\ndoctor: everything is in order\.\n$/);
  assert.equal(p.index().privacy, "local");
  assert.match(p.git("ls-files", "AIDOCS"), /Stays_SESSION\.md/);
  for (const address of ["https://github.com/o/r.git", "git@github.com:o/r.git", "ssh://git@github.com/o/r.git"]) assert.ok(pushesTo(p, address).startsWith(NEVER), address);
  const open = ["../copy.git", "/mnt/copy", "D:\\copy", "E:/copy.git", "\\\\nas\\copy"];
  assert.deepEqual(["host:o/r.git", "me@host:r", "https://a.b/c", ...open].filter((address) => passesHook(p, address)), open);
  p.git("push", "-q", "../copy.git", "HEAD:refs/heads/main");
  assert.match(await done(p.setup("--local")), /^321_STD: Stays is local already\. /);
  assert.match(await done(p.setup("--private")), /^321_STD: Stays is private now\. /);
  assert.deepEqual([p.has(".git/hooks/pre-push"), isLocked(p)], [false, [false, false]]);
});

test("doctor sees half a lock, and an update completes it", async () => {
  const p = await project("Half", { git: true, args: ["--local"] });
  const hook = p.read(".git/hooks/pre-push");
  const halves = [
    () => p.remove(".git/hooks/pre-push"),
    () => p.git("config", "--local", "--unset", `url.${NEVER}://.pushInsteadOf`, "^git@$"),
  ];
  for (const lose of halves) {
    lose();
    const { code, out } = await p.engine("doctor");
    assert.equal(code, 20);
    assert.match(out, /error: \[Privacy gate\] the project never leaves this PC, and git would push it\. .*321done\.ai\/std --local`/);
    assert.match(await done(p.setup()), /\n {2}git: the lock on every push to the internet\ndoctor: everything is in order\.\n$/);
    assert.deepEqual(isLocked(p), [true, true]);
  }
  // A line of the project's own in the hook is no damage, and it outlives the lock.
  p.write(".git/hooks/pre-push", `${hook}echo ours\n`);
  assert.equal(await done(p.engine("doctor")), IN_ORDER);
  await done(p.setup("--private"));
  assert.equal(p.read(".git/hooks/pre-push"), "#!/bin/sh\necho ours\n");
});

test("a new project can be local from the start, and one without a repository gets its lock once it has one", async () => {
  const p = await project("Fresh", { args: ["--local"] });
  assert.match(p.installed, /^321_STD: Fresh, a project that never leaves this PC, at /);
  assert.equal(p.index().privacy, "local");
  assert.deepEqual(isLocked(p), [true, true]);
  const q = await project("Later", { args: ["--local"], existing: { "ours.txt": "ours\n" } });
  assert.match(q.installed, /\n {2}there's no repository yet, so nothing is locked\. Run this again with --local once there is one\n/);
  assert.equal(await done(q.engine("doctor")), IN_ORDER);
  q.git("init", "-q");
  assert.equal((await q.engine("doctor")).code, 20);
  await done(q.setup());
  assert.deepEqual(isLocked(q), [true, true]);
});

test("the lock stops before a change where it would touch something else, and no update takes one away", async () => {
  const p = await project("Hooked", { git: true });
  const stops = async (folder, why) => {
    const before = [p.all(), p.read(".git/config")];
    const { code, out } = await p.setupAt(folder, "--local");
    assert.equal(code, 20, out);
    assert.match(out, why);
    assert.deepEqual([p.all(), p.read(".git/config")], before);
  };
  // Whatever it is, somebody put it there.
  for (const hook of ["#!/bin/sh\necho ours\n", `#!/bin/sh\n${"# long\n".repeat(20_000)}`, "\0\0", "#!/bin/sh\n# This project stays on this PC.\necho ours\n"]) {
    p.write(".git/hooks/pre-push", hook);
    await stops(p.root, /there's a pre-push hook already/);
    assert.equal(p.read(".git/hooks/pre-push"), hook);
  }
  p.remove(".git/hooks/pre-push");
  // A folder of a larger repository, there or not yet, which the lock would hold as well.
  mkdirSync(p.at("inner"));
  for (const inner of ["inner", "later/inner"]) await stops(p.at(inner), /is a folder of a larger repository/);
  p.remove("inner");
  // Hooks that every project of this PC shares.
  for (const shared of [join(p.base, "hooks"), "../hooks"]) {
    p.git("config", "--global", "core.hooksPath", shared);
    for (const folder of [p.root, join(p.base, "New")]) await stops(folder, /git takes the hooks of this project from .*hooks, which others can share/);
    assert.deepEqual([existsSync(join(p.base, "hooks")), existsSync(join(p.base, "New"))], [false, false]);
  }
  p.git("config", "--global", "--unset", "core.hooksPath");
  // One from elsewhere, in a project that doesn't say it's local.
  p.git("config", "--local", `url.${NEVER}://.pushInsteadOf`, "https://");
  await done(p.from(newer()));
  await done(p.setup("--private"));
  assert.deepEqual(isLocked(p), [true, false]);
  // Once the project does, it's this one's to take away.
  await done(p.setup("--local"));
  await done(p.setup("--private"));
  assert.deepEqual(isLocked(p), [false, false]);
});

test("a local project that turns private or public keeps its lock until all else is done", async () => {
  for (const to of ["private", "public"]) {
    const p = await project(`Leaves-${to}`, { git: true, args: ["--local"] });
    chmodSync(p.at(REGISTRY), 0o444);
    assert.equal((await p.setup(`--${to}`)).code, 20);
    assert.deepEqual(isLocked(p), [true, true], to);
    chmodSync(p.at(REGISTRY), 0o644);
    assert.match(await done(p.setup(`--${to}`)), /everything is in order/);
    assert.deepEqual([p.index().privacy, isLocked(p)], [to, [false, false]]);
  }
  const q = await project("Bare", { args: ["--local"], existing: { "ours.txt": "ours\n" } });
  assert.match(await done(q.setup("--private")), /^321_STD: Bare is private now\. /, "without a repository there's nothing to unlock");
});
