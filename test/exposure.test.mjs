// exposure.test.mjs - the gate before a push: doctor reads what git tracks and what the next `add -A`
// would take, never what .gitignore promises.

import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { test } from "node:test";

import { project } from "./lib/project.mjs";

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
const passes = ({ code, out }) => { assert.equal(code, 0, out); assert.equal(out, "doctor: everything is in order.\n"); };
// Put together here, so this file never trips the check itself.
const AWS = (letter) => `AKIA${letter.repeat(16)}`;

test("a secret in a file git tracks, or would take next, is an error with its file and line", async () => {
  passes(await doctor());
  await laid({ "NOTES.md": `The old deploy used ${AWS("Q")} for uploads.\n` }, finds(/"NOTES\.md" line 1 looks like an AWS access key/));
  await laid({ "deploy.sh": "export DB_PASSWORD=Pr0dS3cretValue99\n" }, finds(/"deploy\.sh" line 1 looks like an unquoted credential assignment/), { tracked: false });
  await laid({ "bare.sh": "TOKEN=Pr0dS3cretValue99\n" }, finds(/"bare\.sh" line 1 looks like an unquoted credential assignment/));
  await laid({ "KEYS.md": `OPENAI=sk-${"Ab9%".repeat(8).replaceAll("%", "")}\n` }, finds(/"KEYS\.md" line 1 looks like an API key/));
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

test("a repository that git won't read is an error, never a clean result", async () => {
  const index = readFileSync(p.at(".git/index"));
  p.write(".git/index", "broken");
  try { finds(/error: \[Exposure\] git can't read this repository, so nothing it would publish was checked: \S+/)(await doctor()); } finally { writeFileSync(p.at(".git/index"), index); }
  passes(await doctor());
});

test("an example, a placeholder, a shell variable and a plain slug are no secrets", async () => {
  await laid({
    ".env.example": 'API_KEY="your-key-here"\n',
    ".env.scripts.example": "TOKEN=replace-me\n",
    "deploy.sh": "export DB_PASSWORD=changeme123\nPASSWORD=${PASSWORD}\nAKIAIOSFODNN7EXAMPLE is the documented sample key\n",
    "SLUGS.md": "the-desk-sync-landed-the-watcher-on-the-page-for-the-session\n",
  }, passes);
});

test("what stays on this PC is found when git tracks it, at any depth", async () => {
  for (const [rel, what] of [
    [".env", "a .env file"],
    ["tools/.mcp.json", "the MCP config"],
    ["AIDOCS/ENV/Exposure_ENV_CODE.md", "the code page ENV doc"],
    ["AIDOCS/ENV/site.key", "a credential file"],
    ["AIDOCS/tools/state.json", "this PC's record"],
    ["WDDOCS/RELEASES/deploy.md", "a release runbook"],
    ["WDDOCS/SESSION_HANDOFF.md", "the session handoff"],
    ["TEMP/x.md", "a scratch file"],
  ]) await laid({ [rel]: "{}\n" }, ({ code, out }) => { assert.ok(out.includes(`tracked ${what} "${rel}"`), out); assert.equal(code, 20); });
  await laid({ "AIDOCS/ENV/Exposure_ENV_DEV.md": "METRO_PORT=8081\n" }, passes);
});

test("a private file that no ignore rule covers is found before it's ever added", async () => {
  p.write(".gitignore", p.read(".gitignore").replace("TEMP/\n", ""));
  await laid({ "TEMP/plan.md": "# Plan\n" }, finds(/unignored a scratch file "TEMP\/plan\.md" - the next add -A would publish it/), { tracked: false });
  p.git("checkout", "--", ".gitignore");
});

test("a path in somebody's home warns, once for each file, and a test's folder doesn't", async () => {
  const home = ["C:", "Users", "someone", "logs"].join("\\");
  await laid({ "README.md": `Logs land in ${home}.\nAnd again in ${home}.\n`, "FIXTURE.md": "It lives under home/.claude/projects/x/ and /home/.claude/x/.\n" }, ({ code, out }) => {
    assert.equal(out, 'warning: [Machine paths] "README.md" line 1 carries a user home path\ndoctor: 0 errors, 1 warning.\n');
    assert.equal(code, 0);
  });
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
});
