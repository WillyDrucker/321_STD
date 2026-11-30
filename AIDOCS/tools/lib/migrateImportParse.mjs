// migrateImportParse.mjs - the text half of migrate-import: an archived doc split into entries
// (one per ##/### heading with a body, one per bold-lead under an H2), fenced code elided to a
// marker the validator accepts, and an empty scaffold recognized so the import no-ops. Both the
// bullet and its sub-section derive from one slug, so commit's pairing check holds by design.

// An EXTENDED file's own authoring guide, and the Big-6 headings a legacy EXTENDED carried at
// its top, are scaffold rather than content, so neither lands as a bullet.
const META_HEADING = /^(what goes in|what doesn't|what does not|pruning.*|purpose|lifo|overview|stack|architecture|environment|pipeline|conventions)$/i;
// A label H3 under an H2 ("Why:", "Status:", "Files touched:") is a legacy EXTENDED's fixed
// sub-structure. It stays inline in its parent's body, so one arc never splits into a bullet
// per label.
const SUB_LABEL = /^[A-Z][A-Za-z0-9\s/_-]{0,40}:$/;
// No code in EXTENDED. A fenced block becomes this marker so a code-only entry does
// not collapse to an empty body, and the validator's no-fence rule on body_md holds.
export const CODE_MARKER = "(code example elided on import - summarize the takeaway in prose)";

export function stripTrailingPeriod(s) { return s.endsWith(".") ? s.slice(0, -1) : s; }

// Each fenced block replaced by the marker, for the blob fallback that skips the line walk.
export function elideFences(text) {
  let inFence = false;
  return text.split("\n").map((line) => {
    if (/^```/.test(line.trim())) { const opening = !inFence; inFence = !inFence; return opening ? CODE_MARKER : null; }
    return inFence ? null : line;
  }).filter((l) => l !== null).join("\n");
}

// Walk the normalized content. Emit one entry per archive heading (##/###) with a
// body, and one per H2-child bold-lead ("**Title.** body"). List-item bolds and inline
// bold stay in the current entry's body. Meta headings and the H1 are skipped. Fenced
// code is elided so a "**" inside a fence never starts an entry.
export function parseEntries(content) {
  const lines = content.split("\n");
  const entries = [];
  let current = null, skipping = false, inFence = false, currentDepth = 0;

  const flush = () => {
    if (current) {
      current.body = current.bodyLines.join("\n").replace(/\n{3,}/g, "\n\n").trim();
      delete current.bodyLines;
      entries.push(current);
    }
    current = null;
  };

  for (const line of lines) {
    if (/^```/.test(line.trim())) {
      const opening = !inFence;
      inFence = !inFence;
      if (opening && current && !skipping) current.bodyLines.push(CODE_MARKER);
      continue;
    }
    if (inFence) continue;

    const h1 = line.match(/^#\s+/);
    const heading = line.match(/^(#{2,3})\s+(.+?)\s*$/);
    const boldLead = line.match(/^\*\*(.+?)\*\*\s*(.*)$/);

    if (h1) { flush(); skipping = true; continue; }
    if (heading) {
      const depth = heading[1].length;
      const title = heading[2].trim();
      // Only inside a kept H2 entry, so an EXTENDED with real H3 topics is unaffected.
      if (current && !skipping && depth === 3 && currentDepth === 2 && SUB_LABEL.test(title)) {
        current.bodyLines.push(line);
        continue;
      }
      flush();
      currentDepth = depth;
      if (META_HEADING.test(title)) { skipping = true; continue; }
      skipping = false;
      current = { title: stripTrailingPeriod(title), bodyLines: [] };
      continue;
    }
    if (line.trim() === "---") continue;

    // A bold-lead starts an entry only directly under an H2 (a flat multi-entry section).
    // Under an H3 the sub-section is the unit, so its bold-leads stay as body.
    if (boldLead && !skipping && currentDepth === 2) {
      flush();
      currentDepth = 2;
      current = { title: stripTrailingPeriod(boldLead[1].trim()), bodyLines: [] };
      if (boldLead[2].trim()) current.bodyLines.push(boldLead[2].trim());
      continue;
    }
    if (current && !skipping) current.bodyLines.push(line);
  }
  flush();

  // A group header with no prose of its own goes, its bold-lead children already entries.
  return entries.filter((e) => e.title.length > 0 && e.body.length > 0);
}

// A fresh-install scaffold with nothing captured: the H1, the Purpose callout, dividers, the
// empty canonical section headers, and the "(no entries yet)" or "(fill in ...)" annotations.
// Any other line is real content.
export function isPlaceholderScaffold(content) {
  const SECTION = /^##\s+(LIFO|Current State|Overview|Stack|Architecture|Environment|Pipeline|Conventions)\s*$/i;
  // The two scaffold annotations only, so a real parenthetical note never reads as scaffold.
  const PLACEHOLDER_NOTE = /^\((no\b[^)]*\byet\b|fill in\b)[^)]*\)$/i;
  let inPurpose = false;
  for (const raw of content.split("\n")) {
    const line = raw.trim();
    if (line === "") { inPurpose = false; continue; }
    if (inPurpose) continue;                                              // wrapped Purpose continuation
    if (/^#\s+/.test(line)) continue;                                    // H1 title
    if (/^\*\*Purpose:\*\*/.test(line)) { inPurpose = true; continue; }  // Purpose callout
    if (line === "---") continue;                                        // divider
    if (SECTION.test(line)) continue;                                    // empty canonical section header
    if (PLACEHOLDER_NOTE.test(line)) continue;                           // scaffold placeholder annotation
    return false;                                                        // real content found
  }
  return true;
}
