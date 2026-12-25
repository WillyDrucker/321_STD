// archive.mjs - what an update ends with: a main and EXTENDED pair past its cap moves its oldest
// bullets and their entries into AIDOCS/<NAME>_<LANE>_ARCHIVE/ until both sit at prune_to, and what
// has sat in an archive for 30 days is deleted. The sections above the log never move.

import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

import { bulletExtendedAnchor, cappedLines, findLifoSubsectionBounds, findSectionBounds } from "./markdown.mjs";
import { fromRoot, resolveFile } from "./paths.mjs";
import { fileStamp, plural } from "./text.mjs";

const KEEP_MS = 30 * 24 * 60 * 60_000;
const NO_CAP = { cap: Infinity, prune_to: Infinity };
const archiveOf = (mainPath) => mainPath.replace(/\.md$/, "_ARCHIVE");
const HEADER = "# Archive\n\n**Purpose:** The oldest entries of a full log, moved here by an update and deleted after 30 days. An `_EXTENDED` file holds the details of the bullets in the file with the same time in its name.\n";

// Drops the oldest bullets, each with its entry, until both files sit at prune_to. Returns the
// trimmed texts and what left them, or null when neither was past its cap.
function trim(main, extended, mainSize, extendedSize) {
  const size = (lines) => cappedLines(lines);
  const lines = main.split("\n");
  const ext = extended.split("\n");
  if (size(lines) <= mainSize.cap && size(ext) <= extendedSize.cap) return null;
  const bullets = [];
  const entries = [];
  for (;;) {
    const mainOver = size(lines) > mainSize.prune_to;
    if (!mainOver && size(ext) <= extendedSize.prune_to) break;
    const log = findSectionBounds(lines, "lifo");
    // With only EXTENDED over, a plain bullet would make no room there, so the oldest [+] goes.
    const at = lines.findLastIndex((l, i) => i > log.startIdx && i < log.endIdx && l.startsWith("- ") && (mainOver || bulletExtendedAnchor(l)));
    if (at === -1) break;
    const [bullet] = lines.splice(at, 1);
    bullets.push(bullet);
    const entry = findLifoSubsectionBounds(ext, bulletExtendedAnchor(bullet));
    if (entry) entries.push(ext.splice(entry.startIdx, entry.endIdx - entry.startIdx).join("\n").trim());
  }
  return bullets.length ? { main: lines.join("\n"), extended: ext.join("\n"), bullets, entries } : null;
}

// A new archive file, or one more section in the one this minute already made.
function put(path, stamp, body) {
  if (existsSync(path)) appendFileSync(path, `\n## ${stamp} (additional)\n\n${body}\n`, "utf8");
  else writeFileSync(path, `${HEADER}\n## ${stamp}\n\n${body}\n`, "utf8");
}

export function archiveOldest(index, keys) {
  const stamp = fileStamp();
  for (const key of keys) {
    const [mainSize, extendedSize] = [key, `${key}_extended`].map((k) => index.sizes?.[k] ?? NO_CAP);
    const [mainPath, extendedPath] = [resolveFile(index, key), resolveFile(index, `${key}_extended`)];
    const moved = trim(readFileSync(mainPath, "utf8"), readFileSync(extendedPath, "utf8"), mainSize, extendedSize);
    if (!moved) continue;
    // The archive is written before the live files change, so a failed write leaves the content
    // in place, and at worst it is there twice.
    const dir = archiveOf(mainPath);
    mkdirSync(dir, { recursive: true });
    put(join(dir, `${stamp}_${basename(mainPath)}`), stamp, moved.bullets.join("\n"));
    if (moved.entries.length) put(join(dir, `${stamp}_${basename(extendedPath)}`), stamp, moved.entries.join("\n\n"));
    writeFileSync(mainPath, moved.main, "utf8");
    writeFileSync(extendedPath, moved.extended, "utf8");
    console.log(`mark: moved the ${moved.bullets.length} oldest ${plural(moved.bullets.length, "bullet", "bullets")} of ${key} into ${basename(dir)}.`);
  }
}

const LOGS = ["updatesession.session", "updatememory.memory", "updatememory.backlog"];

// When a file went into its archive: the day in the name an update gave it, or never for a name no
// update writes. The setup's files count from the day they were copied in, since old notes keep an
// old date.
function movedAt(path, log) {
  const [, y, m, d, from] = basename(path).match(/^(\d{4})(\d\d)(\d\d)(?:-\d{4})?_(.+?)(?:_EXTENDED)?\.md$/) ?? [];
  return from === log ? Date.parse(`${y}-${m}-${d}`) : Infinity;
}
function copiedAt(path) {
  const s = statSync(path);
  return basename(path) === ".gitkeep" ? Infinity : Math.max(s.mtimeMs, s.ctimeMs, s.birthtimeMs);
}

// An archive is a recovery net, not history. The setup's waits until the setup is over.
export function clearOldArchives(index, now = Date.now()) {
  let gone = 0;
  const clear = (dir, archivedAt) => {
    if (!existsSync(dir)) return;
    const before = gone;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      // An update writes no subfolders, and the setup copies whole ones in.
      if (entry.isDirectory()) { if (archivedAt === copiedAt) clear(path, archivedAt); }
      else if (entry.isFile() && now - archivedAt(path) > KEEP_MS) { rmSync(path); gone++; }
    }
    if (gone > before && readdirSync(dir).length === 0) rmdirSync(dir);
  };
  for (const main of LOGS.map((key) => index.files?.[key]).filter(Boolean)) {
    const log = basename(main, ".md");
    clear(archiveOf(fromRoot(main)), (path) => movedAt(path, log));
  }
  if (index.graduated === true) clear(fromRoot(`AIDOCS/${index.project_name}_SETUP_ARCHIVE`), copiedAt);
  return gone;
}
