// migrateImportAudit.mjs - migrate-import's --audit: the archived entries diffed against the
// distilled EXTENDED's surviving headings, read-only. The reconcile pass runs it to confirm each
// archived entry is accounted for or dropped on purpose, and each entry with no verbatim survivor
// lists its likely merge or rewrite targets.

import { existsSync, readFileSync } from "node:fs";

import { plural } from "./args.mjs";
import { slugify } from "./markdown.mjs";
import { resolveFile } from "./paths.mjs";

// A rewrite kept under a new title lists beside a true merge or drop, so this is a list to
// confirm, never a loss list. Each entry's likely targets save a hand walk of every title.
export function auditImport(index, extKey, entries, from) {
  const extPath = resolveFile(index, extKey);
  if (!existsSync(extPath)) { console.error(`migrate-import --audit: ${extKey} not found on disk`); process.exit(16); }
  const surviving = new Set();
  for (const line of readFileSync(extPath, "utf8").split("\n")) {
    const m = line.match(/^###\s+(.+?)\s*$/);
    if (m) surviving.add(slugify(m[1]));
  }
  const goneEntries = entries.filter((e) => !surviving.has(slugify(e.title)));
  const survived = entries.length - goneEntries.length;
  console.log(`migrate-import --audit: ${entries.length} archived ${plural(entries.length, "entry", "entries")} from ${from}, ${survived} survive verbatim, ${goneEntries.length} not found.`);
  if (goneEntries.length === 0) { console.log("  every archived entry has a verbatim survivor."); return; }
  console.log("  not found verbatim (merged, rewritten, or intentionally dropped) - confirm each:");
  const survivingArr = [...surviving];
  for (const e of goneEntries) {
    console.log(`  - ${e.title}`);
    for (const match of fuzzyMatches(slugify(e.title), survivingArr)) {
      console.log(`      possible match: ${match}`);
    }
  }
}

// Slugs compared as sets of words of three letters or more, scored by the better of Jaccard (a
// similar-length rewrite) and containment of the smaller side (a trimmed headline). At least two
// shared words are needed, so one common word never matches, and the top two at either
// threshold are returned.
function fuzzyMatches(goneSlug, survivingSlugs, jaccardThreshold = 0.4, containmentThreshold = 0.7, limit = 2) {
  const goneTokens = tokensOf(goneSlug);
  if (goneTokens.size === 0) return [];
  const scored = [];
  for (const surv of survivingSlugs) {
    const survTokens = tokensOf(surv);
    if (survTokens.size === 0) continue;
    let inter = 0;
    for (const t of goneTokens) if (survTokens.has(t)) inter++;
    if (inter < 2) continue;
    const union = goneTokens.size + survTokens.size - inter;
    const jaccard = union === 0 ? 0 : inter / union;
    const containment = inter / Math.min(goneTokens.size, survTokens.size);
    if (jaccard >= jaccardThreshold || containment >= containmentThreshold) {
      scored.push({ slug: surv, score: Math.max(jaccard, containment) });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((x) => x.slug);
}

function tokensOf(slug) {
  const out = new Set();
  for (const t of slug.split("-")) if (t.length >= 3) out.add(t);
  return out;
}
