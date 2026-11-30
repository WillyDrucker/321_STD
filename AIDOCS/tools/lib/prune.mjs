// prune.mjs - post-commit auto-prune. Either side of a main + EXTENDED pair over its cap,
// measured on the LIFO alone, archives bullet/sub-section pairs oldest first into
// AIDOCS/<NAME>_<LANE>_ARCHIVE/ under one timestamp until both sit at prune_to. The static
// sections above the LIFO never count and never move, and this commit's fresh bullets stay.

import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

import { plural } from "./args.mjs";
import { bulletExtendedAnchor, cappedLines, findLifoSubsectionBounds, findSectionBounds } from "./markdown.mjs";
import { fileStamp, resolveFile } from "./paths.mjs";

// Remove a `### sub-section` by anchor, returning the new content and the removed
// block (trimmed) for the archive, or removed: null when the anchor is absent.
function removeSubsection(content, anchor) {
  const lines = content.split("\n");
  const b = findLifoSubsectionBounds(lines, anchor);
  if (!b) return { content, removed: null };
  const removed = lines.slice(b.startIdx, b.endIdx).join("\n").trim();
  return { content: [...lines.slice(0, b.startIdx), ...lines.slice(b.endIdx)].join("\n"), removed };
}

// Bullet and sub-section pairs dropped bottom-up until both sides sit at prune_to or only
// protected bullets remain, once either side is past its cap. extended is null for a lane with
// no pair. Returns the trimmed texts with the bullets and sub-sections in archive order, or null
// when nothing needed pruning.
function trim(main, extended, mainCap, mainPruneTo, extCap, extPruneTo, isProtected) {
  const measure = (text) => cappedLines(text.split("\n"));
  const mainOver = measure(main) > mainCap;
  const extOver = extended != null && extCap != null && measure(extended) > extCap;
  if (!mainOver && !extOver) return null;

  const lines = main.split("\n");
  let ext = extended;
  const bullets = [];
  const subsections = [];
  while (true) {
    const stillMainOver = cappedLines(lines) > mainPruneTo;
    const stillExtOver = extended != null && extPruneTo != null && ext != null && measure(ext) > extPruneTo;
    if (!stillMainOver && !stillExtOver) break;
    const lifo = findSectionBounds(lines, "lifo");
    if (!lifo) break;
    // With only extended over, a plain bullet would shrink main and never extended, so the
    // lowest [+] bullet goes, taking its sub-section with it.
    const extOnly = !stillMainOver && stillExtOver;
    let dropIdx = -1;
    for (let i = lifo.endIdx - 1; i > lifo.startIdx; i--) {
      if (!lines[i].startsWith("- ") || isProtected(lines[i])) continue;
      if (extOnly && !bulletExtendedAnchor(lines[i])) continue;
      dropIdx = i;
      break;
    }
    if (dropIdx === -1) break;
    const bullet = lines[dropIdx];
    lines.splice(dropIdx, 1);
    bullets.push(bullet);
    const anchor = bulletExtendedAnchor(bullet);
    if (anchor && ext != null) {
      const r = removeSubsection(ext, anchor);
      ext = r.content;
      if (r.removed) subsections.push(r.removed);
    }
  }
  if (bullets.length === 0) return null;
  return { main: lines.join("\n"), extended: ext, bullets, subsections };
}

const ARCHIVE_HEADER = "# Archive\n\n**Purpose:** Pruned LIFO overflow paired with its extended counterpart, kept as the recovery net. Each datestamped file in this folder is one auto-prune pass - main bullets in one file, the matching sub-sections in its _EXTENDED twin under the same stamp.\n";

// Write a fresh archive file with the header, or append a new dated section when the
// same timestamp file already exists (a same-minute re-prune, rare but supported).
function appendOrCreate(path, stamp, body) {
  if (existsSync(path)) appendFileSync(path, `\n## ${stamp} (additional)\n\n${body}\n`, "utf8");
  else writeFileSync(path, `${ARCHIVE_HEADER}\n## ${stamp}\n\n${body}\n`, "utf8");
}

// Archive the bullets a drop_bullet removed into the same dated recovery file the
// prune writes (move, not delete). No paired sub-sections ride along: a [+]
// bullet's sub-section leaves by its own EXTENDED drop, which commit requires.
export function archiveBullets(index, key, bullets) {
  if (bullets.length === 0) return;
  const mainPath = resolveFile(index, key);
  const archiveDir = mainPath.replace(/\.md$/, "_ARCHIVE");
  mkdirSync(archiveDir, { recursive: true });
  const stamp = fileStamp();
  appendOrCreate(join(archiveDir, `${stamp}_${basename(mainPath)}`), stamp, bullets.join("\n"));
  const folderName = archiveDir.split(/[\\/]/).pop();
  console.log(`commit: archived ${bullets.length} dropped bullet(s) from ${key} into ${folderName}/${stamp}_* (move, not delete).`);
}

export function autoPrune(index, editedKeys, fresh) {
  const isProtected = (line) => fresh.has(line);
  // Either lane being edited brings the pair under scrutiny - an extended edit can push
  // the pair over its cap even when main is untouched, so its main key still gets a check.
  const mainKeys = new Set();
  for (const key of editedKeys) {
    if (key.endsWith("_extended")) {
      const m = key.replace(/_extended$/, "");
      if (index.files?.[m] && index.sizes?.[m]) mainKeys.add(m);
    } else if (index.sizes?.[key]) {
      mainKeys.add(key);
    }
  }
  const stamp = fileStamp();
  for (const key of mainKeys) {
    const size = index.sizes[key];
    if (!size?.cap) continue;
    const mainPath = resolveFile(index, key);
    const extKey = `${key}_extended`;
    const extPath = index.files?.[extKey] ? resolveFile(index, extKey) : null;
    const extSize = index.sizes?.[extKey];
    const ext = extPath && existsSync(extPath) ? readFileSync(extPath, "utf8") : null;
    const r = trim(
      readFileSync(mainPath, "utf8"),
      ext,
      size.cap,
      size.prune_to,
      extSize?.cap,
      extSize?.prune_to,
      isProtected,
    );
    if (!r) continue;
    // The archive is written before the live files change, so a failed write leaves the content
    // in place, and at worst it is duplicated into the recovery file.
    const archiveDir = mainPath.replace(/\.md$/, "_ARCHIVE");
    mkdirSync(archiveDir, { recursive: true });
    const mainArchive = join(archiveDir, `${stamp}_${basename(mainPath)}`);
    appendOrCreate(mainArchive, stamp, r.bullets.join("\n"));
    if (extPath && r.subsections.length) {
      const extArchive = join(archiveDir, `${stamp}_${basename(extPath)}`);
      appendOrCreate(extArchive, stamp, r.subsections.join("\n\n"));
    }
    writeFileSync(mainPath, r.main, "utf8");
    if (extPath && r.extended != null) writeFileSync(extPath, r.extended, "utf8");
    const folderName = archiveDir.split(/[\\/]/).pop();
    console.log(`commit: pruned ${r.bullets.length} ${plural(r.bullets.length, "entry", "entries")} from ${key} into ${folderName}/${stamp}_* (move, not delete).`);
  }
}
