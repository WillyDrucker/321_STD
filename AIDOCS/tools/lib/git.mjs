// git.mjs - the engine's git reads, in one home so every caller shares one posture: read
// only, stderr quiet, and a clean answer off a repository. Commands that change a repository
// (a clone, a restore, an untrack) stay with the module that owns that change.

import { execFileSync, spawnSync } from "node:child_process";
import { basename } from "node:path";

const BUFFER = 1 << 26;

// stdout of a read-only git command at root. Throws when git is absent or root is not a
// repository, so the caller's catch is its off-repository branch.
export function gitRead(root, args) {
  return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: BUFFER });
}

// stdout whatever the exit, for a command that exits 1 on a finding (a --no-index diff), or
// "" when git cannot run there.
export function gitOutput(root, args) {
  const r = spawnSync("git", ["-C", root, ...args], { encoding: "utf8", maxBuffer: BUFFER });
  return r.status === 0 || r.status === 1 ? r.stdout : "";
}

// The exit status alone, for a yes-or-no question (a path ignored, an object present), or
// null when git cannot run there.
export function gitExit(root, args) {
  return spawnSync("git", ["-C", root, ...args], { stdio: "ignore" }).status;
}

// What git would publish: the tracked files plus the untracked ones a plain `add -A` would
// take, root-relative, or null off a repository. Run at the root, so a project nested in a
// larger repository lists its own.
export function publishableFiles(root) {
  try {
    const list = (args) => gitRead(root, ["ls-files", "-z", ...args]).split("\0").filter(Boolean);
    const tracked = list([]);
    return { files: [...tracked, ...list(["--others", "--exclude-standard"])], tracked: new Set(tracked) };
  } catch { return null; }
}

// The publishable files a list of path globs matches, resolved by git as pathspecs so a glob
// reads the way its own rules do. Null when git cannot resolve them.
export function filesMatching(root, globs) {
  const specs = globs.map((g) => `:(glob)${g.trim()}`);
  try {
    return new Set(gitRead(root, ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...specs]).split("\0").filter(Boolean));
  } catch { return null; }
}

// The paths of a list that the ignore rules match, present on disk or not, so a path to a
// runtime file (the engine state, a fetched tree) reads as known. Empty off a repository.
export function ignoredPaths(root, paths) {
  if (paths.length === 0) return new Set();
  const r = spawnSync("git", ["-C", root, "check-ignore", "--no-index", "-z", "--stdin"], { input: paths.join("\0"), encoding: "utf8", maxBuffer: BUFFER });
  return r.status === 0 ? new Set(r.stdout.split("\0").filter(Boolean)) : new Set();
}

// The last commit time, in seconds, of each file in one flat folder that git holds clean,
// keyed by name. A checkout or clone stamps files with its own time, so a clean file's last
// commit is the truer age. A file with edits, staged or not, is left out. Empty off a repository.
export function cleanCommitTimes(root, relDir) {
  const times = new Map();
  try {
    const dirty = new Set();
    const fields = gitRead(root, ["status", "--porcelain", "-z", "--untracked-files=all", "--", relDir]).split("\0");
    for (let i = 0; i < fields.length; i++) {
      if (fields[i].length < 4) continue;
      dirty.add(basename(fields[i].slice(3)));
      if (/^[RC]/.test(fields[i])) i++; // a rename's source path follows as its own field
    }
    let at = 0;
    for (const line of gitRead(root, ["log", "--format=@%ct", "--name-only", "--", relDir]).split("\n")) {
      if (line.startsWith("@")) { at = Number(line.slice(1)); continue; }
      const name = basename(line.trim());
      if (line.trim() && !times.has(name) && !dirty.has(name)) times.set(name, at);
    }
  } catch { /* off a repository: no commit times */ }
  return times;
}
