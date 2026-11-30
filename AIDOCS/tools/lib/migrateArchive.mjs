// migrateArchive.mjs - moves a project's known 321-shape content into AIDOCS/<NAME>_SETUP_ARCHIVE/,
// backing the `migrate-archive` command, so init can lay a clean structure on top. Move, never
// delete: the archive is the recovery net. Idempotent, and the AI's discovery sweep
// (migrate-verdict) archives whatever falls outside the known shape.

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { flag, validName } from "./args.mjs";
import { gitRead } from "./git.mjs";
import { buildGitignore } from "./gitignore.mjs";
import { installLog } from "./installLog.mjs";
import { AUTOMEMORY_SEED, autoMemoryRuntime, readJSON, repoRoot } from "./paths.mjs";

// The known shape. The engine, the router, and ENV stay in place, and auto-memory moves too,
// since its project copy (a filled profile, a custom rule) would be lost to the reinstall. The
// skill bodies are copied rather than moved.
const KNOWN = ["AGENTS.md", "CLAUDE.md", "CHANGELOG.md", ".gitignore", "AIDOCS/_index.json", AUTOMEMORY_SEED, "WDDOCS"];
// The paths a pre-flight may restore: the migration's own surface, never a code file.
const RESTORABLE = /^(AGENTS\.md|CLAUDE\.md|CHANGELOG\.md|\.gitignore|AIDOCS\/.+|WDDOCS\/.+)$/;

// Tracked content deleted from the worktree but still in HEAD comes back first, since the
// archive skips a missing path and the reconcile pass would fold an empty scaffold. A no-op off
// a repository.
function preflightRestoreDeleted(root) {
  let out;
  try { out = gitRead(root, ["ls-files", "--deleted"]).trim(); } catch { return []; }
  const relevant = out.split("\n").filter((rel) => RESTORABLE.test(rel));
  if (relevant.length === 0) return [];
  try {
    execFileSync("git", ["restore", "--source=HEAD", "--", ...relevant], { cwd: root });
  } catch (e) {
    console.warn(`migrate-archive: pre-flight tried to restore ${relevant.length} deleted file(s) from HEAD but git restore failed (${e.message}). Continuing - the archive may capture less content than HEAD held.`);
    return [];
  }
  return relevant;
}

// FRICTION: pre-engine projects named the session doc SESSION_HANDOFF and the audit doc
// DEV-STANDARDS, or DEV_STANDARDS before that. Each is classified with the form it carries.
const DATA_DOC_ROLES = [
  [/^(.+?)_(MEMORY)(_EXTENDED)?$/, (m) => ({ role: `memory${m[3] ? "_extended" : ""}`, old_prefix: m[1] })],
  [/^(.+?)_(SESSION)(_EXTENDED)?$/, (m) => ({ role: `session${m[3] ? "_extended" : ""}`, old_prefix: m[1] })],
  [/^(.+?)_BACKLOG$/, (m) => ({ role: "backlog", old_prefix: m[1] })],
  [/^(.+?)_DEV-AUDIT$/, (m) => ({ role: "dev_audit", old_prefix: m[1] })],
  [/^(.+?)_AUTO-PUSH$/, (m) => ({ role: "auto_push", old_prefix: m[1] })],
  [/^(.+?)_SESSION_HANDOFF(_EXTENDED)?$/, (m) => ({ role: `session${m[2] ? "_extended" : ""}`, old_prefix: m[1], legacy_naming: "SESSION_HANDOFF" })],
  [/^(.+?)_DEV-STANDARDS$/, (m) => ({ role: "dev_standards", old_prefix: m[1], legacy_naming: "DEV-STANDARDS" })],
  [/^(.+?)_DEV_STANDARDS$/, (m) => ({ role: "dev_standards", old_prefix: m[1], legacy_naming: "DEV_STANDARDS" })],
];

// A moved path's role for the archive manifest, so the reconcile pass and migrate-import find
// each source without re-deriving it from a file name.
function classifyMove(relRaw) {
  const rel = relRaw.replace(/\\/g, "/");
  if (rel === "AGENTS.md" || rel === "CLAUDE.md" || rel === "CHANGELOG.md") return { role: "root_doc" };
  if (rel === ".gitignore") return { role: "gitignore" };
  if (rel === "AIDOCS/_index.json") return { role: "registry" };
  if (rel === AUTOMEMORY_SEED || rel.startsWith(`${AUTOMEMORY_SEED}/`)) return { role: "automemory_seed" };
  if (rel === "WDDOCS" || rel.startsWith("WDDOCS/")) return { role: "wddocs" };
  if (rel.startsWith("AIDOCS/") && rel.endsWith(".md")) {
    const base = rel.slice("AIDOCS/".length, -3);
    for (const [re, build] of DATA_DOC_ROLES) {
      const m = base.match(re);
      if (m) return build(m);
    }
  }
  return { role: "other" };
}

// Moves one path into the archive, keeping the first copy on a re-run.
function moveAside(root, archive, rel, moved) {
  const dst = join(archive, rel);
  if (!existsSync(join(root, rel)) || existsSync(dst)) return;
  mkdirSync(dirname(dst), { recursive: true });
  renameSync(join(root, rel), dst);
  moved.push({ path: rel, ...classifyMove(rel) });
}

// The data docs under any prefix, and the old engine's prune-archive folders
// (<NAME>_MEMORY_ARCHIVE and its siblings). The _SETUP_ARCHIVE destination falls outside both.
function dataDocsAndOldArchives(root) {
  const aidocs = join(root, "AIDOCS");
  if (!existsSync(aidocs)) return [];
  return readdirSync(aidocs).filter((f) => {
    const st = statSync(join(aidocs, f));
    return (/_.+\.md$/.test(f) && st.isFile()) || (/_(MEMORY|SESSION|BACKLOG)_ARCHIVE$/.test(f) && st.isDirectory());
  }).map((f) => `AIDOCS/${f}`);
}

