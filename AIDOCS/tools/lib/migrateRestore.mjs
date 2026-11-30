// migrateRestore.mjs - layers a project's own content back from its setup archive once init has
// re-laid the structure, backing the `migrate-restore` command: WDDOCS and CHANGELOG verbatim, the
// archived .gitignore merged in, and the DEV-AUDIT, AUTO-PUSH, and BACKLOG sections it owns. The
// knowledge files are recaptured by the lanes and distilled by the reconcile pass instead.

import { cpSync, existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

import { flag, validName } from "./args.mjs";
import { installLog } from "./installLog.mjs";
import { findSectionBounds, isPlaceholderBody } from "./markdown.mjs";
import { normalizeLegacy, normalizeNames } from "./migrateNormalize.mjs";
import { overwriteSection } from "./mutators.mjs";
import { repoRoot } from "./paths.mjs";

// The sections copied back whole, each with the archive suffixes to try (DEV-STANDARDS is the
// legacy DEV-AUDIT). BACKLOG's Features and Ideas are user-owned lists, carried whole so the
// reconcile pass dedupes real content rather than re-deriving it.
const RESTORED_SECTIONS = [
  { archiveSuffixes: ["_DEV-AUDIT.md", "_DEV-STANDARDS.md"], live: "DEV-AUDIT", section: "Project specifics" },
  { archiveSuffixes: ["_AUTO-PUSH.md"], live: "AUTO-PUSH", section: "Project release steps" },
  { archiveSuffixes: ["_BACKLOG.md"], live: "BACKLOG", section: "Features" },
  { archiveSuffixes: ["_BACKLOG.md"], live: "BACKLOG", section: "Ideas" },
];
const OLD_NAME = /_(DEV-AUDIT|DEV-STANDARDS|AUTO-PUSH|BACKLOG)\.md$/;

// The canonical lines kept, and the archived lines they lack appended under a header, or null
// when there is nothing new.
function mergeGitignore(canonical, archived, name) {
  const have = new Set(canonical.split("\n").map((l) => l.trim()));
  const add = archived.split("\n").filter((l) => l.trim() && !have.has(l.trim()));
  if (add.length === 0) return null;
  return `${canonical.replace(/\n*$/, "")}\n\n# preserved from ${name} (pre-migration)\n${add.join("\n")}\n`;
}

// The archived files for a section, best first: suffixes in order, and an old-named file ahead
// of one already carrying the new name, since a bootstrap rename can leave an empty new-name
// scaffold beside the real source.
function findArchivedCandidates(aidocs, suffixes, name) {
  if (!existsSync(aidocs)) return [];
  const files = readdirSync(aidocs);
  const out = [];
  for (const suffix of suffixes) {
    const hits = files.filter((f) => f.endsWith(suffix));
    hits.sort((a, b) => Number(a.startsWith(`${name}_`)) - Number(b.startsWith(`${name}_`)));
    for (const h of hits) out.push(join(aidocs, h));
  }
  return out;
}

// A section's body, or null when the heading is absent or the body is still a placeholder.
function extractSection(content, section) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const bounds = findSectionBounds(lines, section);
  if (!bounds) return null;
  const body = lines.slice(bounds.startIdx + 1, bounds.endIdx).join("\n").trim();
  return body && !isPlaceholderBody(body) ? body : null;
}

// The first candidate whose section has real content lands in the live doc, normalized for
// legacy names and a rename. Null when none has one or the live heading is missing, so the
// reconcile pass derives it.
function restoreSection(archiveAidocs, root, name, spec) {
  const liveAbs = join(root, "AIDOCS", `${name}_${spec.live}.md`);
  if (!existsSync(liveAbs)) return null;
  for (const src of findArchivedCandidates(archiveAidocs, spec.archiveSuffixes, name)) {
    let content = readFileSync(src, "utf8");
    if (content.charCodeAt(0) === 0xFEFF) content = content.slice(1);
    const oldName = basename(src).replace(OLD_NAME, "");
    content = normalizeLegacy(content);
    if (oldName && oldName !== name) content = normalizeNames(content, oldName, name);
    const body = extractSection(content, spec.section);
    if (body === null) continue;
    try {
      writeFileSync(liveAbs, overwriteSection(readFileSync(liveAbs, "utf8"), spec.section, body), "utf8");
    } catch {
      return null;
    }
    return `${name}_${spec.live}.md ${spec.section} (from ${basename(src)})`;
  }
  return null;
}

export function cmdMigrateRestore(args) {
  const name = flag(args, "--name");
  if (!validName(name)) { console.error("migrate-restore needs --name <PROJECT> (letter or digit, then letters / digits / _ / - only)"); process.exit(5); }
  const root = repoRoot();
  const archive = join(root, "AIDOCS", `${name}_SETUP_ARCHIVE`);
  if (!existsSync(archive)) { console.error(`migrate-restore: no archive at ${archive}`); process.exit(5); }
  const archiveAidocs = join(archive, "AIDOCS");

  const done = [];

  // WDDOCS verbatim (user-owned). cpSync overlays the stock scaffold init laid.
  const wddocsSrc = join(archive, "WDDOCS");
  if (existsSync(wddocsSrc)) { cpSync(wddocsSrc, join(root, "WDDOCS"), { recursive: true }); done.push("WDDOCS"); }

  // .gitignore union merge - canonical plus the project's unique lines, nothing dropped.
  const giArchived = join(archive, ".gitignore");
  const giRoot = join(root, ".gitignore");
  if (existsSync(giArchived) && existsSync(giRoot)) {
    const merged = mergeGitignore(readFileSync(giRoot, "utf8"), readFileSync(giArchived, "utf8"), name);
    if (merged) { writeFileSync(giRoot, merged, "utf8"); done.push(".gitignore (merged)"); }
    else done.push(".gitignore (no new lines)");
  }

  for (const spec of RESTORED_SECTIONS) {
    const note = restoreSection(archiveAidocs, root, name, spec);
    if (note) done.push(note);
  }

  // The project's real release history, voiced to the house style by the reconcile pass.
  const clArchived = join(archive, "CHANGELOG.md");
  if (existsSync(clArchived)) { cpSync(clArchived, join(root, "CHANGELOG.md")); done.push("CHANGELOG (verbatim)"); }

  console.log(`migrate-restore: restored ${done.length ? done.join(", ") : "nothing"} from ${archive}.`);
  console.log("  knowledge files (MEMORY / SESSION / Big-6) are captured through UpdateSession / UpdateMemory, then distilled by the gated /321 -Update reconcile pass, not restored here.");
  console.log("  the copied config sections are deduped / reformatted by the -Update reconcile pass.");
  installLog(root, `migrate-restore: restored ${done.length ? done.join(", ") : "nothing"} from AIDOCS/${name}_SETUP_ARCHIVE.`);
}
