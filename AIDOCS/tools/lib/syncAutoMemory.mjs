// syncAutoMemory.mjs - keeps auto-memory's homes in step: upstream's shipped rules, the seed
// in the repo (auto_memory.seed), and the runtime the model loads (auto_memory.path). The
// newest body of each rule wins wherever it lives, so a project's newer edit is never
// overwritten by an older upstream one. The project owns its rule index and its profile.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

import { cleanCommitTimes } from "./git.mjs";
import { AUTOMEMORY_SEED, autoMemoryRuntime, autoMemorySeed, canonicalPath, customizedPaths, fromRoot, installEngineDir, isContained, PROFILE_FILE, RULE_FILE, repoRoot } from "./paths.mjs";

const PLACEHOLDER_PROFILE = "user_name.md";
const SNAPSHOT = ["TEMP", "engine-backup-pre-upgrade", "runtime-automemory"];
// The report's lead for index lines the reconcile gave new words, which doctor's advice reads.
const REWORDED = "index line(s) reworded";

// A pointer line's link target, normalized so "./x.md" and "x.md" are one target.
function linkTarget(line) {
  const hit = line.match(/\]\(([^)]+\.md)\)/);
  return hit ? hit[1].replace(/^\.\//, "") : null;
}

function bullets(md) {
  return md.split(/\r?\n/).filter((l) => l.trim().startsWith("- "));
}

const lf = (s) => s.replace(/\r\n/g, "\n");

