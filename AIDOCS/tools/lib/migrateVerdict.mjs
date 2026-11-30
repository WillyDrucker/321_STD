// migrateVerdict.mjs - the migration's discovery sweep, backing the `migrate-verdict` command.
// The AI writes a verdict, a JSON array of {path, type, confidence, action}, and this checks it
// strictly before moving or copying each path into the setup archive or leaving it. An unknown
// word, an escaping path, or a protected location stops the run before a file moves.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, resolve } from "node:path";

import { flag, plural, validName } from "./args.mjs";
import { installLog } from "./installLog.mjs";
import { isContained, repoRoot } from "./paths.mjs";

const TYPES = ["handoff", "design", "memory", "notes", "scratch", "env", "other"];
const ACTIONS = ["move", "copy", "leave"];
const PROTECTED_TOP = new Set([".git", ".claude", "node_modules", "TEMP", "INSTALL"]);
// The AIDOCS subtrees a migration leaves in place: the engine, the rules, the skill bodies,
// and ENV, which may hold secrets.
const PROTECTED_AIDOCS = ["tools", "automemory", "SKILL", "ENV"];

// An error, or null for a relative path inside the project that names no protected root, the
// archive, or a whole container tree. An absolute path is refused outright: it resolves inside
// the repository, so it would validate, but apply joins it onto the root and moves the wrong file.
function containmentError(p, root) {
  if (isAbsolute(p)) return `path "${p}" must be relative to the project root`;
  const norm = p.replace(/\\/g, "/").replace(/^\.\//, "").replace(/\/+$/, "");
  if (norm === "" || norm === ".") return `path "${p}" targets the project root`;
  const top = norm.split("/")[0];
  if (PROTECTED_TOP.has(top)) return `path "${p}" targets a protected location (${top})`;
  if (norm === "AIDOCS") return `path "${p}" targets the whole AIDOCS tree`;
  for (const d of PROTECTED_AIDOCS) {
    if (norm === `AIDOCS/${d}` || norm.startsWith(`AIDOCS/${d}/`)) return `path "${p}" targets a protected location (AIDOCS/${d})`;
  }
  if (/^AIDOCS\/[^/]+_SETUP_ARCHIVE(\/|$)/.test(norm)) return `path "${p}" targets the migration archive`;
  if (!isContained(root, resolve(root, p))) return `path "${p}" escapes the project root`;
  return null;
}

// Every entry needs a known type and action, a confidence from 0 to 1, and a path, contained
// when the action moves or copies it. A leave moves nothing, so it may name a protected path.
function validateVerdict(entries, root) {
  if (!Array.isArray(entries)) return ["verdict must be a JSON array"];
  const errors = [];
  entries.forEach((e, i) => {
    const at = `entry ${i}`;
    if (typeof e?.path !== "string" || !e.path) errors.push(`${at}: path required (string)`);
    else if (e?.action === "move" || e?.action === "copy") { const pc = containmentError(e.path, root); if (pc) errors.push(`${at}: ${pc}`); }
    if (!TYPES.includes(e?.type)) errors.push(`${at}: unknown type ${JSON.stringify(e?.type)} (one of ${TYPES.join(" / ")})`);
    if (!ACTIONS.includes(e?.action)) errors.push(`${at}: unknown action ${JSON.stringify(e?.action)} (one of ${ACTIONS.join(" / ")})`);
    if (typeof e?.confidence !== "number" || e.confidence < 0 || e.confidence > 1) errors.push(`${at}: confidence required (number 0 to 1)`);
  });
  return errors;
}

// The --suggest scan walks what migrate-archive left and drafts the certainties, so the AI
// reviews a draft instead of writing one from nothing. A clear AI-state file or folder moves,
// a gray-zone knowledge doc copies (the tree keeps it), and everything else stays unlisted.
const SCAN_SKIP_DIRS = new Set([
  ".git", ".claude", "node_modules", "TEMP", "INSTALL",
  "dist", "out", "build", "coverage", ".next", ".nuxt", ".svelte-kit", ".turbo", "target", "vendor",
]);
const AISTATE_DIRS = new Set([".cursor", ".ai", ".aider", ".continue", ".windsurf", ".codeium", ".clinerules", ".roo"]);
const AISTATE_FILE = /handoff|(^|[._-])scratch([._-]|$)|_dump|\.cursorrules$|\.windsurfrules$|^copilot-instructions\.md$/i;
const STD_REPO = /^(README|LICENSE|LICENCE|CHANGELOG|CONTRIBUTING|CODE_OF_CONDUCT|SECURITY|AUTHORS|NOTICE)\b/i;
const DOC_EXT = /\.(md|mdc|txt|rst|adoc)$/i;

// A draft entry for a file, or null for a standard repository file, source, config, or asset.
function classifySuggest(name, relDir) {
  if (AISTATE_FILE.test(name)) return { type: /handoff/i.test(name) ? "handoff" : "scratch", action: "move", confidence: 0.8, note: "AI working-state file" };
  if (STD_REPO.test(name)) return null;
  if (DOC_EXT.test(name)) {
    const top = (relDir.split("/")[0] || "").toLowerCase();
    if (relDir === "" || ["docs", "doc", "notes", ".notes", "design"].includes(top)) {
      return { type: top === "design" ? "design" : "notes", action: "copy", confidence: 0.4, note: "gray-zone knowledge doc - confirm or leave" };
    }
  }
  return null;
}

function suggestEntries(root) {
  const out = [];
  const walk = (absDir, relDir, depth) => {
    let names;
    try { names = readdirSync(absDir); } catch { return; }
    for (const name of names) {
      const rel = relDir ? `${relDir}/${name}` : name;
      if (containmentError(rel, root)) continue;
      let st; try { st = statSync(join(absDir, name)); } catch { continue; }
      if (st.isDirectory()) {
        if (SCAN_SKIP_DIRS.has(name)) continue;
        if (AISTATE_DIRS.has(name)) { out.push({ path: rel, type: "memory", action: "move", confidence: 0.85, note: "AI-assistant state directory" }); continue; }
        if (depth < 3) walk(join(absDir, name), rel, depth + 1);
      } else if (st.isFile()) {
        const cls = classifySuggest(name, relDir);
        if (cls) out.push({ path: rel, ...cls });
      }
    }
  };
  walk(root, "", 0);
  return out;
}

// The draft lands under the project, TEMP/ by default, and an explicit --out is held to the
// root the way a verdict path is.
function suggestVerdict(args) {
  const root = repoRoot();
  const outArg = flag(args, "--out");
  const outFile = outArg ? resolve(root, outArg) : join(root, "TEMP", "setup-verdict.json");
  if (!isContained(root, outFile)) { console.error(`migrate-verdict --suggest: --out "${outArg}" escapes the project root`); process.exit(5); }
  const entries = suggestEntries(root);
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, `${JSON.stringify(entries, null, 2)}\n`, "utf8");
  const n = (a) => entries.filter((e) => e.action === a).length;
  console.log(`migrate-verdict --suggest: ${entries.length} candidate(s) - ${n("move")} move, ${n("copy")} copy -> ${outFile}`);
  for (const e of entries) console.log(`  ${e.action.padEnd(4)} ${e.path}  (${e.type}, conf ${e.confidence})`);
  console.log("  this is a draft. Confirm each, add anything the scan missed, then: migrate-verdict --validate <file>, then --apply <file> --name <P>.");
}

