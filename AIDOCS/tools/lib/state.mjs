// state.mjs - the engine's machine-local state, backing the `state` command: the staging file a
// lane writes before commit, and state.json's watermarks, gates, and stamps. Both live under the
// active root's AIDOCS/tools, so an engine driven with --root reads the target's state.

import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { fromRoot, indexPath, stagingDir, statePath } from "./paths.mjs";

// The lanes that each own a staging file and a watermark.
export const SKILLS = ["updatesession", "updatememory"];

function stagingPath(skill) {
  return join(stagingDir(), `${skill}.json`);
}

export function loadStaging(skill) {
  const p = stagingPath(skill);
  if (!existsSync(p)) return null;
  return JSON.parse(readFileSync(p, "utf8"));
}

export function clearStaging(skill) {
  const p = stagingPath(skill);
  if (existsSync(p)) unlinkSync(p);
}

export function loadState() {
  const p = statePath();
  if (!existsSync(p)) return {};
  try { return JSON.parse(readFileSync(p, "utf8")); } catch { return {}; }
}

export function saveState(state) {
  const p = statePath();
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

export function reconcilePending() {
  return loadState().reconcile_pending === true;
}

// The moment an upgrade landed. -UpdateReview's window opens here, so the files the sync
// itself wrote never read as the project's own changes.
export function stampSynced() {
  const state = loadState();
  state.updatesync = { ...state.updatesync, last_synced_at: new Date().toISOString() };
  saveState(state);
}

// A slug's opening words are enough to recognize an arc, and a whole long slug only bloats
// every context read, so slugs are cut at a word boundary inside this limit.
const SLUG_CHARS = 60;

export function clipSlug(slug) {
  if (slug.length <= SLUG_CHARS) return slug;
  const cut = slug.slice(0, SLUG_CHARS);
  return slug[SLUG_CHARS] === "-" ? cut : cut.replace(/-[^-]*$/, "");
}

// A lane's rolling slug window, every slug cut, so the next commit writes short slugs and an
// old window shrinks on its own. FRICTION: an older state.json names it last_captured.
export function recentCaptured(entry) {
  if (Array.isArray(entry?.recent_captured)) return entry.recent_captured.map(clipSlug);
  if (Array.isArray(entry?.last_captured)) return entry.last_captured.map(clipSlug);
  return [];
}

// FRICTION: the lanes were once named target-first (sessionupdate, and session_update before
// that). The registry moved by manifest ops, but state.json sits outside the manifest's reach.
const LEGACY_WATERMARK_KEYS = {
  sessionupdate: "updatesession",
  session_update: "updatesession",
  memoryupdate: "updatememory",
  memory_update: "updatememory",
};

// Folds each legacy key into its lane and drops it, returning the renames done. The live key
// wins when both exist, since a watermark is advisory. upgrade runs this on every sync.
export function migrateLegacyWatermarkKeys() {
  const state = loadState();
  const renamed = [];
  for (const [legacy, canonical] of Object.entries(LEGACY_WATERMARK_KEYS)) {
    if (!(legacy in state)) continue;
    if (!(canonical in state)) state[canonical] = state[legacy];
    delete state[legacy];
    renamed.push(`${legacy} -> ${canonical}`);
  }
  if (renamed.length) saveState(state);
  return renamed;
}

// A doc ref to another project's file (an un-renamed <Other>_MEMORY.md after a rename) or an
// unresolved import marker means the reconcile is unfinished. The leader accepts a digit, as
// validName does, so a name like 321DONE-web is matched whole, never cut at its digits.
const DOC_REF = /\b([A-Za-z0-9][A-Za-z0-9_-]*)_(MEMORY|SESSION|BACKLOG|DEV-AUDIT|AUTO-PUSH)(?:_EXTENDED|_ARCHIVE)?\.md\b/g;
function scanReconcileResidue() {
  const out = [];
  let index;
  try { index = JSON.parse(readFileSync(indexPath(), "utf8")); } catch { return out; }
  const current = index.project_name;
  for (const key of ["updatememory.memory", "updatememory.memory_extended", "updatesession.session", "updatesession.session_extended"]) {
    const rel = index.files?.[key];
    if (!rel) continue;
    const abs = fromRoot(rel);
    if (!existsSync(abs)) continue;
    readFileSync(abs, "utf8").split("\n").forEach((line, i) => {
      if (line.includes("elided on import")) out.push(`${key}:${i + 1} unresolved import marker`);
      for (const m of line.matchAll(DOC_REF)) {
        if (current && m[1] !== current) out.push(`${key}:${i + 1} stale cross-project ref "${m[0]}" (rename to ${current})`);
      }
    });
  }
  return out;
}

// Clearing the gate ends the reconcile pass, whose direct edits bypass commit's stamp, so both
// lanes are stamped current, each keeping its slug window, and legacy keys drop. Every other key
// (the sync and send stamps) is kept as it is.
function clearReconcile(state) {
  const now = new Date().toISOString();
  const cleared = { ...state, reconcile_pending: false };
  for (const legacy of Object.keys(LEGACY_WATERMARK_KEYS)) delete cleared[legacy];
  for (const skill of SKILLS) {
    const entry = { runs: state[skill]?.runs || 0, last_committed_at: now };
    const recent = recentCaptured(state[skill]);
    if (recent.length) entry.recent_captured = recent;
    cleared[skill] = entry;
  }
  saveState(cleared);
}

// Setup sets the gate before the migration capture, so commit holds auto-prune and the
// capture stays additive. The reconcile pass clears it, refused on residue unless --force,
// so a half-finished reconcile cannot quietly graduate.
export function cmdState(args) {
  if (args.includes("--set-reconcile")) {
    saveState({ ...loadState(), reconcile_pending: true });
    console.log("state: reconcile_pending = true.");
    return;
  }
  if (args.includes("--clear-reconcile")) {
    const residue = args.includes("--force") ? [] : scanReconcileResidue();
    if (residue.length) {
      console.error(`state: ${residue.length} reconcile residue item(s) - the gate stays set (distill / rename, or --force to override):`);
      for (const r of residue) console.error(`  - ${r}`);
      process.exit(13);
    }
    clearReconcile(loadState());
    console.log("state: reconcile_pending = false. Lanes stamped current.");
    return;
  }
  console.log(JSON.stringify(loadState(), null, 2));
}
