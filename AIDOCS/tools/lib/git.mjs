// git.mjs - what the scripts ask git, in one place, so every caller reads the same way: nothing changes, git's
// own errors stay quiet, and off a repository there's a clean answer. A command that changes a repository
// stays with the module that owns the change.

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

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

// Whether a folder lies in a repository, one that git won't read included.
export const isRepository = (root) => existsSync(join(root, ".git")) || gitExit(root, ["rev-parse", "--is-inside-work-tree"]) === 0;

// What `ask` finds out from a repository, or null where there's none. It throws when there is one that git
// won't read, as in a folder another user owns, since no answer isn't an empty one.
export function askRepository(root, ask) {
  try { return ask(); } catch (e) {
    const none = e.code === "ENOENT" || e.stderr?.includes("not a git repository");
    if (none && !existsSync(join(root, ".git"))) return null;
    throw new Error(`git can't read this repository, so nothing in it was checked: ${(e.stderr || e.message).trim()}`);
  }
}

// What git would publish: the tracked files plus the untracked ones a plain `add -A` would take, by their
// path from root, or null off a repository.
export const publishableFiles = (root) => askRepository(root, () => {
  const list = (args) => gitRead(root, ["ls-files", "-z", ...args]).split("\0").filter(Boolean);
  const tracked = list([]);
  return { files: [...tracked, ...list(["--others", "--exclude-standard"])], tracked: new Set(tracked) };
});

// The untracked files an ignore rule only takes because git doesn't tell capitals apart on this PC, as DB/ takes
// server/db on Windows: for each rule its place and those files. Git still knows a tracked one by any capitals.
export function takenByCase(root, tracked) {
  const untracked = (...setting) => gitRead(root, [...setting, "ls-files", "-z", "--others", "--exclude-standard"]).split("\0").filter(Boolean);
  const known = new Set([...untracked(), ...[...tracked].map((rel) => rel.toLowerCase())]);
  const taken = untracked("-c", "core.ignoreCase=false").filter((rel) => !known.has(rel) && !known.has(rel.toLowerCase()));
  if (taken.length === 0) return [];
  // Four parts for each path: the file the rule is in, its line, the rule and the path.
  const parts = spawnSync("git", ["-C", root, "check-ignore", "-v", "-z", "--stdin"], { input: taken.join("\0"), encoding: "utf8", maxBuffer: BUFFER }).stdout.split("\0");
  const rules = new Map();
  for (let i = 0; i + 3 < parts.length; i += 4) {
    const [file, line, rule, rel] = parts.slice(i, i + 4);
    const where = `${file}, line ${line}`;
    if (!rules.has(where)) rules.set(where, { rule, where, files: [] });
    rules.get(where).files.push(rel);
  }
  return [...rules.values()];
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

// The commits here that no remote has yet, which a push sends along even where a later one took something out
// again: each path they add or change, and by path the lines they put in, but for those the globs in `skip`
// match. There are no lines when it's too much to read, such as a whole history. Without a remote or a commit
// nothing is on its way.
export function unpushed(root, skip) {
  if (gitOutput(root, ["remote"]) === "" || gitExit(root, ["rev-parse", "--quiet", "--verify", "HEAD"]) !== 0) return { files: [], added: new Map() };
  const log = (args, paths = []) => gitRead(root, ["-c", "core.quotePath=false", "log", "--format=", "--no-renames", "--diff-filter=d", "--relative", ...args, "HEAD", "--not", "--remotes", "--", ".", ...paths]);
  const files = [...new Set(log(["--name-only", "-z"]).split("\0").map((rel) => rel.trim()).filter(Boolean))];
  let patches;
  try { patches = log(["--patch", "--unified=0", "--no-prefix", "--no-color", "--no-ext-diff", "--no-textconv"], skip.map((glob) => `:(exclude,glob)${glob}`)); } catch (e) {
    if (e.code === "ENOBUFS") return { files, added: null };
    throw e;
  }
  const added = new Map();
  for (const file of patches.split(/^diff --git /m)) {
    const [head, ...changes] = file.split(/^(?=@@)/m);
    // Git puts a tab behind a name with a space in it.
    const rel = head.match(/^\+\+\+ (.*?)\t?$/m)?.[1];
    const lines = changes.flatMap((change) => change.split("\n").filter((line) => line.startsWith("+")).map((line) => line.slice(1)));
    if (rel) added.set(rel, [added.get(rel), ...lines].join("\n"));
  }
  return { files, added };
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

// The paths of a list that the project's ignore rules match, present on disk or not, without the ones this PC
// has for every project. Empty off a repository.
export function ignoredPaths(root, paths) {
  if (paths.length === 0) return new Set();
  const r = spawnSync("git", ["-C", root, "-c", "core.excludesFile=", "check-ignore", "--no-index", "-z", "--stdin"], { input: paths.join("\0"), encoding: "utf8", maxBuffer: BUFFER });
  return r.status === 0 ? new Set(r.stdout.split("\0").filter(Boolean)) : new Set();
}
