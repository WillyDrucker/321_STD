// exposure.test.mjs - the gate before a push: doctor reads what git tracks, what the next `add -A` would
// take and what waits to be pushed, never what .gitignore promises.

import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { test } from "node:test";

import { done, IN_ORDER, project } from "./lib/project.mjs";

const p = await project("Exposure", { git: true });
const doctor = async () => p.engine("doctor");
// Lays files, has git track them unless told otherwise, checks, and takes them away again.
async function laid(files, check, { tracked = true } = {}) {
  for (const [rel, text] of Object.entries(files)) p.write(rel, text);
  if (tracked) p.git("add", "-f", ...Object.keys(files));
  try { await check(await doctor()); } finally {
    p.git("reset", "-q", "--hard");
    for (const rel of Object.keys(files)) if (p.has(rel)) p.remove(rel);
  }
}
const finds = (what) => ({ code, out }) => { assert.match(out, what); assert.equal(code, 20, out); };
const passes = ({ code, out }) => { assert.equal(code, 0, out); assert.equal(out, IN_ORDER); };
// Put together here, so this file never trips the check itself.
const AWS = (letter) => `AKIA${letter.repeat(16)}`;

test("a secret in a file git tracks, or would take next, is an error with its file and line", async () => {
  passes(await doctor());
  await laid({ "NOTES.md": `The old deploy used ${AWS("Q")} for uploads.\n` }, finds(/"NOTES\.md" line 1 looks like an AWS access key/));
  await laid({ "deploy.sh": "export DB_PASSWORD=Pr0dS3cretValue99\n" }, finds(/"deploy\.sh" line 1 looks like a credential assignment/), { tracked: false });
  await laid({ "bare.sh": "TOKEN=Pr0dS3cretValue99\n" }, finds(/"bare\.sh" line 1 looks like a credential assignment/));
  await laid({ "KEYS.md": `OPENAI=sk-${"Ab9%".repeat(8).replaceAll("%", "")}\n` }, finds(/"KEYS\.md" line 1 looks like an API key/));
  await laid({ "pay.mjs": `pay("${["sk", "live", "Ab9".repeat(8)].join("_")}");\n` }, finds(/"pay\.mjs" line 1 looks like an API key/));
  await laid({ "quoted.sh": 'export DB_PASSWORD="Pr0dS3cretValue99"\n' }, finds(/"quoted\.sh" line 1 looks like/));
  await laid({ "sign.json": `{"name":"us","password":")Pr0d${"S3cret"}+"}\n` }, finds(/"sign\.json" line 1 looks like a credential assignment/));
  await laid({ "pair.md": `Like ${AWS("Q").slice(0, -7)}EXAMPLE, but ${AWS("Q")}.\n` }, finds(/"pair\.md" line 1 looks like an AWS access key/));
  await laid({ "dump.sql": `${"insert into days values (1);\n".repeat(50_000)}-- ${AWS("Q")}\n` }, finds(/"dump\.sql" line 50001 looks like an AWS access key/));
});

test("a secret that git still has is an error, whatever the file on disk says by now", async () => {
  p.write("our app.js", `one\ntwo\nconst key = "${AWS("Q")}";\n`);
  p.git("add", "our app.js");
  p.write("our app.js", "one\ntwo\n");
  finds(/^error: \[Exposure\] "our app\.js" line 3, as git still has it, looks like an AWS access key [^\n]*\ndoctor: 1 error, /)(await doctor());
  p.remove("our app.js");
  finds(/"our app\.js" line 3, as git still has it, looks like/)(await doctor());
  // The way Windows PowerShell saves a text, which git takes for a binary file.
  writeFileSync(p.at("our app.js"), "one\r\n", "utf16le");
  finds(/"our app\.js" line 3, as git still has it, looks like/)(await doctor());
  p.write("our app.js", `one\nconst key = "${AWS("Q")}";\n`);
  finds(/^error: \[Exposure\] "our app\.js" line 2 looks like an AWS access key [^\n]*\ndoctor: 1 error, /)(await doctor());
  p.git("reset", "-q", "--hard");
});

