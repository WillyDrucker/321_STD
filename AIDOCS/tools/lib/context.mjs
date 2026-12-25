// context.mjs - where an update starts, backing the `context` command: when the notes were last
// updated, what came since in the dependencies and the repository, and what was said since then
// that this session no longer has in front of it. It notes when it read, for mark to go by.

import { dependencyChange } from "./dependencies.mjs";
import { gitRead } from "./git.mjs";
import { repoRoot } from "./paths.mjs";
import { coveredTo, loadState, saveState, sessionId } from "./state.mjs";
import { localTime, plural, wordCount } from "./text.mjs";
import { saidSince } from "./transcript.mjs";

const STATUS_LINES = 20;
const LOG_LINES = 10;
// A subject's opening says what landed. Some projects write a whole report into one, and
// ten of those printed in full cost more than the files the pass reads.
const SUBJECT_CHARS = 100;
const clip = (line) => (line.length > SUBJECT_CHARS ? `${line.slice(0, SUBJECT_CHARS - 3)}...` : line);

function repositoryLines(root) {
  try { gitRead(root, ["rev-parse", "--is-inside-work-tree"]); }
  catch { return ["repository: none"]; }
  let branch = "detached or unborn";
  try { branch = gitRead(root, ["symbolic-ref", "--short", "HEAD"]).trim(); } catch { /* best-effort */ }
  const status = gitRead(root, ["status", "--porcelain"]).trimEnd().split("\n").filter(Boolean);
  const out = [`repository: branch ${branch}, ${status.length} uncommitted path(s)`];
  for (const line of status.slice(0, STATUS_LINES)) out.push(`  ${line}`);
  if (status.length > STATUS_LINES) out.push(`  (+${status.length - STATUS_LINES} more)`);
  let log = "(no commits yet)";
  try { log = gitRead(root, ["log", "--oneline", `-${LOG_LINES}`]).trimEnd() || log; } catch { /* unborn branch */ }
  out.push("recent commits:");
  for (const line of log.split("\n")) out.push(`  ${clip(line)}`);
  return out;
}

// The count comes first and the messages last, so output a tool cuts short still says what's missing.
export function cmdContext() {
  const state = loadState();
  const read = { at: new Date().toISOString(), by: sessionId() };
  const last = Date.parse(state.updatesession?.last_committed_at);
  const { rows, found } = saidSince(coveredTo(state));
  saveState({ ...state, conversation: { ...state.conversation, read } });
  console.log(last ? `notes: last updated ${localTime(last)}` : "notes: no update on record here, so this covers the last 7 days");
  if (rows.length > 0) {
    const words = rows.reduce((n, r) => n + wordCount(r.text), 0);
    console.log(`said since then, and no longer in front of you: ${rows.length} ${plural(rows.length, "message", "messages")}, ${words} words, at the end of this output. Read them all.`);
  } else console.log(found ? "said since then: all of it is still in front of you." : "said since then: this session has no transcript here that reads, so go by what you have in front of you.");
  const change = dependencyChange(state);
  if (change) console.log(change);
  for (const line of repositoryLines(repoRoot())) console.log(line);
  for (const r of rows) console.log(`\n[${localTime(r.at)}] ${r.who.toUpperCase()}: ${r.text}`);
}
