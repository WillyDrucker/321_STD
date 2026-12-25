// notes.mjs - what the notes have to look like: the sections each one has, and how long each part may
// get. A lost section stops doctor and mark. The limits are mark's alone, since only an update has
// someone there to act on them.

import { bulletExtendedAnchor, findLifoSubsectionBounds, findSectionBounds, headingsIn, isPlaceholder, slugify } from "./markdown.mjs";
import { notePath, readNote } from "./paths.mjs";
import { wordCount } from "./text.mjs";

// Each note, with the sections a session or a script looks for in it.
export const NOTES = {
  SESSION: ["Current State", "LIFO"],
  SESSION_EXTENDED: ["LIFO"],
  MEMORY: ["Overview", "Stack", "Architecture", "Environment", "Pipeline", "Conventions"],
  BACKLOG: ["Next"],
  IDEAS: ["Ideas"],
};

// Sessions read the notes again and again, so what's long costs its words each time.
const PAGE_WORDS = 500;
const BULLET_WORDS = 60;
const ENTRY_WORDS = 150;
const MEMORY_WORDS = 2000;

// How many of the newest bullets an update records, each by its opening, so the next one can tell
// which are new.
const RECORDED = 8;
const SLUG_CHARS = 60;

const linesOf = (text) => text.split(/\r?\n/);
const textOf = (bullet) => bullet.replace(/^- (\[\+\]\s+)?/, "");
const slugOf = (bullet) => slugify(textOf(bullet)).slice(0, SLUG_CHARS);
const quote = (text) => `"${text.split(/\s+/).slice(0, 8).join(" ")}"`;
const repeated = (list) => [...new Set(list.filter((v, i) => list.indexOf(v) !== i))];

// A section's lines, without blank ones, the divider after it and the placeholder of an empty one. A
// placeholder that was left above an entry counts as a line.
function linesIn(text, section) {
  const lines = linesOf(text);
  const at = findSectionBounds(lines, section);
  const body = at ? lines.slice(at.startIdx + 1, at.endIdx).filter((line) => line.trim() && line.trim() !== "---") : [];
  return body.length === 1 && isPlaceholder(body[0]) ? [] : body;
}
const bulletsIn = (text, section) => linesIn(text, section).filter((line) => line.startsWith("- "));

// A note that's gone, a section it lost, or a [+] bullet whose entry is missing.
export function checkShape(index) {
  const issues = [];
  for (const [note, sections] of Object.entries(NOTES)) {
    const text = readNote(index, note);
    if (text === null) { issues.push(`${note}: there's no file at ${notePath(index, note)}`); continue; }
    // A file in another encoding reads with this character in it, and the next write would make that last.
    if (text.includes("\uFFFD")) issues.push(`${note}: some of its characters are damaged. Put them right, and save it as UTF-8`);
    // Bold or plain, since a document's author picks how it looks.
    if (!/^(\*\*)?Purpose:/m.test(text)) issues.push(`${note}: missing its Purpose line`);
    const lines = linesOf(text);
    for (const section of sections) {
      const at = findSectionBounds(lines, section);
      if (!at) issues.push(`${note}: missing ## ${section}`);
      else if (findSectionBounds(lines.slice(at.endIdx), section)) issues.push(`${note}: ## ${section} is there twice, and only the first one counts. Make them one`);
    }
  }
  if (issues.length > 0) return issues;
  const entries = linesOf(readNote(index, "SESSION_EXTENDED"));
  return bulletsIn(readNote(index, "SESSION"), "LIFO").map(bulletExtendedAnchor)
    .filter((anchor) => anchor && !findLifoSubsectionBounds(entries, anchor))
    .map((anchor) => `SESSION: the [+] bullet "${anchor}" has no ### entry in SESSION_EXTENDED`);
}

// Current State is rewritten at every update, so its limit holds for all of it.
function checkPage(session) {
  const size = wordCount(linesIn(session, "Current State").join(" "));
  return size > PAGE_WORDS ? [`SESSION: Current State is ${size} words long, and the limit is ${PAGE_WORDS}. Rewrite it as one page, and move what it no longer needs to the log or MEMORY.`] : [];
}

// The bullets above the newest one the last update recorded. When none of those is left to find, the top
// of the log stands in. With no record at all, as in a fresh copy on another PC, nothing counts as new.
function newBullets(bullets, recorded) {
  if (recorded === null) return [];
  if (recorded.length === 0) return bullets;
  const at = bullets.findIndex((bullet) => recorded.includes(slugOf(bullet)));
  return bullets.slice(0, at === -1 ? RECORDED : at);
}