// Every read and write of the homes goes through this view. A dry run records each write,
// body and time, so later steps read them and its counts equal the real run's. A copy keeps
// the source's time, and a seed file git holds clean reads no newer than its last commit
// (`committed`), since git stamps what it writes with its own time.
function makeView(dryRun, committed) {
  const over = new Map(); // absolute path -> { text, at } | { gone: true }
  const key = (p) => resolve(p);
  const has = (p) => { const o = over.get(key(p)); return o ? !o.gone : existsSync(p); };
  const text = (p) => { const o = over.get(key(p)); if (o) return o.gone ? "" : o.text; return existsSync(p) ? readFileSync(p, "utf8") : ""; };
  const at = (p) => {
    const o = over.get(key(p));
    if (o) return o.at ?? 0;
    if (!existsSync(p)) return 0;
    return Math.min(statSync(p).mtimeMs, committed.get(key(p)) ?? Infinity);
  };
  const list = (dir) => {
    const names = new Set(dir && existsSync(dir) ? readdirSync(dir) : []);
    for (const [p, o] of over) {
      if (!dir || dirname(p) !== key(dir)) continue;
      if (o.gone) names.delete(basename(p));
      else names.add(basename(p));
    }
    return [...names];
  };
  // A body keeps the line endings its destination already uses, so a CRLF checkout never puts
  // CRs into an LF runtime and two bodies that differ only in endings are the same body.
  const endings = (to) => ((has(to) ? text(to) : text(join(dirname(to), "MEMORY.md"))).includes("\r\n") ? "\r\n" : "\n");
  return {
    has, text, at, list,
    same: (a, b) => has(a) && has(b) && lf(text(a)) === lf(text(b)),
    copy: (from, to) => {
      const t = at(from);
      const body = lf(text(from)).replace(/\n/g, endings(to));
      if (dryRun) { over.set(key(to), { text: body, at: t }); return; }
      writeFileSync(to, body, "utf8");
      utimesSync(to, t / 1000, t / 1000);
      committed.delete(key(to));
    },
    write: (to, t) => { if (dryRun) over.set(key(to), { text: t, at: Date.now() }); else { writeFileSync(to, t, "utf8"); committed.delete(key(to)); } },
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
  const tally = { refreshed: 0, mirrored: 0, promoted: 0, replaced: [], kept: [], keptFrom: new Map() };
  const own = (dir) => v.list(dir).filter((n) => RULE_FILE.test(n) || (PROFILE_FILE.test(n) && n !== PLACEHOLDER_PROFILE));
  const shipped = selfSourced ? [] : v.list(srcDir).filter((n) => RULE_FILE.test(n));
  for (const n of [...new Set([...shipped, ...own(seedDir), ...own(runtimeDir)])].sort()) {
    const seed = join(seedDir, n);
    const rt = runtimeDir ? join(runtimeDir, n) : null;
    const up = shipped.includes(n) && !customized.has(n) ? join(srcDir, n) : null;
    const project = [seed, rt].filter((p) => p && v.has(p)).sort((a, b) => v.at(b) - v.at(a))[0] ?? null;
    const winner = up && (!project || v.at(up) > v.at(project)) ? up : project;
    if (!winner) continue;
    if (up && winner === project && !v.same(up, project)) { tally.kept.push(n); tally.keptFrom.set(n, project === seed ? seedDir : runtimeDir); }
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

const pointerIn = (line) => (line.trim().startsWith("- ") ? linkTarget(line) : null);

// Where a pointer new to an index lands: after the last pointer like it in the section (the
// run between headings) holding the most of them, alike first by kind and prefix, then prefix,
// then kind. So a new upstream rule joins the section where the project keeps upstream's rules,
// even when the project filed one of them among its own.
function placeFor(out, t, shipped) {
  const prefix = (n) => n.split("_")[0];
  const sections = [[]];
  out.forEach((l, i) => { if (/^\s*#/.test(l)) sections.push([]); else if (pointerIn(l)) sections.at(-1).push([i, pointerIn(l)]); });
  const alike = [(u) => shipped.has(u) === shipped.has(t) && prefix(u) === prefix(t), (u) => prefix(u) === prefix(t), (u) => shipped.has(u) === shipped.has(t)];
  for (const like of alike) {
    const best = sections.map((s) => s.filter(([, u]) => like(u))).reduce((a, b) => (b.length > a.length ? b : a));
    if (best.length) return best.at(-1)[0] + 1;
  }
  return out.length;
}

// One index reconciled in place, so the title, notes and headings a project wrote stay where
// it wrote them. A pointer takes the words `hooks` gives its rule, a shipped pointer whose file
// left this home goes, and a pointer new here lands where placeFor puts it. Deduped by
// target. A project pointer is never dropped. `reworded` names each line that took new words.
function reconcileIndex(current, eol, dir, shipped, hooks, additions, v) {
  const lines = current.split(/\r?\n/);
  if (lines.at(-1) === "") lines.pop();
  const seen = new Set();
  const out = [];
  const reworded = [];
  for (const line of lines) {
    const t = pointerIn(line);
    if (!t) { out.push(line); continue; }
    if (seen.has(t) || (shipped.has(t) && !v.has(join(dir, t)))) continue;
    seen.add(t);
    const next = hooks.get(t) ?? line;
    if (next !== line) reworded.push(t);
    out.push(next);
  }
  for (const line of additions) {
    const t = pointerIn(line);
    if (!t || seen.has(t) || !v.has(join(dir, t))) continue;
    seen.add(t);
    out.splice(placeFor(out, t, shipped), 0, hooks.get(t) ?? line);
  }
  return { text: out.join(eol) + eol, reworded };
}

// Both indexes, each in place, never a wholesale copy. A shipped rule's words are upstream's
// hook, the seed's own line for a customized rule, and the winning home's line where the
// project's body won (`keptFrom`, rule to home). A project rule keeps each home's own line,
// and the other home's pointer arrives with its file. A null srcDir means no upstream.
function reconcileIndexes(srcDir, seedDir, runtimeDir, customized, keptFrom, v) {
  const srcIndex = srcDir ? join(srcDir, "MEMORY.md") : null;
  if (srcIndex && !existsSync(srcIndex)) return { rewritten: 0, reworded: [] };
  const upstream = srcIndex ? bullets(readFileSync(srcIndex, "utf8")) : [];
  const shipped = new Set(upstream.map(linkTarget).filter(Boolean));
  const homes = [[seedDir, runtimeDir], [runtimeDir, seedDir]].filter(([dir]) => dir);
  const texts = new Map(homes.map(([dir]) => [dir, v.text(join(dir, "MEMORY.md"))]));
  const lineIn = (dir, t) => (dir && texts.has(dir) ? bullets(texts.get(dir)).find((l) => linkTarget(l) === t) : undefined);
  const hooks = new Map(upstream.map((l) => [linkTarget(l), l]));
  for (const t of shipped) {
    const home = customized.has(t) ? seedDir : keptFrom.get(t);
    const own = home ? (lineIn(home, t) ?? lineIn(seedDir, t) ?? lineIn(runtimeDir, t)) : undefined;
    if (own) hooks.set(t, own);
  }
  let rewritten = 0;
  const reworded = [];
  for (const [dir, other] of homes) {
    const current = texts.get(dir);
    const eol = current.includes("\r\n") ? "\r\n" : "\n"; // do not churn a CRLF project
    const next = reconcileIndex(current, eol, dir, shipped, hooks, [...upstream, ...bullets(texts.get(other) ?? "")], v);
    if (next.text === current) continue;
    v.write(join(dir, "MEMORY.md"), next.text);
    rewritten++;
    reworded.push(...next.reworded.map((t) => `${dir === seedDir ? "the seed's" : "the runtime's"} ${t}`));
  }
  return { rewritten, reworded };
}

// With auto_memory.agents_mirror on, AGENTS.md lists every seed rule for a model that cannot
// load Claude's memory. A new rule's pointer goes after the mirror's last one, in the seed
// index's words, and a pointer to a rule that left goes. The sync adds the rules, so it keeps
// the mirror. A mirror with no pointer yet has no place to grow, which doctor names.
function mirrorAgents(index, seedDir, v) {
  const rel = index.paths?.agents_md;
  if (index.auto_memory?.agents_mirror !== true || !rel || !v.has(fromRoot(rel))) return { added: 0, dropped: 0 };
  const md = v.text(fromRoot(rel));
  const lines = md.split(/\r?\n/);
  const pointer = (l) => { const t = l.trim().startsWith("- ") ? linkTarget(l) : null; return t && !t.includes("/") && (RULE_FILE.test(t) || PROFILE_FILE.test(t)) ? t : null; };
  const mirror = lines.map((l, i) => (pointer(l) ? i : -1)).filter((i) => i >= 0);
  if (mirror.length === 0) return { added: 0, dropped: 0 };
  const linked = new Set(mirror.map((i) => pointer(lines[i])));
  const add = bullets(v.text(join(seedDir, "MEMORY.md"))).filter((l) => { const t = pointer(l); return t && !linked.has(t) && v.has(join(seedDir, t)); });
  const gone = new Set(mirror.filter((i) => !v.has(join(seedDir, pointer(lines[i])))));
  if (add.length === 0 && gone.size === 0) return { added: 0, dropped: 0 };
  const last = mirror[mirror.length - 1];
  const next = lines.flatMap((l, i) => [...(gone.has(i) ? [] : [l]), ...(i === last ? add : [])]);
  v.write(fromRoot(rel), next.join(md.includes("\r\n") ? "\r\n" : "\n"));
  return { added: add.length, dropped: gone.size };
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

  const committed = new Map([...cleanCommitTimes(repoRoot(), seedRel)].map(([name, sec]) => [resolve(join(seedDir, name)), sec * 1000]));
  const v = makeView(dryRun, committed);
  const notes = [];
  const pathRef = index.auto_memory?.path;
  const runtimeDir = autoMemoryRuntime(index);
  if (pathRef && !runtimeDir) notes.push(`auto_memory.path "${pathRef}" is not absolute or "~"-relative, refusing to guess. Runtime NOT synced.`);
  if (runtimeDir && !dryRun && !existsSync(runtimeDir)) mkdirSync(runtimeDir, { recursive: true });

  const customized = new Set([...customizedPaths(index)].filter((p) => p.startsWith(`${seedRel}/`)).map((p) => p.slice(seedRel.length + 1)));
  const selfSourced = canonicalPath(srcDir) === canonicalPath(seedDir);
  const t = settleRules({ srcDir, seedDir, runtimeDir, customized, selfSourced, dryRun }, v);
  if (runtimeDir) t.mirrored += settlePlaceholder(seedDir, runtimeDir, v, notes);
  // A project's own sync on demand has no upstream, so its seed index never lends its words to
  // the runtime's lines. The template's seed is upstream, so there it still does.
  const indexes = reconcileIndexes(selfSourced && index.privacy !== "full" ? null : srcDir, seedDir, runtimeDir, customized, t.keptFrom, v);
  const agents = mirrorAgents(index, seedDir, v);

  if (t.refreshed + t.mirrored + t.promoted + indexes.rewritten + t.kept.length + agents.added + agents.dropped + notes.length === 0) return null;
  const lines = [`auto-memory: ${t.mirrored} rule(s) mirrored to runtime, ${t.promoted} promoted to the seed, ${indexes.rewritten} index(es) reconciled`];
  if (indexes.reworded.length) lines.push(`  auto-memory: ${REWORDED}: ${indexes.reworded.join(", ")}`);
  if (t.refreshed) lines.push(`  auto-memory: ${t.refreshed} upstream rule(s) refreshed in the seed at ${seedRel}`);
  if (agents.added + agents.dropped) lines.push(`  auto-memory: the AGENTS mirror gained ${agents.added} pointer(s) and dropped ${agents.dropped}`);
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
  const run = "`node AIDOCS/tools/engine.mjs sync-automemory`";
  // A reworded line loses words someone may have chosen, so the advice names it before the run.
  const next = report.includes(REWORDED) ? `The sync replaces the words of each reworded line, so read those lines before you run ${run}` : `Run ${run} to apply it`;
  return [`the seed and the runtime are out of step. A dry sync reports: ${said}. ${next}`];
}
