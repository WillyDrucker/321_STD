// context.test.mjs - how an update starts: what context shows of the repository, and what was said since
// the last update that the session no longer has in front of it.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { test } from "node:test";

import { transcriptFolder } from "../AIDOCS/tools/lib/paths.mjs";
import { done, project, STATE } from "./lib/project.mjs";

const p = await project("ContextProj");
const words = (n) => Array(n).fill("word").join(" ");
const passes = (why) => done(p.engine("mark"), why);
// What a session gets to read: the command's own lines, and the file they name.
const SAID = "TEMP/SAID-SINCE.md";
async function read() {
  const { code, out } = await p.engine("context");
  return { code, out: out.includes(SAID) ? `${out}\n${p.read(SAID)}` : out };
}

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
  packages('{"dependencies":{"react":"19.0.0","zod":"4.0.0"}}');
  await passes("a package that came once the notes were read for");
  assert.match(await change(), /added: zod/);
  await passes("and is in them now");
  packages('{"name":');
  assert.equal(await change(), null, "a list that doesn't read");
  await passes("the notes from that read");
  packages('{"devDependencies":{"vue":"3.0.0"}}');
  assert.match(await change(), /added: vue \| removed: react, zod/);
});

test("context shows the branch, the changes and the last subjects, each cut to a line", async () => {
  p.remove(".git");
  assert.match((await p.engine("context")).out, /^repository: none$/m);
  p.commit("x".repeat(300));
  p.write("new.txt", "new");
  const { out } = await p.engine("context");
  assert.match(out, /^repository: branch \S+, 1 uncommitted path\(s\)$/m);
  assert.ok(out.match(/^.*xxx\.\.\.$/m)[0].length <= 110);
  // A project that's a folder of a larger repository shows its own changes.
  mkdirSync(join(p.base, "sibling"));
  writeFileSync(join(p.base, "sibling/theirs.txt"), "theirs\n");
  execFileSync("git", ["-C", p.base, "init", "-q"]);
  renameSync(p.at(".git"), p.at("aside.git"));
  p.env.GIT_CEILING_DIRECTORIES = dirname(p.base);
  const nested = (await p.engine("context")).out;
  assert.ok(nested.includes("uncommitted path") && !nested.includes("sibling"), nested);
  p.env.GIT_CEILING_DIRECTORIES = p.base;
  renameSync(p.at("aside.git"), p.at(".git"));
  rmSync(join(p.base, ".git"), { recursive: true, force: true });
});

// A transcript as Claude Code writes one: an entry a line, oldest first, `minutes` after the start.
const START = Date.parse("2026-01-10T12:00:00Z");
const folder = join(p.base, ".claude/projects", basename(transcriptFolder(p.root)));
let ids = 0;
const line = (minutes, entry) => JSON.stringify({ uuid: `u${ids++}`, timestamp: new Date(START + minutes * 60_000).toISOString(), isSidechain: false, ...entry });
const typed = (minutes, content, more) => line(minutes, { type: "user", origin: { kind: "human" }, message: { role: "user", content }, ...more });
const answer = (minutes, text, more) => line(minutes, { type: "assistant", message: { role: "assistant", stop_reason: "end_turn", content: [{ type: "text", text }] }, ...more });
const compaction = (minutes) => line(minutes, { type: "system", subtype: "compact_boundary", compactMetadata: { trigger: "auto" } });
const transcript = (id, lines) => { mkdirSync(folder, { recursive: true }); writeFileSync(join(folder, `${id}.jsonl`), `${lines.join("\n")}\n`); };
async function context(own, updated = 0) {
  const at = new Date(START + updated * 60_000).toISOString();
  p.write(STATE, JSON.stringify({ update: { at, covered_to: at } }));
  p.env.CLAUDE_CODE_SESSION_ID = own;
  const { code, out } = await read();
  assert.equal(code, 0, out);
  return out;
}

const EARLY = [typed(-200, "before the last update"), answer(-190, "that was written down"), typed(10, "use blue for the buttons"), answer(20, "the buttons are blue")];
const COMPACTED = [...EARLY, compaction(30), typed(40, "/321-Update")];

test("context brings back what was said before a compaction, and leaves out what's still in sight", async () => {
  transcript("own", EARLY);
  assert.match(await context("own"), /said since then: all of it is still in front of you/);
  transcript("own", COMPACTED);
  const out = await context("own");
  assert.match(out, /no longer in front of you: 2 messages, 9 words/);
  assert.match(out, /USER: use blue for the buttons\n\n\[.*\] SESSION: the buttons are blue\n$/);
  assert.ok(!out.includes("before the last update") && !out.includes("/321-Update"));
});

test("context brings back what another session said, whole", async () => {
  transcript("own", COMPACTED);
  transcript("other", [typed(50, "the other session's message"), answer(55, "its answer")]);
  const out = await context("own");
  assert.match(out, /4 messages/);
  assert.ok(out.indexOf("use blue") < out.indexOf("the other session's message"), "oldest first");
  assert.match(await context("other"), /3 messages/, "and the other one gets all of this one's");
});

test("the transcripts are where Claude Code puts them", async () => {
  const [path, name] = process.platform === "win32" ? ["C:\\Code\\my_shop.v2", "c--Code-my-shop-v2"] : ["/srv/my_shop.v2", "-srv-my-shop-v2"];
  assert.equal(basename(transcriptFolder(path)), name);
  transcript("own", COMPACTED);
  transcript("other", [typed(51, "said here", { cwd: p.root }), typed(52, "said in a folder of it", { cwd: p.at("src") }), typed(53, "said on a visit elsewhere", { cwd: p.base })]);
  transcript("unsaid", [typed(54, "said without a place")]);
  const out = await context("own");
  assert.deepEqual([...out.matchAll(/USER: (said .*)/g)].map(([, text]) => text), ["said here", "said in a folder of it", "said on a visit elsewhere", "said without a place"]);
  transcript("unsaid", []);
});