// Copies a folder into the archive once, for the reconcile pass to read.
function snapshot(src, dst) {
  if (!src || !existsSync(src) || existsSync(dst)) return false;
  cpSync(src, dst, { recursive: true });
  return true;
}

// The source name is the prefix most moved docs carry, preferring one that differs from the
// target, so a renamed migration records the old name. Ties go to the first prefix seen.
function sourceProjectName(moved, name) {
  const counts = {};
  for (const e of moved) if (e.old_prefix) counts[e.old_prefix] = (counts[e.old_prefix] || 0) + 1;
  const best = (entries) => entries.reduce((top, e) => (e[1] > top[1] ? e : top), [null, 0])[0];
  const all = Object.entries(counts);
  return best(all.filter(([prefix]) => prefix !== name)) ?? best(all);
}

export function cmdMigrateArchive(args) {
  const name = flag(args, "--name");
  if (!validName(name)) { console.error("migrate-archive needs --name <PROJECT> (letter or digit, then letters / digits / _ / - only)"); process.exit(5); }
  const root = repoRoot();
  const archive = join(root, "AIDOCS", `${name}_SETUP_ARCHIVE`);

  // Said loudly, since the user may not know the deleted content was still in HEAD.
  const restored = preflightRestoreDeleted(root);
  if (restored.length > 0) {
    console.warn(`migrate-archive: pre-flight restored ${restored.length} tracked file(s) deleted from the worktree (still in HEAD), so the archive captures the real content:`);
    for (const f of restored) console.warn(`  + ${f}`);
  }

  // The registry is read before it moves: the runtime path, so the live rules are snapshotted,
  // and the privacy mode, so the .gitignore re-lay matches it.
  let runtime = null, privacy = "private";
  try {
    const idx = readJSON(join(root, "AIDOCS", "_index.json"));
    if (idx.privacy) privacy = idx.privacy;
    runtime = autoMemoryRuntime(idx);
  } catch { /* best-effort: no registry, default privacy and no runtime snapshot */ }

  const moved = [];
  for (const rel of KNOWN) moveAside(root, archive, rel, moved);
  // A canonical .gitignore goes down the moment the old one is archived, so a `git add` before
  // the reinstall never stages node_modules, TEMP, or a secret. init keeps it (write-if-missing)
  // and migrate-restore merges the archived custom lines back.
  const gitignore = join(root, ".gitignore");
  const gitignoreRelaid = !existsSync(gitignore);
  if (gitignoreRelaid) writeFileSync(gitignore, buildGitignore(privacy), "utf8");
  for (const rel of dataDocsAndOldArchives(root)) moveAside(root, archive, rel, moved);

  // The skill bodies are copied, not moved: init overwrites them, and the reconcile pass diffs
  // the copy against canonical to fold a legacy in-place edit into the right data doc.
  const skillSnapshot = snapshot(join(root, "AIDOCS", "SKILL"), join(archive, "AIDOCS", "SKILL"));
  // FRICTION: pre-engine projects kept their bodies in a plural AIDOCS/SKILLS/, which moves to
  // SKILLS_legacy/ so the reinstall never lays canonical SKILL/ beside it.
  const legacySkillsMoved = existsSync(join(root, "AIDOCS", "SKILLS")) && !existsSync(join(archive, "AIDOCS", "SKILLS_legacy"));
  if (legacySkillsMoved) {
    mkdirSync(join(archive, "AIDOCS"), { recursive: true });
    renameSync(join(root, "AIDOCS", "SKILLS"), join(archive, "AIDOCS", "SKILLS_legacy"));
    moved.push({ path: "AIDOCS/SKILLS", role: "legacy_skills" });
  }
  // The runtime rules and profile are copied, never moved: they are Claude Code's live state.
  const externalSnapshot = snapshot(runtime, join(archive, "external-automemory"));

  // A re-run keeps the first manifest, so a resumed partial run reads the same detection.
  const manifestPath = join(archive, "MANIFEST.json");
  if (!existsSync(manifestPath) && moved.length > 0) {
    const manifest = {
      schema_version: 1,
      target_project_name: name,
      source_project_name: sourceProjectName(moved, name),
      moved,
      skill_snapshot: skillSnapshot,
      legacy_skills_moved: legacySkillsMoved,
      external_snapshot: externalSnapshot,
      gitignore_relaid: gitignoreRelaid,
      preflight_restored: restored,
    };
    mkdirSync(archive, { recursive: true });
    writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  }

  const tail = `${skillSnapshot ? " + snapshotted AIDOCS/SKILL" : ""}${legacySkillsMoved ? " + swept legacy AIDOCS/SKILLS plural" : ""}${externalSnapshot ? " + captured external memory" : ""}`;
  console.log(`migrate-archive: moved ${moved.length} path(s)${tail} into ${archive} (move, not delete - the recovery net).`);
  if (gitignoreRelaid) console.log("migrate-archive: re-laid a canonical .gitignore at the project root (closes the no-ignore window before reinstall).");
  installLog(root, `migrate-archive: moved ${moved.length} path(s)${tail} into AIDOCS/${name}_SETUP_ARCHIVE${gitignoreRelaid ? ", re-laid root .gitignore" : ""}${restored.length > 0 ? `, pre-flight restored ${restored.length} deleted file(s) from HEAD` : ""}.`);
}
