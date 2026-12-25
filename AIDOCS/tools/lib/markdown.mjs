// markdown.mjs - how the notes are read: a heading's slug, a section's bounds, and the [+] bullet
// that pairs with an EXTENDED entry through the slug of its headline, never a written link. No I/O.

// "Memory Track Flags" -> "memory-track-flags", in any script. The anchor a main-file [+] bullet
// derives from its headline, and the slug an EXTENDED `### heading` matches.
export function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-");
}

// Lowercase + collapse non-alphanumeric to dashes, so a section slug matches
// hyphen / space / case variants in a real heading.
function normalizeForMatch(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

// The line a template puts in an empty section, like "(no entries yet ...)" or "(fill in - hint)".
export function isPlaceholder(line) {
  return /^\(\s*(none|no|fill in|optional)\b.*\)\s*$/i.test(line);
}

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

// Every heading of one level in order.
export const headingsIn = (lines, marks = "##") => outsideCode(lines).flatMap((line) => line.match(new RegExp(`^${marks}\\s+(.+?)\\s*$`))?.[1] ?? []);

// Find `## <heading>` bounds where the heading normalizes to sectionSlug. Returns
// { startIdx, endIdx } with endIdx exclusive (next `## ` or EOF), or null.
export function findSectionBounds(all, sectionSlug) {
  const lines = outsideCode(all);
  const target = normalizeForMatch(sectionSlug);
  let startIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^##\s+(.+?)\s*$/);
    if (m && normalizeForMatch(m[1]) === target) { startIdx = i; break; }
  }
  if (startIdx === -1) return null;
  let endIdx = lines.length;
  for (let j = startIdx + 1; j < lines.length; j++) {
    if (/^##\s/.test(lines[j])) { endIdx = j; break; }
  }
  return { startIdx, endIdx };
}

// Find a `### <heading>` sub-section under `## LIFO` whose heading slugifies to
// anchor. Returns { startIdx, endIdx } with endIdx exclusive (next ### or ## or
// the LIFO end), or null.
export function findLifoSubsectionBounds(all, anchor) {
  const lifo = findSectionBounds(all, "lifo");
  if (!lifo) return null;
  const lines = outsideCode(all);
  for (let i = lifo.startIdx + 1; i < lifo.endIdx; i++) {
    const m = lines[i].match(/^###\s+(.+?)\s*$/);
    if (m && slugify(m[1]) === anchor) {
      let endIdx = lifo.endIdx;
      for (let j = i + 1; j < lifo.endIdx; j++) {
        if (/^###\s/.test(lines[j]) || /^##\s/.test(lines[j])) { endIdx = j; break; }
      }
      return { startIdx: i, endIdx };
    }
  }
  return null;
}

// The EXTENDED anchor a main-file LIFO bullet points at, or null. A `[+]` bullet's
// anchor is the slugify of its text after the marker. Plain bullets return null.
export function bulletExtendedAnchor(line) {
  const m = line.match(/^- \[\+\]\s+(.+?)\s*$/);
  return m ? slugify(m[1]) : null;
}
