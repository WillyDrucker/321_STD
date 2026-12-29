// privacy.test.mjs - the public gate: what it keeps off git, how it goes in and out, and that the
// project's own lines around it are never touched.

import assert from "node:assert/strict";
import { chmodSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { whoSees } from "../setup/privacy.mjs";
import { done, IN_ORDER, newer, project, REGISTRY, RULES } from "./lib/project.mjs";

const END = "# Privacy gate - END\n";
// What a host tells someone who may clone.
const OPEN = "application/x-git-upload-pack-advertisement";

test("whether everyone can see a repository is asked without a sign-in, and only of the hosts it's pushed to", async (t) => {
  const p = await project("Seen", { git: true });
  const asked = [];
  let answer = () => new Response("", { headers: { "content-type": OPEN } });
  t.mock.method(globalThis, "fetch", async (url) => { asked.push(url.replace("/info/refs?service=git-upload-pack", "")); return answer(url); });
  const sees = (address) => { p.git("remote", "set-url", "copy", address); return whoSees(p.root); };
  assert.equal(await whoSees(p.root), "unhosted");
  p.git("remote", "add", "copy", p.base);
  for (const folder of [p.base, "../copy.git", "C:/copies/r.git", "D:\\copies\\r.git", "\\\\nas\\r.git", "file:///srv/r.git"]) assert.equal(await sees(folder), "unhosted", folder);
  assert.deepEqual(asked, []);
  for (const [address, at] of [
    ["https://github.com/o/r.git", "https://github.com/o/r.git"],
    ["https://name:secret@github.com/o/r.git", "https://github.com/o/r.git"],
    ["git@github.com:o/r.git", "https://github.com/o/r.git"],
    ["github.com:o/r.git", "https://github.com/o/r.git"],
    ["ssh://git@github.com:22/o/r.git", "https://github.com/o/r.git"],
    ["https://git.example.org:8443/o/r.git", "https://git.example.org:8443/o/r.git"],
    ["http://pi.example.org:3000/o/r.git", "http://pi.example.org:3000/o/r.git"],
  ]) {
    assert.equal(await sees(address), "public", address);
    assert.deepEqual(asked.splice(0), [at], address);
  }
  assert.equal(await whoSees(p.at("packages/later")), "public", "a folder that isn't there yet");
  const says = (status, type = "text/plain") => () => new Response("", { status, headers: { "content-type": type } });
  const silent = () => { throw new TypeError("offline"); };
  // Another service can sit on the same name and know nothing of the repository, so not found says nothing.
  for (const [reply, seen] of [[says(401), "private"], [says(403), "private"], [says(404), null], [says(200, "text/html"), null], [says(503), null], [silent, null]]) {
    answer = reply;
    assert.equal(await whoSees(p.root), seen);
  }
  // Each place it's pushed to counts, whatever the remotes are called, and the most open one decides.
  answer = (url) => (url.includes("github.com") ? says(200, OPEN) : url.includes("codeberg.org") ? says(401) : silent)();
  p.git("remote", "add", "second", "https://codeberg.org/o/r.git");
  assert.equal(await sees("https://codeberg.org/o/other.git"), "private");
  assert.equal(await sees("work:o/r.git"), null, "a short name from this PC's SSH settings");
  assert.equal(await sees("https://github.com/o/r.git"), "public");
  p.git("remote", "set-url", "copy", "https://codeberg.org/o/other.git");
  p.git("remote", "set-url", "--push", "second", "https://github.com/o/r.git");
  assert.equal(await whoSees(p.root), "public", "an address of its own for pushing");
  p.write(".git/config", "[broken");
  assert.equal(await whoSees(p.root), null, "a repository that git won't read");
});

test("a new project is what its repository is, unless the line says otherwise", async () => {
  const p = await project("Base");
  const install = async (name, reply, ...args) => {
    const root = join(p.base, name);
    p.git("init", "-q", root);
    p.git("-C", root, "remote", "add", "origin", "https://github.com/o/r.git");
    p.env.NODE_OPTIONS = `--import=data:text/javascript,${encodeURIComponent(`globalThis.fetch=async()=>${reply}`)}`;
    const out = await done(p.setupAt(root, ...args));
    return { out, gated: p.read(`../${name}/.gitignore`).includes(END), privacy: JSON.parse(p.read(`../${name}/${REGISTRY}`)).privacy };
  };
  const open = `new Response("",{headers:{"content-type":"${OPEN}"}})`;
  const [shown, hidden, unsure] = [await install("Shown", open), await install("Hidden", open, "--private"), await install("Unsure", "{throw new TypeError()}")];
  assert.match(shown.out, /^321_STD: Shown, a public project, at /);
  assert.deepEqual([shown.gated, shown.privacy], [true, "public"]);
  assert.deepEqual([hidden.gated, hidden.privacy], [false, "private"]);
  assert.match(unsure.out, /^321_STD: Unsure, kept off git for now, at [^\n]*\n {2}couldn't see whether everyone can see the repository, so git leaves the notes and the rules out\./);
  assert.ok(![shown.out, hidden.out].some((out) => /couldn't see|on no host/.test(out)));
  assert.match(p.installed, /^321_STD: Base, private, at [^\n]*\n {2}the repository is on no host yet, so git can take the notes and the rules\. [^\n]*--public before the first commit\n/);
});

test("a private project keeps its notes and rules in git, and scratch, keys and this PC's files out", async () => {
  const p = await project("Private", { git: true });
  const ignored = (rel) => { try { p.git("check-ignore", "-q", "--no-index", rel); return true; } catch { return false; } };
  for (const rel of ["AIDOCS/Private_SESSION.md", `${RULES}/CODE.md`, "AIDOCS/ENV/Private_ENV_DEV.md", "WDDOCS/DESIGN.md", ".vscode/tasks.json"]) assert.ok(!ignored(rel), rel);
  for (const rel of ["TEMP/x.txt", "AIDOCS/ENV/Private_ENV_CODE.md", "AIDOCS/ENV/site.key", "AIDOCS/tools/state.json", "WDDOCS/RELEASES/x.md", "WDDOCS/SESSION_HANDOFF.md", ".env", ".mcp.json", ".vscode/settings.json"]) assert.ok(ignored(rel), rel);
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
  assert.equal(await done(p.engine("doctor")), IN_ORDER);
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
  assert.match(await done(p.setup("--public", "--dry-run")), /^321_STD: Flips would be public\. A dry run, so nothing changed\n {2}git would stop tracking \d\d files, which stay on this PC\n {2}earlier commits still have them, [^\n]*\n {2}the project's own rules are among them [^\n]*\n321_STD: Flips is up to date, at \S+\n$/);
  assert.deepEqual(p.all(), all);
  const out = await done(p.setup("--public"));
  assert.match(out, /^321_STD: Flips is public now\. [^\n]*\n {2}git stopped tracking \d\d files, which stay on this PC\n {2}earlier commits still have them, [^\n]*\n {2}a branch that still has them, [^\n]* copy them out of the project\. [^\n]*\n {2}the project's own rules are among them \(\.claude\/rules\/OURS\.md\)[^\n]*\n321_STD: Flips is up to date, [^\n]*\ndoctor: everything is in order\.\n$/);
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

test("the command --public gives names every file that's leaving git, after a commit too", async () => {
  const p = await project("Leaving", { git: true });
  const main = p.git("branch", "--show-current").trim();
  p.git("switch", "-q", "-c", "work");
  const [, command] = (await done(p.setup("--public"))).match(/`git (diff [^`]*) main`/);
  const leaving = () => p.git(...command.split(" "), main).trim().split("\n");
  const named = leaving();
  assert.ok(named.includes("AIDOCS/Leaving_SESSION.md") && named.every((rel) => p.has(rel)));
  p.commit();
  assert.deepEqual(leaving(), named);
});

test("one run brings a project up to date and changes its setting", async () => {
  const p = await project("Both");
  const out = await done(p.from(newer((next) => next.write(`${RULES}/CODE.md`, "# New\n")), "--public"));
  assert.match(out, /^321_STD: Both is public now\. [^\n]*\n321_STD: Both, \S+ -> 9\.9\.9\n {2}new or changed: CODE\.md\n[^\n]*\n?doctor: everything is in order\.\n$/);
  const { privacy, engine } = p.index();
  p.commit("the first one");
  assert.deepEqual([privacy, engine.version, p.git("ls-files", ".claude/rules")], ["public", "9.9.9", ""]);
});

test("a change of setting that broke off is finished by running it again", async () => {
  for (const [set, args] of [["public", []], ["private", ["--public"]]]) {
    const p = await project(`Halfway-${set}`, { git: true, args });
    for (const readOnly of [REGISTRY, ".gitignore"]) {
      chmodSync(p.at(readOnly), 0o444);
      assert.equal((await p.setup(`--${set}`)).code, 20);
      chmodSync(p.at(readOnly), 0o644);
    }
    assert.match((await p.engine("doctor")).out, new RegExp(`321done.ai/std --${set}\``), "doctor knows which way it was going");
    assert.match(await done(p.setup(`--${set}`)), new RegExp(` is ${set} now\\. [\\s\\S]*everything is in order`));
    assert.equal(p.git("ls-files", "AIDOCS/*.md"), "", "git has no note, and takes one again only when it's added");
  }
});

test("a .gitignore in another encoding is never rewritten", async () => {
  const p = await project("Encoded", { git: true });
  for (const bytes of [Buffer.from("caf\xe9/\n", "latin1"), Buffer.from("notes/\n", "utf16le")]) {
    writeFileSync(p.at(".gitignore"), bytes);
    const before = p.read(REGISTRY);
    for (const args of [["--public"], ["--local"]]) {
      const { code, out } = await p.setup(...args);
      assert.equal(code, 20, out);
      assert.match(out, /\.gitignore isn't UTF-8 text, so git can't read it\. Save it as UTF-8 first/);
    }
    assert.deepEqual([readFileSync(p.at(".gitignore")).equals(bytes), p.read(REGISTRY)], [true, before]);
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
  assert.match(out, /^321_STD: git won't stop tracking the notes\. Settle what it names, then run this again\.\n[\s\S]*Refused_IDEAS\.md/);
  assert.deepEqual(state(), before);
});

test("doctor stops a public project without the gate, and only warns a private one that has it", async () => {
  const p = await project("Drift", { git: true });
  p.registry((index) => { index.privacy = "public"; });
  const open = await p.engine("doctor");
  assert.equal(open.code, 20);
  assert.match(open.out, /error: \[Privacy gate\] the project is public, .*321done\.ai\/std --public`/);
  await done(p.setup("--public"));
  p.registry((index) => { index.privacy = "private"; });
  assert.match(await done(p.engine("doctor")), /warning: \[Privacy drift\] the project is private, .*321done\.ai\/std --private`/);
  await done(p.setup("--private"));
  assert.equal(await done(p.engine("doctor")), IN_ORDER);
  p.remove(".gitignore");
  for (const unsaid of [undefined, "Public"]) {
    p.registry((index) => { index.privacy = unsaid; });
    const { code, out } = await p.engine("doctor");
    assert.equal(code, 20);
    assert.match(out, /^error: \[Privacy gate\] AIDOCS\/_index\.json has to say whether the project is public, private or local\. Run `[^`]*321done\.ai\/std` with --public, --private or --local\n/);
  }
  p.registry((index) => { index.privacy = "private"; });
  for (const lose of [() => {}, () => p.write(".gitignore", ""), () => p.write(".gitignore", "\n \n")]) {
    lose();
    assert.match((await p.engine("doctor")).out, /error: \[Privacy gate\] \.gitignore is missing or empty, .*321done\.ai\/std --private`/);
    assert.match(await done(p.setup("--private")), /everything is in order/);
  }
});

test("an install adds the gate to a .gitignore that's there, and an update brings an older gate up to date", async () => {
  const p = await project("Gate", { args: ["--public"], existing: { ".gitignore": "ours/\r\n" } });
  assert.match(p.installed, /\.gitignore: added the lines it lacked/);
  const whole = p.read(".gitignore");
  assert.match(whole, /^# What 321_STD keeps on this PC\r\nTEMP\/\r\n[\s\S]*\r\n\r\nours\/\r\n\r\n# Privacy gate \(public\) - BEGIN[^\n]*\r\n[\s\S]*# Privacy gate - END\r\n$/);
  assert.doesNotMatch(whole, /[^\r]\n/);
  // The first line as an older version wrote it.
  const older = whole.replace(/(# Privacy gate \(public\) - BEGIN)[^\r]*/, "$1. Managed by `engine.mjs privacy`. Do not edit between the markers.").replace("AIDOCS/*\r\n", "AIDOCS/*_SESSION.md\r\n");
  p.write(".gitignore", `before/\r\n${older}after/\r\n`);
  assert.match(await done(p.setup("--dry-run")), /\.gitignore: the lines it lacked, for what stays off git/);
  assert.match(p.read(".gitignore"), /_SESSION\.md/);
  await done(p.setup());
  assert.equal(p.read(".gitignore"), `before/\r\n${whole}after/\r\n`);
  assert.match(await done(p.setup()), /is up to date/);
});

// Which of these git would take.
const taken = (p, ...rels) => rels.filter((rel) => { try { p.git("check-ignore", "-q", "--no-index", rel); return false; } catch { return true; } });

test("the lines an install adds keep more off git, and what the project itself opened or closed stays that way", async () => {
  // The mark some editors put first belongs to the line behind it, so it has to stay the first thing there is.
  const p = await project("Closed", { args: ["--private"], existing: { ".gitignore": "\uFEFFours/\n*.sample\n.env.staging.example\n!.env.shared\n" } });
  p.git("init", "-q");
  assert.deepEqual(taken(p, "ours/x", "data.sample", ".env.sample", ".env.staging.example", ".env.backup", ".env.counterexample", ".env.my-template"), []);
  const open = [".env.shared", ".env.example", ".env.production.example", "web/.env.template"];
  assert.deepEqual(taken(p, ...open), open);
});

test("what a project keeps off git its own way gets no second line", async () => {
  const p = await project("Base");
  const root = join(p.base, "Own");
  p.git("init", "-q", root);
  const own = "TEMP/\n/WDDOCS/RELEASES/*\n!/WDDOCS/RELEASES/.gitkeep\n.env*\n*.key\n/.dev.vars*\n";
  p.write("../Own/.gitignore", own);
  // What this PC ignores everywhere, another one with the same project may not.
  p.write("../ignore", ".mcp.json\n");
  p.git("config", "--global", "core.excludesFile", join(p.base, "ignore"));
  await done(p.setupAt(root));
  const [, ...added] = p.read("../Own/.gitignore").replace(`\n${own}`, "").trimEnd().split("\n");
  assert.deepEqual(added.filter((line) => !line.startsWith("AIDOCS/")), ["/WDDOCS/SESSION_HANDOFF*.md", ".dev.vars", ".dev.vars.*", "!.dev.vars.example", ".mcp.json", "**/.claude/settings.local.json"]);
  assert.ok(!added.includes("AIDOCS/ENV/**/*.key") && added.includes("AIDOCS/ENV/**/*.pem"));
  // The project opens this one again itself, so no update tries to close it once more.
  p.write("../Own/.gitignore", `${p.read("../Own/.gitignore")}!.mcp.json\n`);
  assert.match(await done(p.setupAt(root)), /^321_STD: Own is up to date, /);
});

test("an update adds the lines that came since, and the project's own still have the last word", async () => {
  // One that began with 321_STD's .gitignore, and one that had its own.
  for (const existing of [{}, { ".gitignore": "ours/\n" }]) {
    const p = await project("Since", { git: true, existing });
    const since = [".env.*", "!.env.example", "!.env.*.example", "**/.claude/settings.local.json"];
    const then = p.read(".gitignore").split("\n").filter((line) => !since.includes(line)).join("\n");
    p.write(".gitignore", `${then}\n!.env.shared\n`);
    assert.match(await done(p.setup("--dry-run")), /\n {2}\.gitignore: the lines it lacked, for what stays off git\n/);
    await done(p.setup());
    const lines = p.read(".gitignore").split("\n");
    for (const line of since) assert.equal(lines.filter((one) => one === line).length, 1, line);
    assert.equal(lines.filter((line) => line.startsWith("# What 321_STD keeps")).length, 1, "with the ones that came before them");
    assert.deepEqual(taken(p, ".env.shared", ".env.example", ".env.production", "web/.claude/settings.local.json"), [".env.shared", ".env.example"]);
    assert.match(await done(p.setup()), /is up to date/);
  }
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
