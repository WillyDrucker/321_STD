// orphans.mjs - the project files the fetched upstream no longer has, backing the `orphans`
// command: safe (engine-only, nothing imports it), live-import (engine-only and still imported,
// held so a sweep cannot brick the running engine), review-skill, and review-automemory, the
// last two the project's to judge. --auto-drop-safe drops the safe class only.

import { existsSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";

import { plural } from "./args.mjs";
import { requireFetchedEngine } from "./fetchEngine.mjs";
import { AUTOMEMORY_SEED, autoMemorySeed, customizedPaths, repoRoot } from "./paths.mjs";

// The engine-only paths, where no user file lives: lib/ (flat) and the reference docs at the
// top of AIDOCS/tools. engine.mjs always ships, staging/ is the commit's working area, and
// state.json is machine-local, so none of them is listed.
function listEngineOnlyFiles(root) {
  const out = new Set();
  const toolsLib = join(root, "AIDOCS", "tools", "lib");
  if (existsSync(toolsLib)) {
    for (const f of readdirSync(toolsLib)) {
      const abs = join(toolsLib, f);
      if (statSync(abs).isFile()) out.add(`AIDOCS/tools/lib/${f}`);
    }
  }
  const toolsRoot = join(root, "AIDOCS", "tools");
  if (existsSync(toolsRoot)) {
    for (const f of readdirSync(toolsRoot)) {
      const abs = join(toolsRoot, f);
      if (!statSync(abs).isFile()) continue;
      if (/\.md$/.test(f)) out.add(`AIDOCS/tools/${f}`);
    }
  }
  return out;
}

function listSkillFiles(root) {
  const out = new Set();
  const dir = join(root, "AIDOCS", "SKILL");
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) {
    if (!/^SKILL_.+\.md$/.test(f)) continue;
    if (!statSync(join(dir, f)).isFile()) continue;
    out.add(`AIDOCS/SKILL/${f}`);
  }
  return out;
}

function listAutoMemoryFiles(root, seedRel) {
  const out = new Set();
  const dir = join(root, seedRel);
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)) {
    if (f === "MEMORY.md") continue;   // runtime index, not a seed rule
    if (f === ".gitkeep") continue;
    if (!/\.md$/.test(f)) continue;
    if (!statSync(join(dir, f)).isFile()) continue;
    out.add(`${seedRel}/${f}`);
  }
  return out;
}

export function classifyOrphans(index, source) {
  const root = repoRoot();
  const customizations = customizedPaths(index);
  // A project may keep its seed elsewhere. Upstream always ships the canonical folder.
  const projectSeed = autoMemorySeed(index);

  // An orphan's key is absent upstream and its path is not customized. The rules key on the
  // basename, so a project that moved its seed still matches upstream's layout.
  const orphansIn = (project, upstreamKeys, keyOf = (rel) => rel) =>
    [...project].filter((rel) => !upstreamKeys.has(keyOf(rel)) && !customizations.has(rel));

  // A module the local engine still imports is a rename whose new name has not landed, and
  // dropping it before the upgrade would brick the engine. The manifest's file_delete ops
  // remove it in the upgrade that lands its replacement.
  const live = liveImportedEngineFiles(root);
  const engineOrphans = orphansIn(listEngineOnlyFiles(root), listEngineOnlyFiles(source));
  const safe = engineOrphans.filter((rel) => !live.has(rel));
  const liveHeld = engineOrphans.filter((rel) => live.has(rel));

  const reviewSkill = orphansIn(listSkillFiles(root), listSkillFiles(source));
  const upstreamAutoBasenames = new Set([...listAutoMemoryFiles(source, AUTOMEMORY_SEED)].map((rel) => basename(rel)));
  const reviewAuto = orphansIn(listAutoMemoryFiles(root, projectSeed), upstreamAutoBasenames, (rel) => basename(rel));
  return { safe, liveHeld, reviewSkill, reviewAuto, source };
}

