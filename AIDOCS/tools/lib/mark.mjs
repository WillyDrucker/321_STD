// mark.mjs - closes an update once the notes are edited, backing the `mark` command. It checks
// SESSION, MEMORY and their EXTENDED files, moves what runs past the caps into the archive, clears
// archives after 30 days, and records the update. A broken note or new text past its word limit
// stops it before a write.

import { readFileSync } from "node:fs";

import { archiveOldest, clearOldArchives } from "./archive.mjs";
import { dependencyNames } from "./dependencies.mjs";
import { checkNotes } from "./doctorIntegrity.mjs";
import { bulletExtendedAnchor, findLifoSubsectionBounds, findSectionBounds, isPlaceholderBody, slugify } from "./markdown.mjs";
import { resolveFile } from "./paths.mjs";
import { coveredTo, loadState, saveState, sessionId } from "./state.mjs";
import { cmdSyncBacklog } from "./syncBacklogIssue.mjs";
import { plural, wordCount } from "./text.mjs";

const LANES = { updatesession: "updatesession.session", updatememory: "updatememory.memory" };

// The notes are read at every update, so long ones cost their words again each time.
const PAGE_WORDS = 500;
const BULLET_WORDS = 60;
const ENTRY_WORDS = 150;

// How many of the newest bullets an update records, each by its opening, so the next one can tell
// which are new.
const RECORDED = 8;
const SLUG_CHARS = 60;

const textOf = (bullet) => bullet.replace(/^- (\[\+\]\s+)?/, "");
const slugOf = (bullet) => slugify(textOf(bullet)).slice(0, SLUG_CHARS);
const quote = (text) => `"${text.split(/\s+/).slice(0, 8).join(" ")}"`;
const repeated = (list) => [...new Set(list.filter((v, i) => list.indexOf(v) !== i))];

// The log's lines, blank ones and the placeholder of an empty log left out.
function logLines(content) {
  const lines = content.split(/\r?\n/);
  const log = findSectionBounds(lines, "lifo");
  const body = lines.slice(log.startIdx + 1, log.endIdx).filter((l) => l.trim());
  return isPlaceholderBody(body.join("\n")) ? [] : body;
}

// The bullets above the newest one the last update recorded. When none of those is left to find,
// the top of the log stands in, and with no record at all (another PC's fresh copy) nothing counts
// as new, so older bullets are never held to a limit that came later.
function newBullets(bullets, recorded) {
  if (recorded === null) return [];
  if (recorded.length === 0) return bullets;
  const at = bullets.findIndex((b) => recorded.some((slug) => slugOf(b).startsWith(slug.slice(0, SLUG_CHARS))));
  return bullets.slice(0, at === -1 ? RECORDED : at);
}

// Current State is rewritten at every update, so its limit holds for all of it.
function checkPage(session) {
  const lines = session.split(/\r?\n/);
  const page = findSectionBounds(lines, "current-state");
  if (!page) return [];
  const size = wordCount(lines.slice(page.startIdx + 1, page.endIdx).filter((l) => l.trim() !== "---").join(" "));
  if (size <= PAGE_WORDS) return [];
  return [`updatesession.session: Current State is ${size} words long, and the limit is ${PAGE_WORDS}. Rewrite it as one page, and move what it no longer needs to the log, MEMORY or BACKLOG.`];
}

// What a hand edit gets wrong: a bullet over several lines, which the archive step would cut in
// two, an entry whose bullet is gone, a headline used twice, which would archive the wrong entry,
// and a new bullet or entry past its limit.
function checkLane(key, bullets, log, extended, recorded) {
  const issues = [];
  for (const line of log) {
    if (!line.startsWith("- ")) issues.push(`${key}: ${quote(line)} is in the log but is not a bullet. Keep each bullet on one line.`);
  }
  const anchors = bullets.map(bulletExtendedAnchor).filter(Boolean);
  const headings = logLines(extended).map((l) => l.match(/^###\s+(.+?)\s*$/)?.[1]).filter(Boolean);
  for (const heading of headings) {
    if (!anchors.includes(slugify(heading))) issues.push(`${key}_extended: ${quote(heading)} has no [+] bullet in the log. Add the bullet or take the entry out.`);
  }
  for (const name of new Set([...repeated(anchors), ...repeated(headings.map(slugify))])) issues.push(`${key}: the headline ${name} is used twice. Reword one, in its bullet and its entry.`);
  const lines = extended.split(/\r?\n/);
  for (const bullet of newBullets(bullets, recorded)) {
    const size = wordCount(textOf(bullet));
    if (size > BULLET_WORDS) issues.push(`${key}: ${quote(textOf(bullet))} is ${size} words long, and the limit is ${BULLET_WORDS}. Shorten it, or move the detail to an EXTENDED entry.`);
    const anchor = bulletExtendedAnchor(bullet);
    const entry = anchor && findLifoSubsectionBounds(lines, anchor);
    const depth = entry ? wordCount(lines.slice(entry.startIdx + 1, entry.endIdx).join(" ")) : 0;
    if (depth > ENTRY_WORDS) issues.push(`${key}_extended: ${quote(textOf(bullet))} is ${depth} words long, and the limit is ${ENTRY_WORDS}. Shorten it.`);
  }
  return issues;
}

export function cmdMark(index) {
  const state = loadState();
  const issues = checkNotes(index);
  const newest = {};
  // A missing file or section is reported alone, since the log can't be read without it.
  if (issues.length === 0) {
    for (const [lane, key] of Object.entries(LANES)) {
      const [main, extended] = [key, `${key}_extended`].map((k) => readFileSync(resolveFile(index, k), "utf8"));
      const log = logLines(main);
      const bullets = log.filter((l) => l.startsWith("- "));
      if (key === LANES.updatesession) issues.push(...checkPage(main));
      issues.push(...checkLane(key, bullets, log, extended, state[lane]?.recent_captured ?? null));
      newest[lane] = bullets.slice(0, RECORDED).map(slugOf);
    }
  }
  if (issues.length) {
    console.error("mark: fix these and run it again. Nothing was recorded.");
    for (const i of issues) console.error(`  - ${i}`);
    process.exit(13);
  }

  archiveOldest(index, Object.values(LANES));
  const cleared = clearOldArchives(index);
  if (cleared) console.log(`mark: cleared ${cleared} archive ${plural(cleared, "file", "files")} older than 30 days.`);
  // context compares the packages with these next time. A package.json that can't be read right now
  // keeps the last list.
  const dependencies = dependencyNames() ?? state.updatememory?.dependencies;
  const now = new Date().toISOString();
  // The next update reads on from where this session's context did, since a message can land while
  // the notes are written. A session that read nothing covers nothing, so the start stays.
  const read = state.conversation?.read;
  state.conversation = { covered_to: read?.by === sessionId() ? read.at : new Date(coveredTo(state)).toISOString() };
  for (const lane of Object.keys(LANES)) {
    state[lane] = { runs: (state[lane]?.runs || 0) + 1, last_committed_at: now, recent_captured: newest[lane] };
  }
  state.updatememory.dependencies = dependencies;
  saveState(state);
  console.log("mark: the update is recorded.");
  if (index.integrations?.backlog_issue) cmdSyncBacklog(index);
}
