// fetchEngine.mjs - lands an engine source in INSTALL/engine, backing the `fetch-engine` command:
// a blobless clone of a remote, or a copy of a local tree (the offline and test path). The
// commands that read the fetched engine (compare, merge-status, orphans, upgrade) reach it
// through the guards here.

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, statSync, utimesSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";

import { flag } from "./args.mjs";
import { cleanCommitTimes } from "./git.mjs";
import { AUTOMEMORY_SEED, indexPath, installEngineDir, readJSON, repoRoot } from "./paths.mjs";

// Only what an engine command reads travels: the suite runs from the source repository, the
// user's WDDOCS are never templated, the machine-local MCP config never leaves its machine, and
// the review queue holds other projects' private reports.
const EXCLUDE = new Set(["INSTALL", ".git", "TEMP", "node_modules", "test", "WDDOCS", ".mcp.json", "REVIEW"]);

// The fetched engine's folder, or exit 20. Run from inside a fetched tree without --root, the
// engine reads its own clone as the project and looks for INSTALL/engine/INSTALL/engine, so
// the error names the missing flag.
export function requireFetchedEngine(cmd) {
  const root = repoRoot();
  const source = installEngineDir();
  if (existsSync(source)) return source;
  const hint = /[\\/]INSTALL[\\/]engine[\\/]?$/.test(root)
    ? ` It looks like you ran the fetched engine without --root. Try: \`node "${root}/AIDOCS/tools/engine.mjs" ${cmd} --root <project-root>\`, or run the project's own engine from its root.`
    : "";
  console.error(`${cmd}: no fetched engine at ${source}. Run \`fetch-engine\` first.${hint}`);
  process.exit(20);
}

// The fetched engine's folder, registry, and manifest ops, for the commands that compare
// versions and journals.
export function fetchedEngine(cmd) {
  const source = requireFetchedEngine(cmd);
  const registry = join(source, "AIDOCS", "_index.json");
  if (!existsSync(registry)) { console.error(`${cmd}: fetched engine has no _index.json at ${registry}`); process.exit(20); }
  const manifest = join(source, "AIDOCS", "MANIFEST.json");
  return { source, index: readJSON(registry), operations: existsSync(manifest) ? readJSON(manifest).operations || [] : [] };
}

// With neither --from nor --repo, the registry's engine.upstream names the source, since the
// project already knows where it installed from. An explicit flag still wins.
function upstreamOf() {
  try { return existsSync(indexPath()) ? readJSON(indexPath()).engine?.upstream : undefined; } catch { return undefined; }
}

export function cmdFetchEngine(args) {
  const from = flag(args, "--from");
  let repo = flag(args, "--repo");
  const ref = flag(args, "--ref") || "main";
  if (!from && !repo) {
    repo = upstreamOf();
    if (repo) console.log(`fetch-engine: defaulting --repo to engine.upstream (${repo}).`);
  }
  const dest = installEngineDir();
  // graduate removed INSTALL/, so a later sync recreates the parent.
  mkdirSync(dirname(dest), { recursive: true });
  if (existsSync(dest)) rmSync(dest, { recursive: true, force: true });

  if (from) {
    const src = resolve(from);
    // Each file keeps its own change time, which the auto-memory sync compares.
    cpSync(src, dest, {
      recursive: true,
      preserveTimestamps: true,
      filter: (p) => { const r = relative(src, p); return r === "" || !EXCLUDE.has(r.split(/[\\/]/)[0]); },
    });
    stampRuleTimes(dest, src);
    console.log(`fetch-engine: copied ${src} -> ${dest}`);
    return;
  }
  if (!repo) { console.error("fetch-engine needs --from <dir> or --repo <url>"); process.exit(5); }
  // A value that begins with "-" would read as a git option (an --upload-pack=<command> runs
  // it), and engine.upstream is registry data, so the shape is refused and the options end.
  if (repo.startsWith("-") || ref.startsWith("-")) { console.error("fetch-engine: --repo and --ref must not begin with '-'"); process.exit(5); }
  try {
    // Blobless rather than shallow, so the history still says when each rule last changed.
    execFileSync("git", ["clone", "--filter=blob:none", "--branch", ref, "--quiet", "--", repo, dest], { stdio: ["ignore", "pipe", "ignore"] });
    console.log(`fetch-engine: cloned ${repo}@${ref} -> ${dest}`);
  } catch (e) {
    console.error(`fetch-engine: clone failed (offline?): ${e.message}`);
    process.exit(21);
  }
  stampRuleTimes(dest, dest);
}

// Git stamps what it writes with its own time, so each auto-memory rule the source's history
// holds clean takes the older of its file time and its last commit, and the newest-wins sync
// reads upstream's real age. A rule with uncommitted edits keeps its file time.
function stampRuleTimes(dest, history) {
  for (const [name, committed] of cleanCommitTimes(history, AUTOMEMORY_SEED)) {
    const p = join(dest, AUTOMEMORY_SEED, name);
    if (!existsSync(p)) continue;
    const at = Math.min(statSync(p).mtimeMs / 1000, committed);
    utimesSync(p, at, at);
  }
}
