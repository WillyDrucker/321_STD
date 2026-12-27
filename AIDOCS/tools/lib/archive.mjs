// archive.mjs - what an update ends with: a log past 40 bullets moves all but its newest 20, each with
// its entry, into AIDOCS/<NAME>_SESSION_ARCHIVE/, and what has sat there for 30 days is deleted.

import { Buffer } from "node:buffer";
import { appendFileSync, closeSync, existsSync, ftruncateSync, mkdirSync, openSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";

import { bulletExtendedAnchor, findLifoSubsectionBounds, findSectionBounds } from "./markdown.mjs";
import { fromRoot, inPlace, notePath, ROOT } from "./paths.mjs";
import { fileStamp } from "./text.mjs";

const LOG_FULL = 40;
const LOG_KEPT = 20;
const KEEP_MS = 30 * 24 * 60 * 60_000;
const archiveOf = (index) => `AIDOCS/${index.project_name}_SESSION_ARCHIVE`;
const HEADER = "# Archive\n\n**Purpose:** The oldest entries of a full log, moved here by an update and deleted after 30 days. An `_EXTENDED` file holds the details of the bullets in the file with the same time in its name.\n";

// A new archive file, or one more section in the one this minute already made.
function put(path, stamp, body) {
  if (existsSync(path)) appendFileSync(path, `\n## ${stamp} (additional)\n\n${body}\n`, "utf8");
  else writeFileSync(path, `${HEADER}\n## ${stamp}\n\n${body}\n`, "utf8");
}

// An open file's text replaced. The new one is in before the rest is cut off, so the file is never empty.
function rewrite(file, text) {
  writeFileSync(file, text, "utf8");
  ftruncateSync(file, Buffer.byteLength(text));
}

export function archiveOldest(index) {
  const [mainPath, extendedPath] = ["SESSION", "SESSION_EXTENDED"].map((note) => fromRoot(notePath(index, note)));
  const lines = readFileSync(mainPath, "utf8").split("\n");
  const extended = readFileSync(extendedPath, "utf8").split("\n");
  const log = findSectionBounds(lines, "LIFO");
  const at = lines.flatMap((line, i) => (i > log.startIdx && i < log.endIdx && line.startsWith("- ") ? [i] : []));
  if (at.length <= LOG_FULL) return;
  const old = at.slice(LOG_KEPT);
  const bullets = old.map((i) => lines[i]);
  const entries = [];
  for (const bullet of bullets) {
    const entry = findLifoSubsectionBounds(extended, bulletExtendedAnchor(bullet));
    if (entry) entries.push(extended.splice(entry.startIdx, entry.endIdx - entry.startIdx).join("\n").trim());
  }

  // Nothing is written unless all of it can be, so both files are opened first, which fails on one that's
  // read-only or that another program holds. The archive comes before them, so a write that fails all
  // the same leaves the content in place, and at worst it is there twice.
  const dir = fromRoot(archiveOf(index));
  if (!inPlace(ROOT, archiveOf(index))) throw new Error(`${archiveOf(index)} leads elsewhere through a link`);
  const [main, detail] = [mainPath, extendedPath].map((path) => openSync(path, "r+"));
  const stamp = fileStamp();
  mkdirSync(dir, { recursive: true });
  put(join(dir, `${stamp}_${basename(mainPath)}`), stamp, bullets.join("\n"));
  if (entries.length > 0) {
    put(join(dir, `${stamp}_${basename(extendedPath)}`), stamp, entries.join("\n\n"));
    rewrite(detail, extended.join("\n"));
  }
  rewrite(main, lines.filter((_, i) => !old.includes(i)).join("\n"));
  for (const file of [main, detail]) closeSync(file);
  console.log(`mark: moved the ${bullets.length} oldest bullets of the log into ${basename(dir)}.`);
}

// When a file went into the archive: the time in the name an update gave it, or never for another name.
function movedAt(index, name) {
  const [, year, month, day, hour, minute, note] = name.match(/^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)_(.+?)(?:_EXTENDED)?\.md$/) ?? [];
  return note === `${index.project_name}_SESSION` ? new Date(year, month - 1, day, hour, minute).getTime() : Infinity;
}

// An archive is a recovery net, not history.
export function clearOldArchives(index, now = Date.now()) {
  const dir = fromRoot(archiveOf(index));
  // What a link leads to isn't an archive.
  if (!existsSync(dir) || !inPlace(ROOT, archiveOf(index))) return 0;
  const old = readdirSync(dir, { withFileTypes: true }).filter((entry) => entry.isFile() && now - movedAt(index, entry.name) > KEEP_MS);
  for (const { name } of old) rmSync(join(dir, name));
  if (old.length > 0 && readdirSync(dir).length === 0) rmdirSync(dir);
  return old.length;
}
