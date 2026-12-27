// transcript.mjs - what was said in this project since the last update, read back from the transcripts
// Claude Code already keeps on disk. Only an update reads them, so a session at work pays nothing.
// The format is Claude Code's own and can change, so a transcript that reads as empty is reported.

import { Buffer } from "node:buffer";
import { closeSync, existsSync, fstatSync, openSync, readdirSync, readSync, statSync } from "node:fs";
import { join } from "node:path";

import { ROOT, transcriptFolder } from "./paths.mjs";
import { sessionId } from "./state.mjs";
import { shorten, wordCount } from "./text.mjs";

const CHUNK_BYTES = 4 << 20;
// A PC's clock can be set back, so an entry can sit a little out of order.
const SLACK_MS = 60 * 60_000;
// What people type stays whole. A pasted log or file counts for its opening and its end.
const MESSAGE_WORDS = 1000;
// Past this the closing answers get cut. The longest stretch between two updates so far came to about as much.
const ALL_WORDS = 50_000;

// The file's lines from the last one back, so a transcript of 2 GB costs only its newest part.
function* newestFirst(file) {
  const fd = openSync(file, "r");
  try {
    let at = fstatSync(fd).size;
    let rest = Buffer.alloc(0);
    while (at > 0) {
      const chunk = Buffer.allocUnsafe(Math.min(CHUNK_BYTES, at));
      at -= chunk.length;
      readSync(fd, chunk, 0, chunk.length, at);
      const block = Buffer.concat([chunk, rest]);
      // What comes before the first line break belongs to a line that starts further back.
      const start = at === 0 ? 0 : block.indexOf("\n") + 1;
      if (at > 0 && start === 0) { rest = block; continue; }
      yield* block.subarray(start).toString("utf8").split("\n").reverse();
      rest = block.subarray(0, start);
    }
  } finally { closeSync(fd); }
}

const textOf = (content) => (typeof content === "string" ? content : (content ?? []).filter((c) => c.type === "text").map((c) => c.text).join("\n"));

// A typed message as the user saw it: a slash command in one line, and nothing the editor added. A command
// opens with its tags. Further on, they're part of what was typed.
function typed(content) {
  const text = textOf(content).replace(/<(system-reminder|ide_\w+)>[\s\S]*?<\/\1>/g, "").trim();
  const command = text.match(/^(?:<command-message>[^]*?<\/command-message>\s*)?<command-name>([^]*?)<\/command-name>/)?.[1];
  return command ? `${command} ${text.match(/<command-args>([\s\S]*?)<\/command-args>/)?.[1] ?? ""}`.trim() : text;
}

// The lines worth parsing: messages, a form's answers, a turn's closing answer, a compaction.
const MARKS = ['"queued_command"', '"answers":{', '"end_turn"', '"compact_boundary"'];
const worthParsing = (line) => MARKS.some((m) => line.includes(m)) || (line.includes('"type":"user"') && !line.includes('"tool_result"'));

// A message a person typed says so. One from a program that drives the session names no origin, and
// neither does what Claude Code adds on its own, so that is told apart by its flags and its opening.
const ADDED = /^\s*(<command-name>|<local-command-|\[Request interrupted)/;
function message(entry) {
  const from = entry.attachment?.type === "queued_command" ? entry.attachment : entry.type === "user" ? entry : null;
  const content = from?.prompt ?? from?.message?.content;
  const added = from?.origin ? from.origin.kind !== "human" : from?.isMeta || entry.isCompactSummary || ADDED.test(textOf(content));
  return added ? "" : typed(content);
}

function said(entry) {
  if (entry.toolUseResult?.answers) return { who: "user", text: Object.entries(entry.toolUseResult.answers).map(([q, a]) => `${q}\nAnswer: ${a}`).join("\n") };
  if (entry.type !== "assistant") return { who: "user", text: message(entry) };
  return { who: "session", text: entry.message?.stop_reason === "end_turn" ? textOf(entry.message.content).trim() : "" };
}

// Whole up to ALL_WORDS. Past it the closing answers are cut evenly, since what the notes lack can sit in
// any of them, and what the user said stays.
function fit(rows) {
  let cut = rows;
  for (const limit of [Infinity, 600, 400, 200, 100]) {
    cut = rows.map((r) => ({ ...r, text: shorten(r.text, r.who === "user" ? MESSAGE_WORDS : limit) }));
    if (cut.reduce((n, r) => n + wordCount(r.text), 0) <= ALL_WORDS) break;
  }
  return cut;
}

// What this project's sessions said after `since`, oldest first. This session still has in front of
// it what came after its last compaction, so that part is left out. `found` says whether its own
// transcript is there and reads, since the message that started the update has to be in it.
export function saidSince(since) {
  const dir = transcriptFolder(ROOT);
  const own = `${sessionId()}.jsonl`;
  const rows = new Map();
  const inSight = new Set();
  let found = false;
  for (const name of existsSync(dir) ? readdirSync(dir).filter((n) => n.endsWith(".jsonl")) : []) {
    const file = join(dir, name);
    if (statSync(file).mtimeMs <= since) continue;
    let visible = name === own;
    let answered = Infinity;
    for (const line of newestFirst(file)) {
      if (!worthParsing(line)) continue;
      let entry;
      try { entry = JSON.parse(line); } catch { continue; }
      const at = Date.parse(entry.timestamp);
      if (entry.type === "assistant" && at < since - SLACK_MS) break;
      if (entry.subtype === "compact_boundary") visible = false;
      // A queued message carries when it was typed. It was read later, before the answer after it.
      const read = entry.attachment ? Math.max(at, answered) : at;
      if (entry.type === "assistant") answered = at;
      const row = said(entry);
      if (entry.isSidechain || !row.text) continue;
      if (name === own) found = true;
      if (visible) inSight.add(entry.uuid);
      else if (read >= since) rows.set(entry.uuid, { at, ...row });
    }
  }
  // A forked session's file repeats what it started from, which can be in sight here.
  for (const id of inSight) rows.delete(id);
  // At the same moment, a question goes before an answer.
  const turn = (row) => (row.who === "user" ? 0 : 1);
  return { rows: fit([...rows.values()].reverse().sort((a, b) => a.at - b.at || turn(a) - turn(b))), found };
}
