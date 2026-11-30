// syncAutoMemory.mjs - keeps auto-memory's homes in step: upstream's shipped rules, the seed
// in the repo (auto_memory.seed), and the runtime the model loads (auto_memory.path). The
// newest body of each rule wins wherever it lives, so a project's newer edit is never
// overwritten by an older upstream one. The project owns its rule index and its profile.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

import { AUTOMEMORY_SEED, autoMemoryRuntime, autoMemorySeed, canonicalPath, customizedPaths, fromRoot, installEngineDir, isContained, PROFILE_FILE, RULE_FILE, repoRoot } from "./paths.mjs";

const PLACEHOLDER_PROFILE = "user_name.md";
const SNAPSHOT = ["TEMP", "engine-backup-pre-upgrade", "runtime-automemory"];

// A pointer line's link target, normalized so "./x.md" and "x.md" are one target.
function linkTarget(line) {
  const hit = line.match(/\]\(([^)]+\.md)\)/);
  return hit ? hit[1].replace(/^\.\//, "") : null;
}

function bullets(md) {
  return md.split(/\r?\n/).filter((l) => l.trim().startsWith("- "));
}

// Every read and write of the homes goes through this view. A dry run writes nothing, so it
// records each write, body and time, and later steps read those records, which keeps its
// counts equal to the real run's. A copy carries the source's time, so a body keeps the
// moment it was written in every home it reaches and the next comparison reads its age.
function makeView(dryRun) {
  const over = new Map(); // absolute path -> { text, at } | { gone: true }
  const key = (p) => resolve(p);
  const has = (p) => { const o = over.get(key(p)); return o ? !o.gone : existsSync(p); };
  const text = (p) => { const o = over.get(key(p)); if (o) return o.gone ? "" : o.text; return existsSync(p) ? readFileSync(p, "utf8") : ""; };
  const at = (p) => { const o = over.get(key(p)); if (o) return o.at ?? 0; return existsSync(p) ? statSync(p).mtimeMs : 0; };
  const list = (dir) => {
    const names = new Set(dir && existsSync(dir) ? readdirSync(dir) : []);
    for (const [p, o] of over) {
      if (!dir || dirname(p) !== key(dir)) continue;
      if (o.gone) names.delete(basename(p));
      else names.add(basename(p));
    }
    return [...names];
  };
  return {
    has, text, at, list,
    same: (a, b) => has(a) && has(b) && text(a) === text(b),
    copy: (from, to) => {
      const t = at(from);
      if (dryRun) { over.set(key(to), { text: text(from), at: t }); return; }
      copyFileSync(from, to);
      utimesSync(to, t / 1000, t / 1000);
    },
    write: (to, t) => { if (dryRun) over.set(key(to), { text: t, at: Date.now() }); else writeFileSync(to, t, "utf8"); },
    remove: (p) => { if (dryRun) over.set(key(p), { gone: true }); else rmSync(p, { force: true }); },
  };
}

// A runtime body about to be replaced lands in the pre-upgrade snapshot, the same net the
// engine-class copy has. Best-effort: a failed snapshot never blocks the sync.
function snapshotRuntimeFile(name, path) {
  try {
    const dst = join(fromRoot(SNAPSHOT.join("/")), name);
    mkdirSync(dirname(dst), { recursive: true });
    copyFileSync(path, dst);
  } catch { /* best-effort */ }
}

