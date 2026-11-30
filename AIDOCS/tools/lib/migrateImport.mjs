// migrateImport.mjs - imports an archived EXTENDED doc entry by entry, backing the
// `migrate-import` command: each entry becomes a [+] bullet and its ### sub-section in a staging
// file the normal commit applies, so depth lands verbatim rather than distilled. The script lands
// the text and reports what landed unclean, and the AI verifies and re-feeds any gap.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";

import { flag, plural } from "./args.mjs";
import { installLog } from "./installLog.mjs";
import { slugify } from "./markdown.mjs";
import { auditImport } from "./migrateImportAudit.mjs";
import { CODE_MARKER, elideFences, isPlaceholderScaffold, parseEntries, stripTrailingPeriod } from "./migrateImportParse.mjs";
import { normalizeLegacy, normalizeNames } from "./migrateNormalize.mjs";
import { isContained, readJSON, repoRoot, stagingDir } from "./paths.mjs";
import { loadStaging } from "./state.mjs";

const LANE_ROLE = { updatesession: "session_extended", updatememory: "memory_extended" };

// --from-archive reads the archive's MANIFEST.json for the lane's recorded role, so a legacy
// name (a SESSION_HANDOFF infix, a WD_ prefix) is never re-derived. The entry carrying the
// source name wins, since a renamed migration's archive also holds the empty target-name
// scaffolds laid before migrate-archive ran.
function resolveFromArchive(fromArchive, skill) {
  const role = LANE_ROLE[skill];
  if (!role) { console.error(`migrate-import --from-archive: skill "${skill}" has no manifest role mapping (expected updatesession or updatememory).`); process.exit(5); }
  const archiveRoot = resolve(repoRoot(), fromArchive);
  if (!isContained(repoRoot(), archiveRoot)) { console.error(`migrate-import --from-archive "${fromArchive}" escapes the project root.`); process.exit(5); }
  const mfPath = join(archiveRoot, "MANIFEST.json");
  if (!existsSync(mfPath)) { console.error(`migrate-import --from-archive: no MANIFEST.json at ${mfPath} (was the archive made by an older migrate-archive?)`); process.exit(16); }
  let mf;
  try { mf = readJSON(mfPath); } catch (e) { console.error(`migrate-import --from-archive: MANIFEST.json malformed (${e.message})`); process.exit(16); }
  const candidates = (mf.moved || []).filter((m) => m.role === role);
  const entry = candidates.find((m) => mf.source_project_name && m.old_prefix === mf.source_project_name) ?? candidates[0];
  if (!entry) { console.error(`migrate-import --from-archive: MANIFEST.json has no entry with role "${role}" (the archive may not carry that lane).`); process.exit(17); }
  return { from: join(fromArchive, entry.path), oldName: mf.source_project_name, newName: mf.target_project_name };
}

// The paired actions for each entry. A heading with no slug-able text (all symbols, a non-Latin
// title) takes a positional anchor, and a repeated title gets a " (N)" heading with the matching
// "-N" anchor, so every pair resolves.
function stageEntries(entries, mainKey, extKey, used) {
  const actions = [];
  const report = { nonText: [], thin: [], elided: 0 };
  entries.forEach((entry, i) => {
    let baseSlug = slugify(entry.title);
    let baseHeading = entry.title;
    if (!baseSlug) { baseSlug = `import-${i + 1}`; baseHeading = `${entry.title} (import ${i + 1})`.trim(); report.nonText.push(baseSlug); }
    let slug = baseSlug, heading = baseHeading, n = 2;
    while (used.has(slug)) { slug = `${baseSlug}-${n}`; heading = `${baseHeading} (${n})`; n++; }
    used.add(slug);
    actions.push({ op: "lifo_insert", file: mainKey, section: "LIFO", bullet: heading, extended_anchor: slug });
    actions.push({ op: "add", file: extKey, anchor: slug, heading, body_md: entry.body });
    report.elided += entry.body.split(CODE_MARKER).length - 1;
    if (entry.body.split(CODE_MARKER).join("").trim().length < 15) report.thin.push(slug);
  });
  return { actions, report };
}

