// lock.mjs - what keeps a project whose privacy is `local` on this PC. Git turns an address on the internet
// into one that leads nowhere before it pushes, even with its hooks switched off. The hook stops what that
// doesn't see, such as host:path or a remote's own address for pushing. A folder or a drive stays open. It
// guards against a mistake, not against somebody who takes it away.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";

import { gitOutput, gitRead, isRepository } from "./git.mjs";
import { nearestFolder, readText } from "./paths.mjs";

const NOWHERE = "url.never-leaves-this-pc://.pushInsteadOf";
const INTERNET = ["https://", "http://", "ssh://", "git://", "git@"];
const SHELL = "#!/bin/sh\n";
const MARK = "# This project stays on this PC.";
const GUARD = `case "$2" in
  [A-Za-z]:[/\\\\]*) ;;
  *:*|*@*) echo "This project never leaves this PC, so nothing was pushed." >&2; exit 1 ;;
esac
`;

const hookPath = (root) => resolve(root, gitRead(root, ["rev-parse", "--git-path", "hooks/pre-push"]).trim());
const hookText = (root) => readText(hookPath(root), 1 << 16) ?? "";
const refused = (root) => gitOutput(root, ["config", "--local", "--get-all", NOWHERE]).split("\n");
const change = (root, ...args) => execFileSync("git", ["-C", root, "config", "--local", ...args], { stdio: ["ignore", "ignore", "pipe"] });
const isBelow = (root, path) => { const way = relative(root, path); return !way.startsWith("..") && !isAbsolute(way); };

// Whether a local project lacks its lock, or a part of it. Without a repository there's nothing to push yet.
export function needsLock({ privacy }, root) {
  if (privacy !== "local" || !isRepository(root)) return false;
  const there = refused(root);
  return !INTERNET.every((start) => there.includes(start)) || !hookText(root).includes(GUARD);
}

// Throws where the lock would hold more than the project, or take the place of a hook that's there. A folder
// that isn't there yet can already lie in a repository.
export function checkLockable(root) {
  const folder = nearestFolder(root);
  const hooks = gitOutput(folder, ["config", "--type=path", "--get", "core.hooksPath"]).trim();
  if (hooks && !isBelow(root, resolve(root, hooks))) throw new Error(`git takes the hooks of this project from ${resolve(root, hooks)}, which others can share, so the lock could hold for them too. Give it hooks of its own first, with git config --local core.hooksPath .git/hooks`);
  if (!isRepository(folder)) return;
  if (folder !== root || gitOutput(root, ["rev-parse", "--show-prefix"]).trim() !== "") throw new Error("the project is a folder of a larger repository, and the lock would hold for all of it. Give it a repository of its own first");
  if (existsSync(hookPath(root)) && !hookText(root).includes(GUARD)) throw new Error(`there's a pre-push hook already, at ${hookPath(root)}, and the lock needs its place. Move or delete it first`);
}

export function lock(root) {
  const there = refused(root);
  for (const start of INTERNET) if (!there.includes(start)) change(root, "--add", NOWHERE, start);
  if (hookText(root).includes(GUARD)) return;
  mkdirSync(dirname(hookPath(root)), { recursive: true });
  writeFileSync(hookPath(root), `${SHELL}${MARK} A copy in a folder or on a drive is fine, the internet isn't.\n${GUARD}`, { mode: 0o755 });
}

// What somebody added to the hook stays.
export function unlock(root) {
  if (refused(root).some(Boolean)) change(root, "--unset-all", NOWHERE);
  if (!hookText(root).includes(GUARD)) return;
  const rest = hookText(root).replace(GUARD, "").split("\n").filter((line) => !line.startsWith(MARK)).join("\n");
  if (rest === SHELL) rmSync(hookPath(root));
  else writeFileSync(hookPath(root), rest, "utf8");
}
