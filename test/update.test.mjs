// update.test.mjs - an update from end to end: what context shows, what was said since the last
// update, what mark checks and records, and what moves into the archive and out of it.

import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, utimesSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { test } from "node:test";

import { clearOldArchives } from "../AIDOCS/tools/lib/archive.mjs";
import { claudeProjectDir, setRoot } from "../AIDOCS/tools/lib/paths.mjs";
import { project } from "./lib/project.mjs";

const p = await project("MarkProj");
const STATE = "AIDOCS/tools/state.json";
const HEADLINE = "The login moved to the new server";
const words = (n) => Array(n).fill("word").join(" ");
const session = (bullets, page = "All quiet.") => p.write("SESSION", `# MarkProj - SESSION\n\n**Purpose:** t.\n\n## Current State\n\n${page}\n\n---\n\n## LIFO\n\n${bullets.join("\n")}\n`);
const entries = (list) => p.write("SESSION_EXTENDED", `# MarkProj - SESSION (Extended)\n\n**Purpose:** t.\n\n## LIFO\n\n${list.map(([h, body]) => `### ${h}\n\n${body}\n`).join("\n")}`);
const all = () => ["SESSION", "SESSION_EXTENDED", STATE].map((f) => (existsSync(p.at(f)) ? p.read(f) : "")).join("\0");
const passes = async (why) => { const { code, out } = await p.engine("mark"); assert.equal(code, 0, `${why}: ${out}`); return out; };
async function refuses(what) {
  const before = all();
  const { code, out } = await p.engine("mark");
  assert.equal(code, 13, out);
  assert.match(out, what);
  assert.equal(all(), before, "a refusal writes nothing");
}

test("mark records fresh notes and edited ones", async () => {
  await passes("notes still on their placeholders");
  session([`- [+] ${HEADLINE}`, "- The old server is off."]);
  entries([[HEADLINE, "Three things broke on the way, all of them cookies."]]);
  await passes("a bullet with its entry");
  const state = JSON.parse(p.read(STATE));
  assert.equal(state.updatesession.runs, 2);
  assert.equal(state.updatesession.recent_captured[0], "the-login-moved-to-the-new-server");
  assert.ok(state.updatememory.last_committed_at);
  assert.match((await p.engine("context")).out, /^notes: last updated \d{4}-\d\d-\d\d \d\d:\d\d$/m);
});

test("mark refuses what a hand edit gets wrong", async () => {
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
});

test("new text keeps to its limits, and older text is left alone", async () => {
  entries([[HEADLINE, "Cookies."]]);
  session([`- ${words(61)}`, `- [+] ${HEADLINE}`]);
  await refuses(/is 61 words long, and the limit is 60/);
  session([`- ${words(60)}`, `- [+] ${HEADLINE}`]);
  await passes("a bullet of 60 words");
  session([`- [+] ${HEADLINE}`], words(501));
  await refuses(/Current State is 501 words long, and the limit is 500/);
  session([`- [+] ${HEADLINE}`], words(500));
  await passes("a page of 500 words");
  session(["- [+] A new headline", `- [+] ${HEADLINE}`]);
  entries([["A new headline", words(151)], [HEADLINE, "Cookies."]]);
  await refuses(/is 151 words long, and the limit is 150/);
  session(["- A short new one.", `- [+] ${HEADLINE}`, `- ${words(200)}`]);
  entries([[HEADLINE, words(400)]]);
  await passes("long text from before the last update");
  renameSync(p.at(STATE), p.at(`${STATE}.kept`));
  await passes("long text on a copy with no record yet");
  renameSync(p.at(`${STATE}.kept`), p.at(STATE));
});

test("the oldest bullets past the cap move into the archive, with their entries and one time in both names", async () => {
  session(["- The newest one.", ...Array.from({ length: 110 }, (_, i) => `- old bullet ${i + 1}`), "- [+] The very first headline"]);
  entries([["The very first headline", "How it began."]]);
  assert.match(await passes("a full log"), /mark: moved the \d+ oldest bullets of updatesession\.session into MarkProj_SESSION_ARCHIVE/);
  const now = p.read("SESSION");
  assert.ok(now.includes("The newest one") && now.includes("- old bullet 1\n") && !now.includes("The very first headline"));
  const dir = p.at("AIDOCS/MarkProj_SESSION_ARCHIVE");
  const [main, extended] = readdirSync(dir).sort((a, b) => a.length - b.length);
  assert.match(main, /^\d{8}-\d{4}_MarkProj_SESSION\.md$/);
  assert.equal(extended, main.replace("SESSION.md", "SESSION_EXTENDED.md"));
  assert.match(readFileSync(join(dir, extended), "utf8"), /How it began/);
  assert.ok(!p.read("SESSION_EXTENDED").includes("How it began"));
});

test("a full EXTENDED file moves the oldest headlines alone, and the sections above the log never count", async () => {
  const memory = (above, bullets) => p.write("MEMORY", `# MarkProj - MEMORY\n\n**Purpose:** t.\n\n${["Overview", "Stack", "Architecture", "Environment", "Pipeline", "Conventions"].map((s) => `## ${s}\n\n${above}\n`).join("\n")}\n---\n\n## LIFO\n\n${bullets.join("\n")}\n`);
  const extended = (list) => p.write("MEMORY_EXTENDED", `# MarkProj - MEMORY (Extended)\n\n**Purpose:** t.\n\n## LIFO\n\n${list.map((h) => `### ${h}\n\nlong${"\n".repeat(250)}`).join("\n")}`);
  const archive = p.at("AIDOCS/MarkProj_MEMORY_ARCHIVE");
  extended([]);
  memory("a static line\n".repeat(40), ["- one", "- two"]);
  await passes("240 lines above the log");
  assert.ok(!existsSync(archive), "nothing moved");
  const heads = [1, 2, 3, 4, 5].map((n) => `Entry ${n}`);
  extended(heads);
  memory("- (fill in)", [...heads.map((h) => `- [+] ${h}`), "- the oldest, with no entry"]);
  await passes("five entries of 250 lines");
  assert.ok(p.read("MEMORY").includes("Entry 1") && !p.read("MEMORY").includes("Entry 5"));
  assert.ok(p.read("MEMORY").includes("the oldest, with no entry"), "a plain bullet makes no room in EXTENDED");
  assert.equal(readdirSync(archive).length, 2);
});

test("an archive is cleared after 30 days, and the setup's once the setup is over", async () => {
  const [kept, other, setup] = ["SESSION", "BACKLOG", "SETUP"].map((n) => p.at(`AIDOCS/MarkProj_${n}_ARCHIVE`));
  const before = readdirSync(kept).length;
  p.write("AIDOCS/MarkProj_SESSION_ARCHIVE/20200101-0000_MarkProj_SESSION.md", "old");
  p.write("AIDOCS/MarkProj_BACKLOG_ARCHIVE/20200101_MarkProj_BACKLOG.md", "old");
  const ours = ["AIDOCS/MarkProj_SESSION_ARCHIVE/20200101_MarkProj_SWEEP-LEDGER.md", "AIDOCS/MarkProj_SESSION_ARCHIVE/keep/20200101_MarkProj_SESSION.md", "AIDOCS/DESIGN_ARCHIVE/20200101_DESIGN.md"];
  for (const file of ours) p.write(file, "the project's own");
  p.write("AIDOCS/MarkProj_SETUP_ARCHIVE/old/20200101_handoff.md", "keep");
  const handoff = join(setup, "old/20200101_handoff.md");
  utimesSync(handoff, new Date("2020-01-01"), new Date("2020-01-01"));
  assert.match(await passes("old archives"), /cleared 2 archive files older than 30 days/);
  assert.equal(readdirSync(kept).length, before + 2);
  for (const file of ours) assert.ok(existsSync(p.at(file)), "only what an update archived goes");
  assert.ok(!existsSync(other), "an emptied archive folder goes");
  setRoot(p.root);
  const index = JSON.parse(p.read("AIDOCS/_index.json"));
  const later = (graduated, days) => clearOldArchives({ ...index, graduated }, Date.now() + days * 864e5);
  later(true, 29);
  assert.ok(existsSync(handoff), "a setup file counts from the day it was put there");
  later(false, 31);
  assert.ok(existsSync(handoff), "and waits until the setup is over");
  later(true, 31);
  assert.ok(!existsSync(dirname(handoff)) && existsSync(join(setup, ".gitkeep")));
});

test("context names a dependency that came or went, and mark settles it", async () => {
  const packages = (text) => p.write("package.json", text);
  const change = async () => (await p.engine("context")).out.match(/dependencies changed.*/)?.[0] ?? null;
  packages('{"dependencies":{"left-pad":"1.0.0"}}');
  assert.equal(await change(), null, "a first list has nothing to compare with");
  await passes("a first list");
  packages('{"dependencies":{"left-pad":"9.9.9"}}');
  assert.equal(await change(), null, "a new version changes nothing");
  packages('{"dependencies":{"react":"19.0.0"}}');
  assert.match(await change(), /added: react \| removed: left-pad/);
  await passes("a changed list");
  assert.equal(await change(), null);
  packages('{"name":');
  await passes("a list that doesn't read");
  packages('{"devDependencies":{"vue":"3.0.0"}}');
  assert.match(await change(), /added: vue \| removed: react/);
});

test("context shows the branch, the changes and the last subjects, each cut to a line", async () => {
  assert.match((await p.engine("context")).out, /^repository: none$/m);
  p.git("init", "-q");
  p.git("add", "-A");
  p.git("commit", "-q", "-m", "x".repeat(300));
  p.write("new.txt", "new");
  const { out } = await p.engine("context");
  assert.match(out, /^repository: branch \S+, 1 uncommitted path\(s\)$/m);
  assert.ok(out.match(/^.*xxx\.\.\.$/m)[0].length <= 110);
});

// A transcript as Claude Code writes one: an entry a line, oldest first, `minutes` after the start.
const START = Date.parse("2026-01-10T12:00:00Z");
const folder = join(p.home, ".claude/projects", basename(claudeProjectDir(p.root)));
let ids = 0;
const line = (minutes, entry) => JSON.stringify({ uuid: `u${ids++}`, timestamp: new Date(START + minutes * 60_000).toISOString(), isSidechain: false, ...entry });
const typed = (minutes, content, more) => line(minutes, { type: "user", origin: { kind: "human" }, message: { role: "user", content }, ...more });
const answer = (minutes, text, more) => line(minutes, { type: "assistant", message: { role: "assistant", stop_reason: "end_turn", content: [{ type: "text", text }] }, ...more });
const compaction = (minutes) => line(minutes, { type: "system", subtype: "compact_boundary", compactMetadata: { trigger: "auto" } });
const transcript = (id, lines) => { mkdirSync(folder, { recursive: true }); writeFileSync(join(folder, `${id}.jsonl`), `${lines.join("\n")}\n`); };
async function context(own, updated = 0) {
  p.write(STATE, JSON.stringify({ updatesession: { last_committed_at: new Date(START + updated * 60_000).toISOString() } }));
  p.env.CLAUDE_CODE_SESSION_ID = own;
  const { code, out } = await p.engine("context");
  assert.equal(code, 0, out);
  return out;
}

test("context brings back what was said before a compaction, and leaves out what's still in sight", async () => {
  const early = [typed(-200, "before the last update"), answer(-190, "that was written down")];
  transcript("own", [...early, typed(10, "use blue for the buttons"), answer(20, "the buttons are blue")]);
  assert.match(await context("own"), /said since then: all of it is still in front of you/);
  transcript("own", [...early, typed(10, "use blue for the buttons"), answer(20, "the buttons are blue"), compaction(30), typed(40, "/321-Update")]);
  const out = await context("own");
  assert.match(out, /no longer in front of you: 2 messages, 9 words/);
  assert.match(out, /USER: use blue for the buttons\n\n\[.*\] SESSION: the buttons are blue\n$/);
  assert.ok(!out.includes("before the last update") && !out.includes("/321-Update"));
});

test("context brings back what another session said, whole", async () => {
  transcript("other", [typed(50, "the other session's message"), answer(55, "its answer")]);
  const out = await context("own");
  assert.match(out, /4 messages/);
  assert.ok(out.indexOf("use blue") < out.indexOf("the other session's message"), "oldest first");
  assert.match(await context("other"), /3 messages/, "and the other one gets all of this one's");
});

test("context reads what was typed and picked, and nothing Claude Code added", async () => {
  transcript("other", [
    typed(50, [{ type: "text", text: "<ide_opened_file>secret path</ide_opened_file>look at this" }]),
    line(51, { type: "attachment", attachment: { type: "queued_command", origin: { kind: "human" }, prompt: "typed while it worked" } }),
    line(52, { type: "user", toolUseResult: { answers: { "Which color?": "Blue" } }, message: { content: [{ type: "tool_result", content: "x" }] } }),
    typed(53, "<command-message>321-Update is running</command-message>\n<command-name>/321-Update</command-name>\n<command-args>-FULL</command-args>"),
    typed(54, `start ${words(500)} end`),
    line(55, { type: "user", origin: { kind: "task-notification" }, message: { content: "a program's message" } }),
    line(56, { type: "assistant", message: { stop_reason: "tool_use", content: [{ type: "text", text: "a step on the way" }] } }),
    typed(57, "a helper's own talk", { isSidechain: true }),
    ...[
      [{ promptSource: "sdk" }, "sent by a program that drives the session"],
      [{ isMeta: true }, "the text of a skill"],
      [{ isCompactSummary: true }, "a compaction's summary"],
      [{}, "<command-name>/model</command-name>"],
      [{}, "<local-command-stdout>the model is set</local-command-stdout>"],
      [{}, [{ type: "text", text: "[Request interrupted by user]" }]],
    ].map(([fields, content]) => line(58, { type: "user", message: { role: "user", content }, ...fields })),
  ]);
  const out = await context("own");
  for (const there of ["USER: look at this", "USER: typed while it worked", "Which color?\nAnswer: Blue", "USER: /321-Update -FULL", "[... 202 words left out ...]", "USER: sent by a program that drives the session"]) assert.ok(out.includes(there), there);
  assert.match(out, /start word[\s\S]* end\n/);
  for (const gone of ["secret path", "a program's message", "a step on the way", "a helper's own talk", "the text of a skill", "a compaction's summary", "/model", "the model is set", "interrupted"]) assert.ok(!out.includes(gone), gone);
});

test("context reads back over lines of any size, and stops at the last update", async () => {
  const big = line(12, { type: "user", message: { content: [{ type: "tool_result", content: "é".repeat(5_000_000) }] } });
  transcript("other", [typed(-300, "ages ago"), big, typed(11, "voilà, déjà vu"), big, answer(13, "fini"), big]);
  const out = await context("own");
  assert.ok(out.includes("USER: voilà, déjà vu") && out.includes("SESSION: fini") && !out.includes("ages ago"));
});

test("context leaves out what a fork repeats, and keeps the order things were said in", async () => {
  const shared = [typed(10, "asked before the fork"), answer(11, "answered before the fork")];
  transcript("own", shared);
  transcript("other", [...shared, typed(12, "asked in the fork"), answer(12, "answered in the same moment")]);
  const out = await context("own");
  assert.ok(!out.includes("before the fork"), "still in front of this session");
  assert.ok(out.indexOf("asked in the fork") > 0 && out.indexOf("asked in the fork") < out.indexOf("answered in the same moment"));
  const queued = line(-61, { type: "attachment", attachment: { type: "queued_command", origin: { kind: "human" }, prompt: "typed long before it was read" } });
  transcript("other", [answer(-90, "ages ago"), typed(1, "the first one after"), queued, typed(2, "the second one after")]);
  const late = await context("own");
  assert.ok(late.includes("the first one after") && late.includes("the second one after") && !late.includes("ages ago"));
  const [question, reply] = [typed(3, "asked and answered at once"), answer(3, "at once")];
  transcript("another", [question]);
  transcript("other", [typed(0.5, "asked before the clock went back"), answer(-0.5, "answered after it"), question, reply]);
  const skewed = await context("own");
  assert.match(skewed, /asked before the clock went back/);
  assert.ok(skewed.indexOf("asked and answered at once") < skewed.indexOf("SESSION: at once"));
  transcript("another", []);
});

test("what lands while the notes are written waits for the next update", async () => {
  const minutes = (seconds) => (Date.now() - START) / 60_000 + seconds / 60;
  transcript("own", [typed(1, "/321-Update")]);
  transcript("other", [typed(5, "said before")]);
  assert.match(await context("own"), /said before/);
  transcript("other", [typed(5, "said before"), typed(minutes(0), "said meanwhile")]);
  await passes("the notes from the first read");
  const next = (await p.engine("context")).out;
  assert.ok(next.includes("said meanwhile") && !next.includes("said before"), next);
  await passes("the notes from the second read");
  transcript("other", [typed(minutes(0), "said since")]);
  await passes("an update that never ran context");
  assert.match((await p.engine("context")).out, /said since/);

  const queued = line(minutes(-5), { type: "attachment", attachment: { type: "queued_command", origin: { kind: "human" }, prompt: "typed before the read" } });
  await passes("the notes from that read");
  transcript("other", [queued, answer(minutes(1), "read after it")]);
  assert.match((await p.engine("context")).out, /typed before the read/);

  transcript("other", [typed(minutes(2), "between two readers")]);
  p.env.CLAUDE_CODE_SESSION_ID = "second";
  await p.engine("context");
  p.env.CLAUDE_CODE_SESSION_ID = "own";
  await passes("the first reader's notes");
  assert.match((await p.engine("context")).out, /between two readers/);

  p.write(STATE, "{}");
  transcript("other", [typed(minutes(-3 * 24 * 3600), "three days ago")]);
  await passes("a first update that never ran context");
  assert.match((await p.engine("context")).out, /three days ago/);
});

test("context says so when this session's transcript doesn't read, or when no update is on record", async () => {
  transcript("other", []);
  transcript("own", ['{"kind":"something new"}']);
  assert.match(await context("own"), /no transcript here that reads/);
  assert.match(await context("nowhere"), /no transcript here that reads/);
  p.write(STATE, "{}");
  assert.match((await p.engine("context")).out, /no update on record here, so this covers the last 7 days/);
});