export function cmdMigrateImport(index, args) {
  let from = flag(args, "--from");
  const skill = flag(args, "--skill");
  let oldName = flag(args, "--old");
  let newName = flag(args, "--new");
  const append = args.includes("--append");
  const dryRun = args.includes("--dry-run");
  const audit = args.includes("--audit");
  const fromArchive = flag(args, "--from-archive");

  if (!skill) { console.error("migrate-import needs --skill <updatesession | updatememory>"); process.exit(5); }
  if (fromArchive && !from) {
    const found = resolveFromArchive(fromArchive, skill);
    from = found.from;
    oldName = oldName || found.oldName;
    newName = newName || found.newName;
    console.log(`migrate-import: resolved from manifest -> --from ${from} --old ${oldName || "(none)"} --new ${newName || "(none)"}`);
  }
  if (!from) { console.error("migrate-import needs --from <archived doc> or --from-archive <archive root>"); process.exit(5); }

  // The lane's main and EXTENDED keys come from the registry, so the staging carries real keys.
  const extKey = Object.keys(index.files || {}).find((k) => k.startsWith(`${skill}.`) && k.endsWith("_extended"));
  const mainKey = extKey ? extKey.replace(/_extended$/, "") : null;
  if (!extKey || !mainKey || !index.files[mainKey]) {
    console.error(`migrate-import: --skill must be a lane with a main + _extended pair (got "${skill}").`);
    process.exit(11);
  }

  const root = repoRoot();
  const fromAbs = resolve(root, from);
  if (!isContained(root, fromAbs)) { console.error(`migrate-import: --from "${from}" escapes the project root.`); process.exit(5); }
  if (!existsSync(fromAbs)) { console.error(`migrate-import: source not found: ${from}`); process.exit(16); }

  let content = readFileSync(fromAbs, "utf8");
  if (content.charCodeAt(0) === 0xFEFF) content = content.slice(1);
  content = content.replace(/\r\n/g, "\n");
  if (oldName && newName) content = normalizeNames(content, oldName, newName);
  content = normalizeLegacy(content);

  let entries = parseEntries(content);
  // An empty scaffold (H1, Purpose, an empty LIFO) parses to nothing, and the blob fallback
  // would invent an entry from its H1 that --audit then reports lost on every migration.
  if (entries.length === 0 && isPlaceholderScaffold(content)) {
    console.log(`migrate-import${audit ? " --audit" : ""}: ${audit ? "no entries to audit" : "nothing to import"} - ${from} is an empty placeholder (no captured content).`);
    return;
  }
  // A doc with no headings or bold-leads imports whole as one entry, titled by its H1 or file
  // name, so nothing is lost. The AI re-splits it or the reconcile pass distills it.
  let blob = false;
  if (entries.length === 0) {
    const title = (content.match(/^#\s+(.+?)\s*$/m)?.[1] || basename(fromAbs).replace(/\.md$/i, "")).trim();
    const body = elideFences(content.replace(/^#\s+.+$/m, "")).trim();
    if (title && body) { entries = [{ title: stripTrailingPeriod(title), body }]; blob = true; }
  }
  if (entries.length === 0) { console.error(`migrate-import: no importable content in ${from}.`); process.exit(17); }
  if (audit) { auditImport(index, extKey, entries, from); return; }

  const stagingFile = join(stagingDir(), `${skill}.json`);
  const existing = append ? loadStaging(skill) : null;
  if (!append && existsSync(stagingFile)) {
    console.error(`migrate-import: staging already exists at ${stagingFile}. Commit it, remove the staging file, or pass --append to merge.`);
    process.exit(14);
  }
  // Anchors already staged stay taken, so an appended entry never collides with one.
  const used = new Set((existing?.actions || []).filter((a) => a.op === "add" && a.anchor).map((a) => a.anchor));
  const { actions, report } = stageEntries(entries, mainKey, extKey, used);
  const staging = existing ? { skill, actions: [...(existing.actions || []), ...actions] } : { skill, actions };
  const count = `${entries.length} ${plural(entries.length, "entry", "entries")}`;

  if (dryRun) {
    console.log(`migrate-import (dry run): ${count} from ${from}`);
    for (const a of actions) if (a.op === "add") console.log(`  ### ${a.heading}  (#${a.anchor})`);
    reportLanding(report, blob);
    return;
  }
  writeFileSync(stagingFile, `${JSON.stringify(staging, null, 2)}\n`, "utf8");
  installLog(root, `migrate-import: ${count} from ${from} into ${skill} staging.`);
  console.log(`migrate-import: ${existing ? "appended" : "wrote"} ${count} (${actions.length} actions) -> ${stagingFile}`);
  reportLanding(report, blob);
  console.log(`  next: validate --skill ${skill}, then commit --skill ${skill}, then verify what landed.`);
}

// What the script could not land cleanly, for the AI to verify and re-feed from the archived
// text. Silent-clean when the import was uneventful.
function reportLanding(report, blob) {
  const notes = [];
  if (blob) notes.push("the source had no headings or bold-leads - imported as one blob entry, verify it reads coherently or re-split it");
  if (report.nonText.length) notes.push(`${report.nonText.length} heading(s) had no slug-able text - a fallback anchor was used (${report.nonText.join(", ")}), check the bullet reads well`);
  if (report.thin.length) notes.push(`${report.thin.length} ${plural(report.thin.length, "entry", "entries")} captured little body (${report.thin.join(", ")}) - check the source for detail that did not land`);
  if (report.elided) notes.push(`${report.elided} code block(s) elided - summarize the takeaway in prose at reconcile`);
  if (notes.length === 0) { console.log("  landing report: clean - every entry captured with a body, no anomalies."); return; }
  console.log("  landing report (verify these, re-feed any gap via -UpdateSession / -UpdateMemory from the archived text):");
  for (const note of notes) console.log(`  - ${note}`);
}