test("a commit no remote has yet counts, since a push sends what a later one took out again", async () => {
  const q = await project("Waiting", { git: true, args: ["--public"], existing: { "still here.md": "one\n" } });
  const brought = { "WDDOCS/PLAN B.pdf": "%PDF\0", "WDDOCS/none.md": "", "old/deploy key.md": `one\ntwo ${AWS("Q")}\n`, "still here.md": `${AWS("Z")}\n`, "vendor/theirs.txt": `${AWS("Y")}\n` };
  for (const [rel, text] of Object.entries(brought)) q.write(rel, text);
  q.registry((index) => { index.exposure = { skip_secret_scan: ["vendor/**"] }; });
  q.git("add", "-f", ...Object.keys(brought));
  q.git("commit", "-q", "-m", "by mistake");
  for (const rel of ["WDDOCS", "old", "vendor"]) q.remove(rel);
  q.commit("and out again");
  const found = async () => {
    const { code, out } = await q.engine("doctor");
    const errors = out.split("\n").filter((line) => line.startsWith("error")).map((line) => line.split(" - ")[0]).sort();
    assert.equal(code, errors.length > 0 ? 20 : 0, out);
    return errors;
  };
  assert.deepEqual(await found(), ['error: [Exposure] "still here.md" line 1 looks like an AWS access key'], "with no remote, nothing is on its way");
  q.git("init", "-q", "--bare", "../host.git");
  q.git("remote", "add", "origin", "../host.git");
  assert.deepEqual(await found(), [
    'error: [Exposure] "old/deploy key.md", in a commit no remote has yet, looks like an AWS access key',
    'error: [Exposure] "still here.md" line 1 looks like an AWS access key',
    'error: [Exposure] a commit no remote has yet has a WDDOCS doc "WDDOCS/PLAN B.pdf"',
    'error: [Exposure] a commit no remote has yet has a WDDOCS doc "WDDOCS/none.md"',
  ]);
  q.write("still here.md", "one\n");
  q.commit("the last one out");
  q.registry((index) => { index.privacy = "local"; });
  assert.deepEqual((await found()).filter((line) => line.includes("Exposure")), [], "a local project never pushes them");
  q.registry((index) => { index.privacy = "public"; });
  assert.equal((await found()).length, 4);
  q.git("reset", "-q", "--soft", "HEAD~3");
  q.commit("the two as one");
  assert.equal(await done(q.engine("doctor")), IN_ORDER);
  // What's still on the disk changes nothing about it, and neither does what's only gone from there.
  q.write("ours.txt", `${AWS("Q")}\n`);
  q.write("WDDOCS/PLAN.md", "# Plan\n");
  q.git("add", "-f", "ours.txt", "WDDOCS/PLAN.md");
  q.git("commit", "-q", "-m", "by mistake again");
  q.write(".gitignore", `${q.read(".gitignore")}\nours.txt\n`);
  q.git("rm", "-q", "--cached", "ours.txt");
  q.commit("off git");
  q.remove("WDDOCS/PLAN.md");
  assert.deepEqual(await found(), ['error: [Exposure] "ours.txt", in a commit no remote has yet, looks like an AWS access key', 'error: [Exposure] a commit no remote has yet has a WDDOCS doc "WDDOCS/PLAN.md"']);
});

