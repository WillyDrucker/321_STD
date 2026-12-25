// git.mjs - the engine's git reads, in one home so every caller shares one posture: read
// only, stderr quiet, and a clean answer off a repository. Commands that change a repository
// (a clone, a restore, an untrack) stay with the module that owns that change.

import { execFileSync, spawnSync } from "node:child_process";

const BUFFER = 1 << 26;

// stdout of a read-only git command at root. Throws when git is absent or refuses, with git's own words
// in `stderr`, in English on every PC.
export function gitRead(root, args) {
  return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, LC_ALL: "C" }, maxBuffer: BUFFER });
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

// What git would publish: the tracked files plus the untracked ones a plain `add -A` would take, by their
// path from root, or null off a repository. It throws when there is one that git won't read, as in a folder
// another user owns, since a list that failed isn't an empty one.
export function publishableFiles(root) {
  const list = (args) => gitRead(root, ["ls-files", "-z", ...args]).split("\0").filter(Boolean);
  try {
    const tracked = list([]);
    return { files: [...tracked, ...list(["--others", "--exclude-standard"])], tracked: new Set(tracked) };
  } catch (e) {
    if (e.code === "ENOENT" || e.stderr?.includes("not a git repository")) return null;
    throw new Error(`git can't read this repository, so nothing it would publish was checked: ${(e.stderr || e.message).trim()}`);
  }
}

// The text git has of each file whose copy on disk is another one by now, or gone. A commit or a push takes
// git's.
export function textsInGit(root) {
  const paths = [...new Set(gitRead(root, ["ls-files", "--modified", "-z"]).split("\0").filter(Boolean))];
  const texts = new Map();
  if (paths.length === 0) return texts;
  const out = execFileSync("git", ["-C", root, "cat-file", "--batch"], { input: paths.map((rel) => `:./${rel}\n`).join(""), stdio: ["pipe", "pipe", "ignore"], maxBuffer: Infinity });
  let at = 0;
  for (const rel of paths) {
    // Each has a line with "<id> <type> <size>", its content and a line break. One in a merge has no content.
    const start = out.indexOf("\n", at) + 1;
    const size = out.toString("utf8", at, start).match(/ \w+ (\d+)\n$/)?.[1];
    const content = out.subarray(start, start + Number(size ?? 0));
    if (size !== undefined && !content.includes(0)) texts.set(rel, content.toString("utf8"));
    at = size === undefined ? start : start + content.length + 1;
  }
  return texts;
}

// The publishable files a list of path globs matches, resolved by git as pathspecs so a glob
// reads the way its own rules do. Null when git cannot resolve them.
export function filesMatching(root, globs) {
  const specs = globs.map((g) => `:(glob)${g.trim()}`);
  try {
    return new Set(gitRead(root, ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", ...specs]).split("\0").filter(Boolean));
  } catch { return null; }
}

// What a commit has in these folders: each path with the id of its text.
export function idsIn(root, commit, folders) {
  // Each line is "<mode> blob <id>", a tab and the path.
  const lines = gitOutput(root, ["ls-tree", "-r", "-z", commit, "--", ...folders]).split("\0").filter(Boolean);
  return new Map(lines.map((line) => [line.split("\t")[1], line.split(/[ \t]/)[2]]));
}

// The id git would give each of these files as it is on disk now, line endings settled as git would. Two
// files with one id are the same.
export function idsOnDisk(root, paths) {
  if (paths.length === 0) return new Map();
  const r = spawnSync("git", ["-C", root, "hash-object", "--stdin-paths"], { input: paths.join("\n"), encoding: "utf8", maxBuffer: BUFFER });
  const ids = r.status === 0 ? r.stdout.trim().split("\n") : [];
  return new Map(ids.map((id, i) => [paths[i], id]));
}

// The paths of a list that the ignore rules match, present on disk or not, so a path to a
// runtime file (the engine state, a fetched tree) reads as known. Empty off a repository.
export function ignoredPaths(root, paths) {
  if (paths.length === 0) return new Set();
  const r = spawnSync("git", ["-C", root, "check-ignore", "--no-index", "-z", "--stdin"], { input: paths.join("\0"), encoding: "utf8", maxBuffer: BUFFER });
  return r.status === 0 ? new Set(r.stdout.split("\0").filter(Boolean)) : new Set();
}