// --suggest [--out <file>] drafts, --validate <file> checks read-only, and --apply <file>
// --name <P> moves or copies into the archive, keeping any copy already archived.
export function cmdMigrateVerdict(args) {
  if (args.includes("--suggest")) { suggestVerdict(args); return; }
  const apply = args.includes("--apply");
  const file = flag(args, apply ? "--apply" : "--validate");
  if (!file) { console.error("migrate-verdict needs --validate <file> or --apply <file>"); process.exit(5); }
  if (!existsSync(file)) { console.error(`migrate-verdict: file not found: ${file}`); process.exit(5); }

  let entries;
  try { entries = JSON.parse(readFileSync(file, "utf8")); }
  catch (e) { console.error(`migrate-verdict: ${file} is not valid JSON: ${e.message}`); process.exit(6); }

  const root = repoRoot();
  const errors = validateVerdict(entries, root);
  if (errors.length) {
    console.error(`migrate-verdict: ${errors.length} error(s) - nothing applied:`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(13);
  }
  if (!apply) { console.log(`migrate-verdict: well-formed (${entries.length} ${plural(entries.length, "entry", "entries")}).`); return; }

  const name = flag(args, "--name");
  if (!validName(name)) { console.error("migrate-verdict --apply needs --name <PROJECT> (letter or digit, then letters / digits / _ / - only)"); process.exit(5); }
  const archive = join(root, "AIDOCS", `${name}_SETUP_ARCHIVE`);
  const counts = { move: 0, copy: 0, leave: 0, kept: 0, missing: 0 };
  for (const e of entries) {
    if (e.action === "leave") { counts.leave++; continue; }
    const src = join(root, e.path);
    if (!existsSync(src)) { counts.missing++; continue; }
    const dst = join(archive, e.path);
    if (existsSync(dst)) { counts.kept++; continue; }
    mkdirSync(dirname(dst), { recursive: true });
    if (e.action === "move") { renameSync(src, dst); counts.move++; }
    else { cpSync(src, dst, { recursive: true }); counts.copy++; }
  }
  const summary = `migrate-verdict: moved ${counts.move}, copied ${counts.copy}, left ${counts.leave}${counts.kept ? `, ${counts.kept} kept (already archived)` : ""}${counts.missing ? `, ${counts.missing} missing` : ""}`;
  console.log(`${summary} -> ${archive} (move, not delete).`);
  installLog(root, `${summary} into AIDOCS/${name}_SETUP_ARCHIVE.`);
}