test("a repository that git won't read is an error, never a clean result", async () => {
  const index = readFileSync(p.at(".git/index"));
  p.write(".git/index", "broken");
  try { finds(/error: \[Exposure\] git can't read this repository, so nothing in it was checked: \S+/)(await doctor()); } finally { writeFileSync(p.at(".git/index"), index); }
  passes(await doctor());
  const head = p.read(".git/HEAD");
  p.remove(".git/HEAD");
  try { finds(/error: \[Exposure\] git can't read this repository, so nothing in it was checked: \S+/)(await doctor()); } finally { p.write(".git/HEAD", head); }
  p.env.PATH = "";
  try { finds(/error: \[Exposure\] git can't read this repository, so nothing in it was checked: \S+/)(await doctor()); } finally { delete p.env.PATH; }
});

test("an example, a placeholder, a shell variable and a plain slug are no secrets", async () => {
  await laid({
    ".env.example": 'API_KEY="your-key-here"\n',
    ".env.scripts.example": "TOKEN=replace-me\n",
    "deploy.sh": "export DB_PASSWORD=changeme123\nPASSWORD=${PASSWORD}\nAKIAIOSFODNN7EXAMPLE is the documented sample key\n",
    "SLUGS.md": "the-desk-sync-landed-the-watcher-on-the-page-for-the-session\n",
    "settings.sh": "TOKENIZER=cl100k_base\nCOMPASS=release2026\nBYPASS_CACHE=v2-assets\n",
    // The quote after the name ends a text there, and what follows is code.
    "cut.py": "head = text[text.index('SECRET = '):text.index('def go')]\n",
    "ask.js": 'get("/me?access_token="+encodeURIComponent(mine)+"&all=1");\n',
  }, passes);
});

test("a file that git leaves out only because capitals don't count is named with the rule that takes it", async () => {
  const q = await project("Capitals", { git: true });
  q.git("config", "core.ignoreCase", "true");
  const ignore = q.read(".gitignore");
  q.write(".gitignore", `${ignore}\nDB/\n`);
  q.write("server/db/old.ts", "export const old = 1;\n");
  q.git("add", "-f", "server/db/old.ts");
  q.commit();
  assert.deepEqual(await q.engine("doctor"), { code: 0, out: IN_ORDER }, "nothing is left out yet");
  for (const rel of ["server/db/new.ts", "server/db/next.ts", "src/temp/kept.ts", "DB/site.sqlite", "TEMP/note.md"]) q.write(rel, `${rel}\n`);
  const { code, out } = await q.engine("doctor");
  assert.equal(code, 0, "it only warns");
  assert.match(out, /^warning: \[Left out of git\] DB\/ in \.gitignore, line \d+, also takes server\/db\/new\.ts and 1 more, [^\n]*\nwarning: \[Left out of git\] TEMP\/ in \.gitignore, line \d+, also takes src\/temp\/kept\.ts, [^\n]*\ndoctor: 0 errors, 2 warnings\.\n$/);
  q.write(".gitignore", `${ignore.replace("TEMP/", "/TEMP/")}\n/DB/\n`);
  assert.doesNotMatch((await q.engine("doctor")).out, /also takes/);
});

test("what stays on this PC is ignored, and found when git tracks it all the same", async () => {
  for (const [rel, what] of [
    [".env", "a .env file"],
    ["apps/web/.env.production", "a .env file"],
    ["worker/.dev.vars.staging", "a .dev.vars file"],
    ["tools/.mcp.json", "the MCP config"],
    ["app/.claude/settings.local.json", "the local settings"],
    ["app/TEMP/x.md", "a scratch file"],
    ["AIDOCS/ENV/Exposure_ENV_CODE.md", "the code page ENV doc"],
    ["AIDOCS/ENV/site.key", "a credential file"],
    ["AIDOCS/tools/state.json", "this PC's record"],
    ["WDDOCS/RELEASES/deploy.md", "a release runbook"],
    ["WDDOCS/SESSION_HANDOFF.md", "the session handoff"],
    ["TEMP/x.md", "a scratch file"],
  ]) {
    assert.equal(p.git("check-ignore", "--no-index", rel).trim(), rel);
    await laid({ [rel]: "{}\n" }, ({ code, out }) => { assert.ok(out.includes(`tracked ${what} "${rel}"`), out); assert.equal(code, 20); });
  }
  const fine = { "AIDOCS/ENV/Exposure_ENV_DEV.md": "METRO_PORT=8081\n", ".environment": "x\n", "web/.env.example": "A=1\n", ".env.production.sample": "A=1\n", ".dev.vars.example": "A=1\n", "WDDOCS/RELEASES/.gitkeep": "" };
  assert.throws(() => p.git("check-ignore", "--no-index", ...Object.keys(fine).slice(0, -1)), { status: 1 }, "and git takes these");
  await laid(fine, passes);
  // What keeps an empty folder in git holds nothing.
  await laid({ "WDDOCS/RELEASES/.gitkeep": "Friday at nine.\n" }, finds(/tracked a release runbook "WDDOCS\/RELEASES\/\.gitkeep"/));
});

test("every line that keeps a file on this PC has its like in doctor", async () => {
  const lines = p.read(".gitignore").split("# What tools leave behind")[0].split("\n").filter((line) => /^[^#!]/.test(line));
  // A line without a slash, or with only its last one, counts at any depth.
  const samples = lines.flatMap((line) => {
    const rel = `${line.replace(/^\//, "").replaceAll("**/", "deep/").replaceAll("*", "x")}${line.endsWith("/") ? "x" : ""}`;
    return line.slice(0, -1).includes("/") ? [rel] : [rel, `deep/${rel}`];
  });
  assert.ok(samples.length > 20, `${samples.length} samples`);
  await laid(Object.fromEntries(samples.map((rel) => [rel, "{}\n"])), ({ out }) => assert.deepEqual(samples.filter((rel) => !out.includes(`"${rel}" - the privacy gate keeps it local`)), []));
});

test("a private file that no ignore rule covers is found before it's ever added", async () => {
  p.write(".gitignore", p.read(".gitignore").replace("TEMP/\n", ""));
  await laid({ "TEMP/plan.md": "# Plan\n" }, finds(/unignored a scratch file "TEMP\/plan\.md" - the next add -A would publish it/), { tracked: false });
  p.git("checkout", "--", ".gitignore");
});

test("a path in somebody's home warns once for each file where everyone can see it, and a test's folder doesn't", async () => {
  const home = ["C:", "Users", "someone", "logs"].join("\\");
  const files = { "README.md": `Logs land in ${home}.\nAnd again in ${home}.\n`, "FIXTURE.md": "It lives under home/.claude/projects/x/ and /home/.claude/x/.\n" };
  await laid(files, passes);
  const q = await project("Seen", { git: true, args: ["--public"], existing: files });
  const { code, out } = await q.engine("doctor");
  assert.deepEqual([code, out], [0, 'warning: [Machine paths] "README.md" line 1 names somebody\'s home folder\ndoctor: 0 errors, 1 warning.\n']);
  q.write("README.md", "Logs land elsewhere.\n");
  assert.match(await done(q.engine("doctor")), /^warning: \[Machine paths\] "README\.md" line 1, as git still has it, names somebody's home folder\ndoctor: 0 errors, 1 warning\.\n$/);
});

test("a tracked file that became a folder is passed over", async () => {
  p.write("SWAP.md", "plain\n");
  p.git("add", "SWAP.md");
  p.remove("SWAP.md");
  mkdirSync(p.at("SWAP.md"));
  passes(await doctor());
  p.remove("SWAP.md");
  p.git("reset", "-q", "--hard");
});

test("exposure.skip_secret_scan leaves paths out of the secret check and out of nothing else", async () => {
  const skip = (list) => { p.registry((index) => { index.exposure = { skip_secret_scan: list }; }); p.commit("a skip list"); };
  const files = { "vendor/capture/page.txt": `Their page ships ${AWS("Z")}.\n`, "vendor/capture/.env": "X=1\n", "OURS.md": `Ours leaks ${AWS("Z")}.\n` };
  skip(["vendor/capture/**"]);
  await laid(files, ({ out }) => {
    assert.doesNotMatch(out, /page\.txt" line 1 looks like/);
    assert.match(out, /"OURS\.md" line 1 looks like an AWS access key/);
    assert.match(out, /tracked a \.env file "vendor\/capture\/\.env"/);
  });
  skip(["../outside/**", 42]);
  await laid(files, ({ out }) => {
    assert.match(out, /did not resolve as git pathspecs/);
    assert.match(out, /holds an entry that is not a path glob/);
    assert.match(out, /page\.txt" line 1 looks like an AWS access key/);
  });
});

test("without a repository nothing is published, so nothing is found", async () => {
  const q = await project("NoRepo", { existing: { "KEYS.md": `${AWS("Q")}\n` } });
  assert.ok(!q.has(".git"));
  passes(await q.engine("doctor"));
  q.env.PATH = "";
  passes(await q.engine("doctor"));
});
