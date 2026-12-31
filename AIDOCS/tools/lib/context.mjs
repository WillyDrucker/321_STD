// context.mjs - where an update starts, backing the `context` command: when the notes were last
// updated, what came since in the dependencies and the repository, and what was said since then
// that this session no longer has in front of it. It notes what it read and when, for mark to go by.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

import { dependencyChange, dependencyNames } from "./dependencies.mjs";
import { gitRead } from "./git.mjs";
import { fromRoot, ROOT, SAID } from "./paths.mjs";
import { coveredTo, loadState, saveState, sessionId } from "./state.mjs";
import { clip, localTime, plural, wordCount } from "./text.mjs";
import { saidSince } from "./transcript.mjs";

// What another session says can take a moment to reach its transcript.
const WRITTEN_MS = 5_000;
const STATUS_LINES = 20;
const LOG_LINES = 10;
// A subject's opening says what landed. Some projects write a whole report into one, and
// ten of those printed in full cost more than the files the pass reads.
const SUBJECT_CHARS = 100;

function repositoryLines() {
  try { gitRead(ROOT, ["rev-parse", "--is-inside-work-tree"]); }
  catch { return ["repository: none"]; }
  let branch = "detached or unborn";
  try { branch = gitRead(ROOT, ["symbolic-ref", "--short", "HEAD"]).trim(); } catch { /* best-effort */ }
  const status = gitRead(ROOT, ["status", "--porcelain", "--", "."]).trimEnd().split("\n").filter(Boolean);
  const out = [`repository: branch ${branch}, ${status.length} uncommitted path(s)`];
  for (const line of status.slice(0, STATUS_LINES)) out.push(`  ${line}`);
  if (status.length > STATUS_LINES) out.push(`  (+${status.length - STATUS_LINES} more)`);
  let log = "(no commits yet)";
  try { log = gitRead(ROOT, ["log", "--oneline", `-${LOG_LINES}`]).trimEnd() || log; } catch { /* unborn branch */ }
  out.push("recent commits:");
  for (const line of log.split("\n")) out.push(`  ${clip(line, SUBJECT_CHARS)}`);
  return out;
}

// What was said goes in a file, since a session often cuts a long output short, and mark counts all of it as read.
// The record comes last, so a failure on the way records nothing.
export function cmdContext() {
  const state = loadState();
  const dependencies = dependencyNames();
  const read = { at: new Date(Date.now() - WRITTEN_MS).toISOString(), by: sessionId(), dependencies };
  const last = Date.parse(state.update?.at);
  const from = coveredTo(state);
  const { rows, found } = saidSince(from);
  const repository = repositoryLines();
  console.log(last ? `notes: last updated ${localTime(last)}, with what was said until ${localTime(from)}` : "notes: no update on record here, so this covers the last 7 days");
  if (rows.length > 0) {
    mkdirSync(dirname(fromRoot(SAID)), { recursive: true });
    writeFileSync(fromRoot(SAID), rows.map((r) => `[${localTime(r.at)}] ${r.who.toUpperCase()}: ${r.text}\n`).join("\n"), "utf8");
    const words = rows.reduce((n, r) => n + wordCount(r.text), 0);
    console.log(`said since then, and no longer in front of you: ${rows.length} ${plural(rows.length, "message", "messages")}, ${words} words, all of them in ${SAID}. Read that file to its end.`);
  } else console.log(found ? "said since then: all of it is still in front of you." : "said since then: this session has no transcript here that reads, so go by what you have in front of you.");
  const change = dependencyChange(state.update?.dependencies, dependencies);
  if (change) console.log(change);
  for (const line of repository) console.log(line);
  saveState({ ...state, read });
}
