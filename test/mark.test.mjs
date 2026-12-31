// mark.test.mjs - how an update of the notes ends: what mark checks and records, and what moves into the
// archive and out of it. context.test.mjs has how one starts.

import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, test } from "node:test";
import { pathToFileURL } from "node:url";

import { done, project, STATE } from "./lib/project.mjs";

const p = await project("MarkProj");
// The project's own copy, which works on the project it's in.
const { clearOldArchives } = await import(pathToFileURL(p.at("AIDOCS/tools/lib/archive.mjs")));
const OUTSIDE = join(p.root, "..", "elsewhere");
const FRESH = Object.fromEntries(["SESSION", "SESSION_EXTENDED", "MEMORY", "BACKLOG", "IDEAS"].map((note) => [note, p.read(note)]));
const HEADLINE = "The login moved to the new server";
const words = (n) => Array(n).fill("word").join(" ");
const session = (bullets, page = "All quiet.") => p.write("SESSION", `# MarkProj - SESSION\n\n**Purpose:** t.\n\n## Current State\n\n${page}\n\n---\n\n## LIFO\n\n${bullets.join("\n")}\n`);
const entries = (list) => p.write("SESSION_EXTENDED", `# MarkProj - SESSION (Extended)\n\n**Purpose:** t.\n\n## LIFO\n\n${list.map(([h, body]) => `### ${h}\n\n${body}\n`).join("\n")}`);
const all = () => ["SESSION", "SESSION_EXTENDED", STATE].map((f) => (existsSync(p.at(f)) ? p.read(f) : "")).join("\0");
const passes = (why) => done(p.engine("mark"), why);
async function refuses(what) {
  const before = all();
  const { code, out } = await p.engine("mark");
  assert.equal(code, 13, out);
  assert.match(out, what);
  assert.equal(all(), before, "a refusal writes nothing");
}

beforeEach(() => { for (const [note, text] of Object.entries(FRESH)) p.write(note, text); });

test("mark records fresh notes and edited ones", async () => {
  await passes("notes still on their placeholders");
  session([`- [+] ${HEADLINE}`, "- The old server is off."]);
  entries([[HEADLINE, "Three things broke on the way, all of them cookies."]]);
  await passes("a bullet with its entry");
  const state = JSON.parse(p.read(STATE));
  assert.deepEqual(Object.keys(state), ["update"]);
  assert.deepEqual(state.update.newest, ["the-login-moved-to-the-new-server", "the-old-server-is-off"]);
  assert.ok(Date.parse(state.update.at) >= Date.parse(state.update.covered_to));
  assert.match((await p.engine("context")).out, /^notes: last updated \d{4}-\d\d-\d\d \d\d:\d\d, with what was said until \d{4}-\d\d-\d\d \d\d:\d\d$/m);
  session(["- [+] ログインの移動", "- [+] 新しいサーバー"]);
  entries([["ログインの移動", "Cookies."], ["新しいサーバー", "Faster."]]);
  await passes("headlines in another script");
});

test("mark refuses what a hand edit gets wrong", async () => {
  entries([[HEADLINE, "Cookies."]]);
  session(["- [+] A headline nobody explained", `- [+] ${HEADLINE}`]);
  await refuses(/a-headline-nobody-explained/);
  session(["- The old server is off."]);
  await refuses(/has no \[\+\] bullet in the log/);
  session([`- [+] ${HEADLINE}`, "- A bullet that runs on", "  over a second line."]);
  await refuses(/Keep each bullet on one line/);
  session([`- [+] ${HEADLINE}`]);
  p.write("SESSION", p.read("SESSION").replace("## LIFO", "## LIFO (new)"));
  await refuses(/SESSION: missing ## LIFO/);
  session([`- [+] ${HEADLINE}!`, "- The old server is off.", `- [+] ${HEADLINE}`]);
  await refuses(/is used twice/);
  session([`- [+] ${HEADLINE}`]);
  entries([[HEADLINE, "Cookies."], [`${HEADLINE}!`, "More cookies."]]);
  await refuses(/is used twice/);
  entries([[HEADLINE, "Cookies."]]);
  for (const empty of ["- [+]", "- [+] !!!"]) {
    session([empty, `- [+] ${HEADLINE}`]);
    await refuses(/SESSION: "- \[\+\][^"]*" has no headline/);
  }
  session([`- [+] ${HEADLINE}`]);
  for (const [loose, named] of [["A story of its own.", "A story of its own\\."], ["### \n\nA story of its own.", "### ?"], ["### ???\n\nA story of its own.", "### \\?\\?\\?"]]) {
    entries([[HEADLINE, "Cookies."]]);
    p.write("SESSION_EXTENDED", p.read("SESSION_EXTENDED").replace("## LIFO\n", `## LIFO\n\n${loose}\n`));
    await refuses(new RegExp(`SESSION_EXTENDED: "${named}" is under no headline`));
  }
  entries([[HEADLINE, "Cookies."]]);
  // Outside its sections, text gets past every limit.
  p.write("SESSION", p.read("SESSION").replace("## LIFO", `## Later\n\n${words(2000)}\n\n## LIFO`));
  await refuses(/SESSION: the heading "Later" is one too many\. Everything belongs under ## Current State or ## LIFO/);
});

test("new text keeps to its limits with a tenth to spare, and older text is left alone", async () => {
  entries([[HEADLINE, "Cookies."]]);
  session([`- [+] ${HEADLINE}`]);
  await passes("what was there before");
  session([`- ${words(67)}`, `- [+] ${HEADLINE}`]);
  await refuses(/is 67 words long, and the limit is 60/);
  session([`- ${words(66)}`, `- [+] ${HEADLINE}`]);
  await passes("a bullet of 66 words");
  session([`- [+] ${HEADLINE}`], words(551));
  await refuses(/Current State is 551 words long, and the limit is 500/);
  session([`- [+] ${HEADLINE}`], words(550));
  await passes("a page of 550 words");
  for (const limit of ["500 words at most", "60 words at most", "150 at most"]) assert.ok(p.read(".claude/skills/321-Update/SKILL.md").includes(limit), `the skill says ${limit}`);
  session(["- [+] A new headline", `- [+] ${HEADLINE}`]);
  entries([["A new headline", words(166)], [HEADLINE, "Cookies."]]);
  await refuses(/is 166 words long, and the limit is 150/);
  entries([["A new headline", ""], [HEADLINE, "Cookies."]]);
  await refuses(/"A new headline" has a heading and no text/);
  session(["- A short new one.", `- [+] ${HEADLINE}`, `- ${words(200)}`]);
  entries([[HEADLINE, words(400)]]);
  await passes("long text from before the last update");
  renameSync(p.at(STATE), p.at(`${STATE}.kept`));
  await passes("long text on a copy with no record yet");
  renameSync(p.at(`${STATE}.kept`), p.at(STATE));
  entries([]);
  session(["- The login."]);
  await passes("a short bullet");
  session([`- The login ${words(65)}`, "- The login."]);
  await refuses(/is 67 words long/);
});

test("a log past 40 bullets keeps its newest 20, and the rest moves into the archive with one time in both names", async () => {
  const log = (n) => session(["- [+] The newest one", ...Array.from({ length: n - 2 }, (_, i) => `- old bullet ${i + 1}`), "- [+] The very first headline"]);
  const dir = p.at("AIDOCS/MarkProj_SESSION_ARCHIVE");
  entries([["The newest one", "How it goes."], ["The very first headline", "How it began:\n\n```npm test``` ran.\n\n```md\n## Not a heading\n```js\n### Nor is this\n```"]]);
  log(40);
  assert.doesNotMatch(await passes("40 bullets"), /moved/);
  log(41);
  const stops = async (why) => { const before = all(); const { code, out } = await p.engine("mark"); assert.notEqual(code, 0); assert.match(out, why); assert.equal(all(), before, "it stops before a write"); };
  for (const note of ["SESSION_EXTENDED", "SESSION"]) {
    chmodSync(p.at(note), 0o444);
    await stops(new RegExp(`MarkProj_${note}\\.md`));
    chmodSync(p.at(note), 0o644);
  }
  assert.ok(!existsSync(dir));
  mkdirSync(OUTSIDE);
  symlinkSync(OUTSIDE, dir, "junction");
  await stops(/AIDOCS\/MarkProj_SESSION_ARCHIVE leads elsewhere through a link/);
  assert.deepEqual(readdirSync(OUTSIDE), []);
  rmSync(dir);
  assert.match(await passes("a full log"), /mark: moved the 21 oldest bullets of the log into MarkProj_SESSION_ARCHIVE/);
  const now = p.read("SESSION");
  assert.ok(now.includes("- [+] The newest one\n- old bullet 1\n") && now.includes("- old bullet 19\n") && !now.includes("- old bullet 20\n") && !now.includes("The very first headline"));
  const [main, extended] = readdirSync(dir).sort((a, b) => a.length - b.length);
  assert.match(main, /^\d{8}-\d{4}_MarkProj_SESSION\.md$/);
  assert.equal(extended, main.replace("SESSION.md", "SESSION_EXTENDED.md"));
  assert.match(readFileSync(join(dir, extended), "utf8"), /How it began:[\s\S]*## Not a heading\n```js\n### Nor is this\n```\n$/);
  assert.match(readFileSync(join(dir, main), "utf8"), /\n- old bullet 20\n[\s\S]*- old bullet 39\n- \[\+\] The very first headline\n$/);
  assert.match(p.read("SESSION_EXTENDED"), /### The newest one\n\nHow it goes\.\s*$/);
});

test("with Windows line endings, a heading in an example is still part of its entry", async () => {
  const windows = (note) => p.write(note, p.read(note).replaceAll("\n", "\r\n"));
  entries([["The newest one", "Like this:\n\n```md\n## Example\n### Also an example\n```"], ["The very first headline", "How it began."]]);
  session(["- [+] The newest one", ...Array.from({ length: 39 }, (_, i) => `- plain ${i + 1}`), "- [+] The very first headline"]);
  for (const note of ["SESSION", "SESSION_EXTENDED"]) windows(note);
  assert.match(await passes("a full log"), /moved the 21 oldest/);
  assert.match(p.read("SESSION_EXTENDED"), /### The newest one[^]*### Also an example\r\n```\s*$/);
  const [extended] = readdirSync(p.at("AIDOCS/MarkProj_SESSION_ARCHIVE")).filter((name) => name.endsWith("_EXTENDED.md"));
  assert.match(p.read(`AIDOCS/MarkProj_SESSION_ARCHIVE/${extended}`), /### The very first headline[^]*How it began\./);
  await passes("and the next update");
  p.remove("AIDOCS/MarkProj_SESSION_ARCHIVE");
});

test("MEMORY stays within 2,000 words and a tenth", async () => {
  const room = 2200 - FRESH.MEMORY.split(/\s+/).filter(Boolean).length;
  const memory = (n) => p.write("MEMORY", `${FRESH.MEMORY}\n${words(n)}\n`);
  memory(room + 1);
  await refuses(/MEMORY is 2201 words long, and the limit is 2000/);
  memory(room);
  await passes("2,200 words");
});

test("BACKLOG takes only work that says when it's done, and an idea is one line", async () => {
  const { BACKLOG: backlog, IDEAS: ideas } = FRESH;
  const next = (...entries) => p.write("BACKLOG", backlog.replace(/\(no entries yet[^\n]*/, () => entries.join("\n")));
  const ready = "- **A monthly export.** For the bookkeeper. Done when it opens in Excel.";
  for (const end of ["", " Done when", " Done when ...", " **Done when** ?", " Done when? Still open.", " Is it done when it's out?"]) {
    next(ready, `- A newsletter.${end}`);
    await refuses(/BACKLOG: "A newsletter\.[^"]*" doesn't say when it's done\. .* it belongs in IDEAS/);
  }
  next(ready, `- ${words(65)} done when`);
  await refuses(/BACKLOG: .* is 67 words long, and the limit is 60/);
  next(ready, "  - a step of it");
  await refuses(/BACKLOG: " - a step of it" is not a bullet/);
  p.write("BACKLOG", `${backlog.trimEnd()}\n- A newsletter (monthly)\n`);
  await refuses(/BACKLOG: "\(no entries yet[^\n]* is not a bullet[^\n]*\n[^\n]*"A newsletter \(monthly\)" doesn't say when it's done/);
  next(ready, "", "## Later", "", "- A newsletter.");
  await refuses(/BACKLOG: the heading "Later" is one too many\. Everything belongs under ## Next/);
  next(ready);
  p.write("IDEAS", ideas.replace("(no entries yet)", `- ${words(67)}`));
  await refuses(/IDEAS: .* is 67 words long, and the limit is 60/);
  p.write("IDEAS", `${ideas}\n## Later\n\n- A loyalty card.\n`);
  await refuses(/IDEAS: the heading "Later" is one too many\. Everything belongs under ## Ideas/);
  p.write("IDEAS", ideas.replace("(no entries yet)", "- A loyalty card."));
  next(ready, "- Opening hours on the bill. **Done when** the printed bill shows them.", "- An invoice by mail. Done when .pdf files open on a phone.");
  await passes("pieces of work and an idea");
});

test("an archive is cleared after 30 days to the minute, and only what an update put there", async () => {
  const index = p.index();
  const archive = "AIDOCS/MarkProj_SESSION_ARCHIVE";
  p.write(`${archive}/20200101-0000_MarkProj_SESSION.md`, "old");
  const ours = [`${archive}/20200101-0000_MarkProj_LEDGER.md`, `${archive}/keep/20200101-0000_MarkProj_SESSION.md`, "AIDOCS/DESIGN_ARCHIVE/20200101-0000_DESIGN.md"];
  for (const file of ours) p.write(file, "the project's own");
  assert.match(await passes("an old archive"), /cleared 1 archive file older than 30 days/);
  assert.ok(!p.has(`${archive}/20200101-0000_MarkProj_SESSION.md`));
  for (const file of ours) assert.ok(p.has(file), file);

  rmSync(p.at(archive), { recursive: true });
  const both = ["SESSION", "SESSION_EXTENDED"].map((note) => `${archive}/20260110-2300_MarkProj_${note}.md`);
  for (const file of both) p.write(file, "a bullet");
  assert.equal(clearOldArchives(index, new Date(2026, 1, 9, 22, 59).getTime()), 0);
  assert.equal(clearOldArchives(index, new Date(2026, 1, 9, 23, 1).getTime()), 2);
  assert.ok(!p.has(archive), "an emptied folder goes");

  mkdirSync(OUTSIDE, { recursive: true });
  writeFileSync(join(OUTSIDE, "20200101-0000_MarkProj_SESSION.md"), "somebody else's");
  symlinkSync(OUTSIDE, p.at(archive), "junction");
  assert.deepEqual([clearOldArchives(index), readdirSync(OUTSIDE).length], [0, 1], "what a link leads to isn't an archive");
});