test("context reads what was typed and picked, and nothing Claude Code added", async () => {
  transcript("other", [
    typed(50, [{ type: "text", text: "<ide_opened_file>secret path</ide_opened_file>look at this" }]),
    line(51, { type: "attachment", attachment: { type: "queued_command", origin: { kind: "human" }, prompt: "typed while it worked" } }),
    line(52, { type: "user", toolUseResult: { answers: { "Which color?": "Blue" } }, message: { content: [{ type: "tool_result", content: "x" }] } }),
    typed(53, "<command-message>321-Update is running</command-message>\n<command-name>/321-Update</command-name>\n<command-args>-FULL</command-args>"),
    typed(53.5, "The page shows <command-name>demo</command-name>, so leave it"),
    typed(54, `start ${words(1500)} end`),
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
  for (const there of ["USER: look at this", "USER: typed while it worked", "Which color?\nAnswer: Blue", "USER: /321-Update -FULL", "USER: The page shows <command-name>demo</command-name>, so leave it", "[... 502 words left out ...]", "USER: sent by a program that drives the session"]) assert.ok(out.includes(there), there);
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
  assert.ok(late.includes("the first one after") && late.includes("typed long before it was read") && late.includes("the second one after") && !late.includes("ages ago"));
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
  const next = (await read()).out;
  assert.ok(next.includes("said meanwhile") && !next.includes("said before"), next);
  await passes("the notes from the second read");
  transcript("other", [typed(minutes(0), "said since")]);
  await passes("an update that never ran context");
  assert.match((await read()).out, /said since\n/);

  const queued = line(minutes(-5), { type: "attachment", attachment: { type: "queued_command", origin: { kind: "human" }, prompt: "typed before the read" } });
  await passes("the notes from that read");
  transcript("other", [queued, answer(minutes(1), "read after it")]);
  assert.match((await read()).out, /typed before the read/);

  // One session's read says nothing about what another one saw.
  const covered = () => JSON.parse(p.read(STATE)).update.covered_to;
  const before = covered();
  transcript("other", [typed(minutes(-20), "between two readers")]);
  p.write(STATE, JSON.stringify({ ...JSON.parse(p.read(STATE)), update: { covered_to: new Date(Date.now() - 60_000).toISOString() }, read: undefined }));
  const since = covered();
  assert.ok(before > since);
  p.env.CLAUDE_CODE_SESSION_ID = "second";
  await p.engine("context");
  p.env.CLAUDE_CODE_SESSION_ID = "own";
  await passes("the first reader's notes");
  assert.equal(covered(), since);
  assert.match((await read()).out, /between two readers/);

  p.write(STATE, "{}");
  transcript("other", [typed(minutes(-3 * 24 * 3600), "three days ago")]);
  await passes("a first update that never ran context");
  assert.match((await read()).out, /three days ago/);
});

test("a context that fails records nothing", async () => {
  p.commit();
  transcript("own", [typed(1, "/321-Update")]);
  transcript("other", [typed(5, "said before it broke")]);
  await context("own");
  const [state, index] = [JSON.stringify({ update: { at: new Date(START).toISOString(), covered_to: new Date(START).toISOString() } }), readFileSync(p.at(".git/index"))];
  p.write(STATE, state);
  p.write(".git/index", "broken");
  assert.equal((await p.engine("context")).code, 99);
  assert.equal(p.read(STATE), state);
  writeFileSync(p.at(".git/index"), index);
  await passes("notes from a session that saw nothing");
  assert.match((await read()).out, /said before it broke/);
  p.remove(STATE);
});

test("what was said is in a file, so a cut output loses none of it, and mark clears it away", async () => {
  transcript("own", COMPACTED);
  transcript("other", Array.from({ length: 80 }, (_, i) => typed(50 + i, `message ${i + 1} ${words(100)}`)));
  await context("own");
  const { out } = await p.engine("context");
  assert.ok(out.length < 2000, `${out.length} characters`);
  assert.ok(out.split("\n").slice(0, 5).join("\n").includes(`82 messages, 8169 words, all of them in ${SAID}`), out);
  const said = p.read(SAID);
  for (let i = 1; i <= 80; i++) assert.ok(said.includes(`USER: message ${i} word`), `message ${i}`);
  await passes("the notes from that file");
  assert.ok(!p.has(SAID));
});

test("context finds the transcripts where Claude Code's own setting puts them", async () => {
  const [usual, moved] = [join(p.base, ".claude"), join(p.base, "claude-work")];
  transcript("other", [typed(5, "said in the other folder")]);
  renameSync(usual, moved);
  assert.doesNotMatch(await context("own"), /said in the other folder/);
  p.env.CLAUDE_CONFIG_DIR = moved;
  assert.match(await context("own"), /said in the other folder/);
  p.env.CLAUDE_CONFIG_DIR = "";
  renameSync(moved, usual);
});

test("context says so when this session's transcript doesn't read, or when no update is on record", async () => {
  transcript("other", []);
  transcript("own", ['{"kind":"something new"}']);
  assert.match(await context("own"), /no transcript here that reads/);
  assert.match(await context("nowhere"), /no transcript here that reads/);
  p.write(STATE, "{}");
  assert.match((await p.engine("context")).out, /no update on record here, so this covers the last 7 days/);
});
