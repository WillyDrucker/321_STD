// mutators.mjs - pure section mutations for the memory / session / backlog files. Each
// takes file content plus the op's fields and returns new content, with no I/O, so commit
// simulates every op before it writes. lifoInsert prepends, overwriteSection replaces a
// body, and amendBullet / dropBullet / amendText / confirmSection touch one exact spot.

import { isPlaceholderBody, slugify } from "./markdown.mjs";

// Locate a "## <heading>" section. Returns the heading line index and the index
// of the first line after its body (the next "## " heading or "---" divider, or
// end of file). null when the heading is absent.
function sectionLines(lines, heading) {
  const head = lines.findIndex((l) => l.trim() === `## ${heading}`);
  if (head < 0) return null;
  let end = lines.length;
  for (let i = head + 1; i < lines.length; i++) {
    if (/^## /.test(lines[i]) || lines[i].trim() === "---") { end = i; break; }
  }
  return { head, end };
}

// Insert a bullet at the top of a LIFO list (newest on top), dropping any
// "(no entries yet ...)" placeholder. A bullet with EXTENDED detail renders with
// the [+] marker (- [+] <text>), whose anchor is slugify(text) with no link.
// Serves SESSION / MEMORY LIFO and BACKLOG.
export function lifoInsert(content, heading, bullet, extended = false) {
  const lines = content.split("\n");
  const sec = sectionLines(lines, heading);
  if (!sec) throw new Error(`section "## ${heading}" not found`);
  const existing = lines.slice(sec.head + 1, sec.end).filter((l) => l.startsWith("- "));
  const block = ["", extended ? `- [+] ${bullet}` : `- ${bullet}`, ...existing, ""];
  return [...lines.slice(0, sec.head + 1), ...block, ...lines.slice(sec.end)].join("\n");
}

// Replace a section's whole body with new prose. Serves Current State and Big-6
// gap-fill (which is just overwriting the "(fill in ...)" placeholder).
export function overwriteSection(content, heading, body) {
  const lines = content.split("\n");
  const sec = sectionLines(lines, heading);
  if (!sec) throw new Error(`section "## ${heading}" not found`);
  const block = ["", ...body.split("\n"), ""];
  return [...lines.slice(0, sec.head + 1), ...block, ...lines.slice(sec.end)].join("\n");
}

// Find ONE bullet in a section by `match`: the bullet's text (after "- " or
// "- [+] ") starts with it verbatim, or its slug starts with slugify(match).
// Zero or several hits throw, so a targeted edit can never land on the wrong line.
function findBullet(lines, sec, heading, match) {
  const want = slugify(match);
  const hits = [];
  for (let i = sec.head + 1; i < sec.end; i++) {
    if (!lines[i].startsWith("- ")) continue;
    const text = lines[i].replace(/^- (\[\+\] )?/, "");
    if (text.startsWith(match) || (want && slugify(text).startsWith(want))) hits.push(i);
  }
  if (hits.length === 1) return hits[0];
  const how = hits.length === 0 ? "matched no bullet" : `matched ${hits.length} bullets`;
  throw new Error(`"${match}" ${how} in "## ${heading}"`);
}

// Rewrite one bullet in place, keeping its seat and its [+] marker: the fix for a
// bullet the run proved wrong, so a correction never re-emits its section or
// buries the old text under a newer bullet. Serves LIFO, Current State, BACKLOG.
export function amendBullet(content, heading, match, bullet) {
  const lines = content.split("\n");
  const sec = sectionLines(lines, heading);
  if (!sec) throw new Error(`section "## ${heading}" not found`);
  const at = findBullet(lines, sec, heading, match);
  lines[at] = lines[at].startsWith("- [+] ") ? `- [+] ${bullet}` : `- ${bullet}`;
  return lines.join("\n");
}

// Remove one bullet, handing the removed line back so commit can archive it
// (move, not delete). A [+] bullet's sub-section leaves by its own EXTENDED drop
// in the same staging - commit refuses the drop without it.
export function dropBullet(content, heading, match) {
  const lines = content.split("\n");
  const sec = sectionLines(lines, heading);
  if (!sec) throw new Error(`section "## ${heading}" not found`);
  const at = findBullet(lines, sec, heading, match);
  const [removed] = lines.splice(at, 1);
  return { content: lines.join("\n"), removed };
}

// Rewrite one exact passage inside a section, the rest byte for byte: a Big-6 sentence a
// run proved wrong, or a clause of a long bullet, with nothing retyped. `find` must occur
// exactly once in the section, so the edit can never land on the wrong text.
export function amendText(content, heading, find, replacement) {
  const lines = content.split("\n");
  const sec = sectionLines(lines, heading);
  if (!sec) throw new Error(`section "## ${heading}" not found`);
  const body = lines.slice(sec.head + 1, sec.end).join("\n");
  const hits = body.split(find).length - 1;
  if (hits !== 1) {
    const shown = find.length > 60 ? `${find.slice(0, 57)}...` : find;
    throw new Error(`"${shown}" ${hits === 0 ? "matched no text" : `matched ${hits} times`} in "## ${heading}"`);
  }
  const next = body.replace(find, () => replacement);
  return [...lines.slice(0, sec.head + 1), ...next.split("\n"), ...lines.slice(sec.end)].join("\n");
}

// Leave a section exactly as it is, after checking it exists and is filled: a -FULL
// re-walk that found a code-bound Big-6 section still true confirms it, which counts
// toward the drift mark without retyping the body. A placeholder cannot be confirmed.
export function confirmSection(content, heading) {
  const lines = content.split("\n");
  const sec = sectionLines(lines, heading);
  if (!sec) throw new Error(`section "## ${heading}" not found`);
  if (isPlaceholderBody(lines.slice(sec.head + 1, sec.end).join("\n").trim())) {
    throw new Error(`"## ${heading}" is still a placeholder - fill it with overwrite_section`);
  }
  return content;
}

// Overwrite Current State. The outgoing snapshot is DISCARDED, never demoted into LIFO:
// state is replaced each pass, and a fact that became an event is a lifo_insert by
// judgment. FRICTION: an engine that demoted the snapshot made SESSION assert a dead
// stack through an entire framework migration.
export function overwriteCurrentState(content, body) {
  return overwriteSection(content, "Current State", body);
}