// What a hand edit gets wrong: a bullet over several lines, which the archive step would cut in
// two, an entry whose bullet is gone, a headline used twice, which would archive the wrong entry,
// and a new bullet or entry past its limit.
function checkLog(session, extended, recorded) {
  const issues = [];
  const bullets = bulletsIn(session, "LIFO");
  for (const line of linesIn(session, "LIFO")) {
    if (!line.startsWith("- ")) issues.push(`SESSION: ${quote(line)} is in the log but is not a bullet. Keep each bullet on one line.`);
  }
  const anchors = bullets.map(bulletExtendedAnchor).filter(Boolean);
  const headings = headingsIn(linesIn(extended, "LIFO"), "###");
  for (const heading of headings) {
    if (!anchors.includes(slugify(heading))) issues.push(`SESSION_EXTENDED: ${quote(heading)} has no [+] bullet in the log. Add the bullet or take the entry out.`);
  }
  for (const name of new Set([...repeated(anchors), ...repeated(headings.map(slugify))])) issues.push(`SESSION: the headline ${name} is used twice. Reword one, in its bullet and its entry.`);
  const lines = linesOf(extended);
  for (const bullet of newBullets(bullets, recorded)) {
    const size = wordCount(textOf(bullet));
    if (size > BULLET_WORDS) issues.push(`SESSION: ${quote(textOf(bullet))} is ${size} words long, and the limit is ${BULLET_WORDS}. Shorten it, or move the detail to an EXTENDED entry.`);
    const anchor = bulletExtendedAnchor(bullet);
    const entry = anchor && findLifoSubsectionBounds(lines, anchor);
    const depth = entry ? wordCount(lines.slice(entry.startIdx + 1, entry.endIdx).join(" ")) : 0;
    if (entry && depth === 0) issues.push(`SESSION_EXTENDED: ${quote(textOf(bullet))} has a heading and no text. Tell its story there, or take the [+] and the heading out.`);
    if (depth > ENTRY_WORDS) issues.push(`SESSION_EXTENDED: ${quote(textOf(bullet))} is ${depth} words long, and the limit is ${ENTRY_WORDS}. Shorten it.`);
  }
  return issues;
}

function checkMemory(memory) {
  const size = wordCount(memory);
  return size > MEMORY_WORDS ? [`MEMORY is ${size} words long, and the limit is ${MEMORY_WORDS}. Take out what the code or a rule already says, and give a topic that needs more room a document of its own.`] : [];
}

// BACKLOG and IDEAS are one list each and stay short on purpose, so this holds for every entry. Under a
// heading of its own, an entry would get past it.
function checkList(note, text, more = () => []) {
  const [section] = NOTES[note];
  const extra = headingsIn(linesOf(text)).filter((heading) => slugify(heading) !== slugify(section));
  return [
    ...extra.map((heading) => `${note}: the heading ${quote(heading)} is one too many. Every entry belongs under ## ${section}.`),
    ...linesIn(text, section).flatMap((line) => {
      if (!line.startsWith("- ")) return [`${note}: ${quote(line)} is not a bullet. Keep each entry on one line.`];
      const size = wordCount(textOf(line));
      return size > BULLET_WORDS ? [`${note}: ${quote(textOf(line))} is ${size} words long, and the limit is ${BULLET_WORDS}. Shorten it, or give the detail a document of its own.`] : more(line);
    }),
  ];
}
// "Done when" as the start of a sentence, with a word after it.
const SAYS_WHEN = /(?:^|[^\w\s,]\s*)Done when[^\p{L}\p{N}?]+[\p{L}\p{N}]/u;
const withoutEnd = (entry) => (SAYS_WHEN.test(textOf(entry)) ? [] : [`BACKLOG: ${quote(textOf(entry))} doesn't say when it's done. End it with "Done when ...". As long as that isn't clear, it belongs in IDEAS.`]);

// `recorded` holds the openings of the log's newest bullets at the last update.
export function checkLimits(index, recorded) {
  const [session, extended, memory, backlog, ideas] = Object.keys(NOTES).map((note) => readNote(index, note));
  return [...checkPage(session), ...checkLog(session, extended, recorded), ...checkMemory(memory), ...checkList("BACKLOG", backlog, withoutEnd), ...checkList("IDEAS", ideas)];
}

export const newestBullets = (index) => bulletsIn(readNote(index, "SESSION"), "LIFO").slice(0, RECORDED).map(slugOf);
