// scan.mjs - the audit's measurement, backing the `scan` command. It loads the authored files
// once, runs each measure over them, and prints the facts a -DevAudit pass opens with. It
// measures and never judges, so it always exits 0. Project exempts and pattern rows live in
// the registry under audit.scan.

import { lstatSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { flag } from "./args.mjs";
import { filesMatching, publishableFiles } from "./git.mjs";
import { ENGINE_CLASS, readText, repoRoot } from "./paths.mjs";
import { comments, unusedExports, unusedLocals } from "./scanCode.mjs";
import { duplicates, encoding, folders, patterns, references, sizes, voice } from "./scanText.mjs";

// The sections in report order, each name the --section value that runs it alone.
const MEASURES = { sizes, folders, exports: unusedExports, locals: unusedLocals, references, comments, encoding, duplicates, patterns, voice };

// Generated or migration data, never hand-written to a line budget: lockfiles, minified
// bundles, source maps, and the engine's own manifest of applied operations.
const ALWAYS_EXEMPT = ["**/package-lock.json", "**/pnpm-lock.yaml", "**/yarn.lock", "**/*.min.*", "**/*.map", "AIDOCS/MANIFEST.json"];
const WALK_SKIP = new Set([".git", "node_modules", "TEMP", "INSTALL", "dist", "build", "out"]);
const MAX_BYTES = 1 << 20;

// Off a repository this walk stands in for git's list, skipping the folders no one authors.
function walk(root, rel = "", out = []) {
  for (const name of readdirSync(join(root, rel))) {
    if (WALK_SKIP.has(name)) continue;
    const r = rel ? `${rel}/${name}` : name;
    const st = lstatSync(join(root, r));
    if (st.isDirectory()) walk(root, r, out);
    else if (st.isFile()) out.push(r);
  }
  return out;
}

// Every listed path, and the authored text files among them, loaded once. In a project the
// engine's own paths are upstream's to audit, so they stay known to a doc's references and out
// of every measure, while the upstream itself (privacy "full") measures everything.
function authoredFiles(root, index) {
  const upstream = index.privacy === "full";
  const theirs = (rel) => !upstream && (rel.startsWith("INSTALL/") || ENGINE_CLASS.some((p) => rel === p || rel.startsWith(`${p}/`)));
  const listed = publishableFiles(root)?.files ?? walk(root);
  const files = [];
  for (const rel of listed) {
    if (theirs(rel)) continue;
    const text = readText(join(root, rel), MAX_BYTES);
    if (text === null) continue;
    const lines = text.split(/\r?\n/);
    files.push({ rel, text, lines, count: text === "" ? 0 : lines.length - (text.endsWith("\n") ? 1 : 0) });
  }
  return { listed, files };
}

export function cmdScan(index, args) {
  const root = repoRoot();
  const only = flag(args, "--section");
  if (args.includes("--section") && !MEASURES[only]) {
    console.log(`scan: no section "${only ?? ""}". Sections: ${Object.keys(MEASURES).join(" ")}`);
    process.exit(2);
  }
  const config = index.audit?.scan || {};
  const globs = [...ALWAYS_EXEMPT, ...(Array.isArray(config.exempt) ? config.exempt : [])];
  const { listed, files } = authoredFiles(root, index);
  const ctx = { root, index, config, listed, exempt: filesMatching(root, globs) ?? new Set() };
  console.log(`scan: ${index.project_name}, ${files.length} authored file(s)${index.privacy === "full" ? "" : ", the engine's own paths left to upstream"}`);
  for (const [name, measure] of Object.entries(MEASURES)) {
    if (only && name !== only) continue;
    const { head, lines } = measure(files, ctx);
    console.log(`[${name}] ${head}`);
    for (const l of lines) console.log(`  ${l}`);
  }
}
