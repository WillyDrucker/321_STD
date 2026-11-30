// houseVoice.mjs - the house-voice rules for authored prose, shared by doctor, scrub, and scan:
// which files count as authored, where an em dash or a semicolon sits outside code, and the
// mechanical fixes. An em dash becomes " - ", and a clause-joining semicolon does too on
// scrub's opt-in, since the joiner is the one case safe to rewrite unseen.

import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { fromRoot, isFile } from "./paths.mjs";

const EM_DASH = "\u2014";

// AGENTS, CHANGELOG, the router, the registered data files, the skill bodies, the INSTALL
// runbooks while they exist, the engine's reference docs, and the README. WDDOCS is the user's
// working content and never gates, and the em-dash rule is left out since it shows the glyph.
export function authoredTargets(index) {
  const set = new Set();
  for (const p of [index.paths?.agents_md, index.paths?.changelog, index.paths?.skills_router, ...Object.values(index.files || {})]) {
    if (p) set.add(fromRoot(p));
  }
  const listed = (rel, keep) => {
    const dir = fromRoot(rel);
    if (existsSync(dir)) for (const f of readdirSync(dir).filter((f) => keep.test(f))) set.add(join(dir, f));
  };
  if (index.paths?.skills_bodies) listed(index.paths.skills_bodies, /^SKILL_.+\.md$/);
  listed("INSTALL", /\.md$/);
  listed("AIDOCS/tools", /^(PATTERN-.+|UPDATE-RECONCILE)\.md$/);
  set.add(fromRoot("README.md"));
  return [...set].filter((abs) => isFile(abs) && !/feedback_no_em_dashes\.md$/.test(abs));
}

// Each banned character outside code fences, inline code, and indented code, by line.
export function scanBanned(content) {
  const out = [];
  let inFence = false;
  content.split("\n").forEach((line, i) => {
    if (/^\s*```/.test(line)) { inFence = !inFence; return; }
    if (inFence || /^ {4,}\S/.test(line)) return;
    const prose = line.replace(/`[^`]*`/g, "");
    if (prose.includes(EM_DASH)) out.push({ line: i + 1, kind: "em dash" });
    if (prose.includes(";")) out.push({ line: i + 1, kind: "semicolon" });
  });
  return out;
}

// Em dashes outside code rewritten to " - ", with the count.
export function fixEmDashes(content) {
  let count = 0;
  let inFence = false;
  const lines = content.split("\n").map((line) => {
    if (/^\s*```/.test(line)) { inFence = !inFence; return line; }
    if (inFence || !line.includes(EM_DASH)) return line;
    return line.replace(/(`[^`]*`)|\s*\u2014\s*/g, (_match, code) => {
      if (code) return code;
      count++;
      return " - ";
    });
  });
  return { content: lines.join("\n"), count };
}

// A semicolon followed by whitespace, the clause joiner, rewritten to " - " the way a writer
// would. One at a line end or with no space after stays for scanBanned to flag, and indented
// code is skipped, since code is full of semicolons.
export function fixSemicolons(content) {
  let count = 0;
  let inFence = false;
  const lines = content.split("\n").map((line) => {
    if (/^\s*```/.test(line)) { inFence = !inFence; return line; }
    if (inFence || /^ {4,}\S/.test(line) || !line.includes(";")) return line;
    return line.replace(/(`[^`]*`)|\s*;\s+/g, (_match, code) => {
      if (code) return code;
      count++;
      return " - ";
    });
  });
  return { content: lines.join("\n"), count };
}
