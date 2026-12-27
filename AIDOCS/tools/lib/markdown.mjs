// markdown.mjs - how the notes are read: a heading's slug, where a section or an entry of the log starts and
// ends, and which entry a [+] bullet stands for. The two pair by the headline's slug, never by a written
// link. No I/O.

// "Memory Track Flags" and "Memory_Track_Flags" -> "memory-track-flags", in any script.
export const slugify = (text) => text.toLowerCase().replaceAll("_", " ").replace(/[^\p{L}\p{N}\s-]/gu, "").trim().replace(/\s+/g, "-");

// The line a template puts in an empty section, like "(no entries yet ...)" or "(fill in - hint)".
export const isPlaceholder = (line) => /^\(\s*(none|no|fill in|optional)\b.*\)\s*$/i.test(line);

// The lines with those of a code block blanked, so a heading in an example isn't taken for one. As
// Markdown has it, ```this``` on one line opens no block, and only a bare fence closes one. A line may
// still carry its \r.
export function outsideCode(lines) {
  let fence = null;
  return lines.map((line) => {
    const [, mark, rest] = line.match(/^\s*(`{3,}(?!.*`)|~{3,})([^]*)$/) ?? [];
    const inside = fence !== null || mark !== undefined;
    if (fence === null) fence = mark ?? null;
    else if (mark?.startsWith(fence) && rest.trim() === "") fence = null;
    return inside ? "" : line;
  });
}

const headingIn = (line, marks) => line.match(new RegExp(`^${marks}\\s+(.+?)\\s*$`))?.[1];

// Every heading of one level in order.
export const headingsIn = (lines, marks = "##") => outsideCode(lines).flatMap((line) => headingIn(line, marks) ?? []);

// From a heading's line to the next one of its level or above, as { start, end } with the end not in it, or
// null when no heading between two lines has the slug.
function boundsOf(all, marks, slug, { start: from, end: to } = { start: -1, end: all.length }) {
  const lines = outsideCode(all);
  const first = (after, fits) => lines.findIndex((line, i) => i > after && i < to && fits(line));
  const start = first(from, (line) => { const heading = headingIn(line, marks); return heading !== undefined && slugify(heading) === slug; });
  if (start === -1) return null;
  const end = first(start, (line) => new RegExp(`^#{2,${marks.length}}\\s`).test(line));
  return { start, end: end === -1 ? to : end };
}

// A `## ` section by its name, and a `### ` entry of the log by its slug.
export const sectionBounds = (lines, name) => boundsOf(lines, "##", slugify(name));
export function entryBounds(lines, slug) {
  const log = sectionBounds(lines, "LIFO");
  return log && boundsOf(lines, "###", slug, log);
}

// The slug of the entry a [+] bullet stands for, or null for a plain one.
export function entrySlug(bullet) {
  const headline = bullet.match(/^- \[\+\]\s+(.+?)\s*$/)?.[1];
  return headline === undefined ? null : slugify(headline);
}