// The newest body of each rule and filled profile wins in every home. Upstream's copy competes
// unless the rule is customized or the seed itself is upstream (a sync run on demand). A tie
// keeps the project's body, since an overwrite is the one move that can lose an edit.
function settleRules({ srcDir, seedDir, runtimeDir, customized, selfSourced, dryRun }, v) {
  const tally = { refreshed: 0, mirrored: 0, promoted: 0, replaced: [], kept: [] };
  const own = (dir) => v.list(dir).filter((n) => RULE_FILE.test(n) || (PROFILE_FILE.test(n) && n !== PLACEHOLDER_PROFILE));
  const shipped = selfSourced ? [] : v.list(srcDir).filter((n) => RULE_FILE.test(n));
  for (const n of [...new Set([...shipped, ...own(seedDir), ...own(runtimeDir)])].sort()) {
    const seed = join(seedDir, n);
    const rt = runtimeDir ? join(runtimeDir, n) : null;
    const up = shipped.includes(n) && !customized.has(n) ? join(srcDir, n) : null;
    const project = [seed, rt].filter((p) => p && v.has(p)).sort((a, b) => v.at(b) - v.at(a))[0] ?? null;
    const winner = up && (!project || v.at(up) > v.at(project)) ? up : project;
    if (!winner) continue;
    if (up && winner === project && !v.same(up, project)) tally.kept.push(n);
    if (!v.same(winner, seed)) {
      v.copy(winner, seed);
      if (winner === up) tally.refreshed++; else tally.promoted++;
    }
    if (rt && !v.same(winner, rt)) {
      if (v.has(rt)) { tally.replaced.push(n); if (!dryRun) snapshotRuntimeFile(n, rt); }
      v.copy(winner, rt);
      tally.mirrored++;
    }
  }
  return tally;
}

// The placeholder profile reaches only a runtime with no profile at all (a fresh machine),
// and leaves the seed once the runtime carries a filled profile without it. Returns the
// count laid into the runtime.
function settlePlaceholder(seedDir, runtimeDir, v, notes) {
  const profiles = v.list(runtimeDir).filter((n) => PROFILE_FILE.test(n));
  const seedCopy = join(seedDir, PLACEHOLDER_PROFILE);
  if (profiles.length === 0 && v.has(seedCopy)) { v.copy(seedCopy, join(runtimeDir, PLACEHOLDER_PROFILE)); return 1; }
  if (profiles.some((n) => n !== PLACEHOLDER_PROFILE) && v.has(seedCopy) && !profiles.includes(PLACEHOLDER_PROFILE)) {
    v.remove(seedCopy);
    notes.push(`the seed's ${PLACEHOLDER_PROFILE} placeholder retired, the runtime carries the filled profile`);
  }
  return 0;
}

// An index in upstream order (upstream's hook text, or the project's own line for a rule
// whose project body won), then the project's lines, from this home and from the other home
// whose file now sits here. Deduped by target, nothing dropped. An upstream pointer whose
// target is absent is left out, so a renamed placeholder profile never leaves a stray line.
function reconcileIndex(upstreamMd, ownMd, otherMd, eol, dir, ownHooks, v) {
  const here = (l) => { const t = linkTarget(l); return !t || v.has(join(dir, t)); };
  const upstream = bullets(upstreamMd).filter(here).map((l) => ownHooks.get(linkTarget(l)) ?? l);
  const shipped = new Set(bullets(upstreamMd).map(linkTarget).filter(Boolean));
  const seen = new Set();
  const own = [];
  const take = (line, mustExist) => {
    const t = linkTarget(line);
    if (!t || shipped.has(t) || seen.has(t) || (mustExist && !here(line))) return;
    seen.add(t);
    own.push(line);
  };
  for (const line of bullets(ownMd)) take(line, false);
  for (const line of bullets(otherMd)) take(line, true);
  return [...upstream, ...own].join(eol) + eol;
}

// Both indexes, never a wholesale copy, which would delete the project's pointers to its own
// rules. Returns the count rewritten.
function reconcileIndexes(srcDir, seedDir, runtimeDir, projectWon, v) {
  const srcIndex = join(srcDir, "MEMORY.md");
  if (!existsSync(srcIndex)) return 0;
  const upstreamMd = readFileSync(srcIndex, "utf8");
  const ownHooks = new Map(bullets(v.text(join(seedDir, "MEMORY.md"))).filter((l) => projectWon.has(linkTarget(l))).map((l) => [linkTarget(l), l]));
  let rewritten = 0;
  for (const [dir, other] of [[seedDir, runtimeDir], [runtimeDir, seedDir]]) {
    if (!dir) continue;
    const target = join(dir, "MEMORY.md");
    const current = v.text(target);
    const eol = current.includes("\r\n") ? "\r\n" : "\n"; // do not churn a CRLF project
    const next = reconcileIndex(upstreamMd, current, other ? v.text(join(other, "MEMORY.md")) : "", eol, dir, ownHooks, v);
    if (next === current) continue;
    v.write(target, next);
    rewritten++;
  }
  return rewritten;
}