// Every module any local engine file imports (from, bare, or dynamic), as project-relative
// keys. Over-protective on purpose: a false positive only holds a dead file for its delete
// op, while a false negative risks the brick.
function liveImportedEngineFiles(root) {
  const toolsDir = join(root, "AIDOCS", "tools");
  const live = new Set();
  if (!existsSync(toolsDir)) return live;
  const mjs = [];
  const walk = (dir) => {
    for (const f of readdirSync(dir)) {
      const abs = join(dir, f);
      if (statSync(abs).isDirectory()) walk(abs);
      else if (/\.mjs$/.test(f)) mjs.push(abs);
    }
  };
  walk(toolsDir);
  const FROM_RE = /\bfrom\s*["'](\.[^"']+)["']/g;       // import ... from "./x" / export ... from "./x"
  const SIDE_RE = /\bimport\s*["'](\.[^"']+)["']/g;     // bare side-effect: import "./x"
  const CALL_RE = /\bimport\s*\(\s*["'](\.[^"']+)["']/g; // dynamic: import("./x")
  for (const abs of mjs) {
    let src;
    try { src = readFileSync(abs, "utf8"); } catch { continue; }   // best-effort: unreadable file skips
    for (const re of [FROM_RE, SIDE_RE, CALL_RE]) {
      for (const m of src.matchAll(re)) {
        const target = resolve(dirname(abs), m[1]);
        live.add(relative(root, target).split(/[\\/]/).join("/"));
      }
    }
  }
  return live;
}

// The orphans an upgrade leaves, one line per class, read while the fetched engine is still
// there, since a graduated project's upgrade removes it. Null when none are left.
export function orphansLeft(index, source) {
  const r = classifyOrphans(index, source);
  const groups = [["safe", r.safe], ["live-import", r.liveHeld], ["review-skill", r.reviewSkill], ["review-automemory", r.reviewAuto]].filter(([, list]) => list.length > 0);
  if (groups.length === 0) return null;
  return [`orphans left after the upgrade (\`orphans\` explains each class, after a fresh \`fetch-engine\`):`, ...groups.map(([name, list]) => `  ${name}: ${list.join(", ")}`)];
}

export function cmdOrphans(index, args = []) {
  const result = classifyOrphans(index, requireFetchedEngine("orphans"));
  const { safe, liveHeld, reviewSkill, reviewAuto } = result;
  const autoDrop = args.includes("--auto-drop-safe");
  const total = safe.length + liveHeld.length + reviewSkill.length + reviewAuto.length;

  if (total === 0) {
    console.log("orphans: no project files outside the upstream tree - nothing to clean.");
    return;
  }

  console.log(`orphans: ${total} ${plural(total, "file", "files")} in project not present in upstream at ${result.source}`);
  if (safe.length > 0) {
    console.log(`  safe (${safe.length}) - engine-only paths (AIDOCS/tools/lib/ + top-level AIDOCS/tools/*.md) the live engine no longer imports, mechanically safe to drop with --auto-drop-safe:`);
    for (const r of safe) console.log(`    - ${r}`);
  }
  if (liveHeld.length > 0) {
    console.log(`  live-import (${liveHeld.length}) - engine-only paths absent upstream but STILL imported by the local engine (a rename whose new name lands on the upgrade copy step). Held back from the safe class - dropping them pre-upgrade would brick the running engine. The manifest file_delete ops remove them in the upgrade that lands their replacements. Not dropped:`);
    for (const r of liveHeld) console.log(`    - ${r}`);
  }
  if (reviewSkill.length > 0) {
    console.log(`  review-skill (${reviewSkill.length}) - in AIDOCS/SKILL/, decide per file. A project-custom skill body (the project authored it) keeps - these do NOT belong in customizations[] (the array is for edits to canonical files). Project-custom files survive by absence in the copy step and will re-appear here each sync as a reminder. An abandoned canonical (deleted upstream without a file_delete / skill_delete op) drops:`);
    for (const r of reviewSkill) console.log(`    - ${r}`);
  }
  if (reviewAuto.length > 0) {
    console.log(`  review-automemory (${reviewAuto.length}) - in AIDOCS/automemory/, decide per file. A project_*, user_*, or reference_* file is usually project-owned (keep). A feedback_* not in upstream is either an abandoned canonical (drop) or a project-custom rule (keep). Nothing removes them on its own, so they never need listing in customizations[]. --auto-drop-safe never drops this class:`);
    for (const r of reviewAuto) console.log(`    - ${r}`);
  }

  if (!autoDrop) return;

  if (safe.length === 0) {
    const held = liveHeld.length ? `${liveHeld.length} live-import held for the manifest ops` : "";
    const judge = reviewSkill.length + reviewAuto.length ? "review-skill / review-automemory need AI judgment" : "";
    const tail = [held, judge].filter(Boolean).join(", ");
    console.log(`orphans --auto-drop-safe: no safe orphans to drop${tail ? ` (${tail})` : ""}.`);
    return;
  }
  const root = repoRoot();
  for (const rel of safe) {
    const abs = join(root, rel);
    rmSync(abs, { force: true });
  }
  console.log(`orphans --auto-drop-safe: dropped ${safe.length} ${plural(safe.length, "file", "files")} from engine-only paths:`);
  for (const r of safe) console.log(`    - ${r}`);
  const remaining = reviewSkill.length + reviewAuto.length;
  if (remaining > 0) console.log(`orphans --auto-drop-safe: ${remaining} ${plural(remaining, "file", "files")} left for AI judgment (${reviewSkill.length} review-skill, ${reviewAuto.length} review-automemory).`);
  if (liveHeld.length > 0) console.log(`orphans --auto-drop-safe: ${liveHeld.length} ${plural(liveHeld.length, "file", "files")} held in live-import (still imported by the local engine, removed by the manifest ops in the upgrade that lands their replacements).`);
}
