// doctorContent.mjs - doctor's content arm: the LIFO files sit under their caps, no import
// marker survives distillation, authored prose keeps the house voice, EXTENDED sub-sections
// keep their budget, and the Big-6 still matches the code.

import { readFileSync } from "node:fs";

import { checkBigSixDrift } from "./bigsixDrift.mjs";
import { authoredTargets, scanBanned } from "./houseVoice.mjs";
import { cappedLines } from "./markdown.mjs";
import { readRegisteredFile } from "./paths.mjs";
import { loadState, reconcilePending } from "./state.mjs";

// During a reconcile, banned prose in a file the migration restored verbatim (CHANGELOG) or
// imported whole (the EXTENDED files) is history the pass will distill, so it warns. Outside a
// reconcile every authored doc is held to the voice.
const HISTORICAL_PROSE = [/(^|[\\/])CHANGELOG\.md$/, /_EXTENDED\.md$/];

export function runContentChecks(index) {
  const prose = checkProse(index);
  return {
    errors: {
      "Banned prose": prose.errors,
    },
    warns: {
      "Size caps":          checkCaps(index),
      "Import residue":     checkResidue(index),
      "Sub-section budget": checkSubsectionBudget(index),
      "Big-6 drift":        checkBigSixDrift(index, loadState()),
      "Banned prose in historical (reconcile target)": prose.historical,
    },
  };
}

// A LIFO file over its cap, measured as the prune measures it, is a capture not yet distilled.
function checkCaps(index) {
  const issues = [];
  for (const [key, size] of Object.entries(index.sizes || {})) {
    if (!size?.cap) continue;
    const content = readRegisteredFile(index, key);
    if (content === null) continue;
    const lines = cappedLines(content.split("\n"));
    if (lines > size.cap) issues.push(`${key}: ${lines} lines over the ${size.cap} cap (distill, do not hand-prune)`);
  }
  return issues;
}

// The import elides code to a marker the reconcile pass replaces with a prose takeaway, so a
// surviving marker is an entry not yet distilled.
function checkResidue(index) {
  const issues = [];
  for (const key of Object.keys(index.files || {})) {
    const content = readRegisteredFile(index, key);
    if (content === null) continue;
    content.split("\n").forEach((line, i) => {
      if (line.includes("elided on import")) issues.push(`${key}:${i + 1} unresolved import marker (summarize the takeaway in prose)`);
    });
  }
  return issues;
}

function checkProse(index) {
  const out = { errors: [], historical: [] };
  const inReconcile = reconcilePending();
  for (const abs of authoredTargets(index)) {
    const name = abs.split(/[\\/]/).pop();
    let text;
    try { text = readFileSync(abs, "utf8"); } catch { continue; }
    const bucket = inReconcile && HISTORICAL_PROSE.some((re) => re.test(abs)) ? out.historical : out.errors;
    for (const v of scanBanned(text)) bucket.push(`${name}:${v.line} ${v.kind}`);
  }
  return out;
}

// A sub-section's body, its non-blank lines, targets 6 and warns past 10, since a long entry
// bloats EXTENDED apart from the bullet count that times the prune. An entry marked
// <!-- LOAD_BEARING --> anywhere in its body (a catalog, an exception list) opts out.
function checkSubsectionBudget(index) {
  const TARGET = 6, SOFT_CAP = 10;
  const issues = [];
  for (const key of Object.keys(index.files || {})) {
    if (!key.endsWith("_extended")) continue;
    const content = readRegisteredFile(index, key);
    if (content === null) continue;
    const lines = content.split("\n");
    let subStart = -1, subTitle = "";
    const finalize = (endIdx) => {
      if (subStart === -1) return;
      const body = lines.slice(subStart + 1, endIdx);
      if (body.some((line) => line.includes("<!-- LOAD_BEARING -->"))) return;
      const bodyLines = body.filter((line) => line.trim() !== "").length;
      if (bodyLines > SOFT_CAP) {
        issues.push(`${key}: "${subTitle}" body has ${bodyLines} lines (target ${TARGET}, soft cap ${SOFT_CAP} - summarize, or mark <!-- LOAD_BEARING --> if the content is the point)`);
      }
    };
    for (let i = 0; i < lines.length; i++) {
      if (/^###\s+/.test(lines[i])) {
        finalize(i);
        subStart = i;
        subTitle = lines[i].replace(/^###\s+/, "").trim();
      }
    }
    finalize(lines.length);
  }
  return issues;
}