// Returns a report for the caller's output, or null when there was nothing to do. `source` is
// the tree whose seed folder holds what upstream ships: the fetched engine on an upgrade, the
// project itself on demand, where the newer of the seed and the runtime wins.
export function syncAutoMemory(source, index, dryRun) {
  const seedRel = autoMemorySeed(index);
  const seedDir = fromRoot(seedRel);
  const srcDir = join(source, AUTOMEMORY_SEED);
  if (!existsSync(srcDir) || !existsSync(seedDir)) return null;
  // A registry value is data. One with a ".." in it would read and write another tree.
  if (!isContained(repoRoot(), seedDir)) return `auto-memory: auto_memory.seed "${seedRel}" escapes the project root, refusing to sync`;

  const v = makeView(dryRun);
  const notes = [];
  const pathRef = index.auto_memory?.path;
  const runtimeDir = autoMemoryRuntime(index);
  if (pathRef && !runtimeDir) notes.push(`auto_memory.path "${pathRef}" is not absolute or "~"-relative, refusing to guess. Runtime NOT synced.`);
  if (runtimeDir && !dryRun && !existsSync(runtimeDir)) mkdirSync(runtimeDir, { recursive: true });

  const customized = new Set([...customizedPaths(index)].filter((p) => p.startsWith(`${seedRel}/`)).map((p) => p.slice(seedRel.length + 1)));
  const selfSourced = canonicalPath(srcDir) === canonicalPath(seedDir);
  const t = settleRules({ srcDir, seedDir, runtimeDir, customized, selfSourced, dryRun }, v);
  if (runtimeDir) t.mirrored += settlePlaceholder(seedDir, runtimeDir, v, notes);
  const indexes = reconcileIndexes(srcDir, seedDir, runtimeDir, new Set([...customized, ...t.kept]), v);

  if (t.refreshed + t.mirrored + t.promoted + indexes + t.kept.length + notes.length === 0) return null;
  const lines = [`auto-memory: ${t.mirrored} rule(s) mirrored to runtime, ${t.promoted} promoted to the seed, ${indexes} index(es) reconciled`];
  if (t.refreshed) lines.push(`  auto-memory: ${t.refreshed} upstream rule(s) refreshed in the seed at ${seedRel}`);
  if (t.replaced.length) lines.push(`  auto-memory: newer bodies replaced the runtime's ${t.replaced.join(", ")} (prior bodies are in the pre-upgrade snapshot)`);
  if (t.kept.length) lines.push(`  auto-memory: kept this project's newer ${t.kept.join(", ")} over upstream's (/321 -UpdateReview sends them upstream)`);
  for (const n of notes) lines.push(`  auto-memory: ${n}`);
  return lines.join("\n");
}

// The fetched engine defines what upstream ships when one is present (a migration keeps
// INSTALL/engine until graduation), otherwise the project's own seed does.
const onDemandSource = () => (existsSync(installEngineDir()) ? installEngineDir() : repoRoot());

// The sync on demand. Backs the `sync-automemory` CLI command.
export function cmdSyncAutoMemory(index, args) {
  const dryRun = args.includes("--dry-run");
  const report = syncAutoMemory(onDemandSource(), index, dryRun);
  console.log(report ? `${report}${dryRun ? " (dry-run)" : ""}` : "auto-memory: both homes already in step.");
}

// Doctor's advisory: what an on-demand sync would do now, measured by the same dry run.
// FRICTION: a project's runtime once carried stale shipped bodies and dozens of unversioned
// rules for weeks while every doctor read clean, since nothing compared the two homes.
export function autoMemoryDrift(index) {
  const report = syncAutoMemory(onDemandSource(), index, true);
  if (!report) return [];
  const said = report.split("\n").map((l) => l.replace(/^\s*auto-memory: /, "")).join(". ");
  return [`the seed and the runtime are out of step. A dry sync reports: ${said}. Run \`node AIDOCS/tools/engine.mjs sync-automemory\` to apply it`];
}
