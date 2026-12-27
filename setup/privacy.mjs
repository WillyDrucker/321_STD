// privacy.mjs - whether everyone can see a project's repository, and turning the project public, private or
// local: the setting in its registry, the gate in .gitignore, the lock on every push, and what git still
// tracks that's private now. A project needs this once in its life at most, so it holds none of it.

import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { askRepository, gitOutput, gitRead, isRepository } from "../AIDOCS/tools/lib/git.mjs";
import { checkLockable, unlock } from "../AIDOCS/tools/lib/lock.mjs";
import { GATE, nearestFolder, RULES, saveIndex } from "../AIDOCS/tools/lib/paths.mjs";
import { plural } from "../AIDOCS/tools/lib/text.mjs";
import { applyPrivacy, buildGitignore, GATED_PATHS, readIgnore } from "./gitignore.mjs";

const MEANS = {
  public: "Git leaves the notes, the rules and WDDOCS on this PC.",
  private: "Git can take the notes, the rules and WDDOCS. `git add` the ones you want in the repository.",
  local: "Git can take the notes, the rules and WDDOCS, and refuses every push but one to a folder or a drive.",
};

const linesOf = (text) => text.split("\n").filter(Boolean);

// Where a stranger would clone a remote from, without a name or password in it, or null for a folder or a
// drive. To git, a colon before the first slash names a host, unless it comes after a drive's letter.
function webAddress(remote) {
  if (/^(?:file:|[A-Za-z]:|[^/:]*(?:\/|$))/.test(remote)) return null;
  const [, short, path] = remote.match(/^(?:[^/@]+@)?([^/:]+):(?!\/\/)\/?(.*)$/) ?? [];
  if (short) return `https://${short}/${path}`;
  try {
    const { protocol, host, hostname, pathname } = new URL(remote);
    return `${/^https?:$/.test(protocol) ? `${protocol}//${host}` : `https://${hostname}`}${pathname}`;
  } catch { return remote; }
}

// Asks the way a stranger would, so no sign-in of this PC can color the answer: "public", "private", or null
// when the host doesn't say.
async function askHost(address) {
  try {
    const { status, headers, body } = await fetch(`${address}/info/refs?service=git-upload-pack`, { signal: AbortSignal.timeout(5000) });
    await body?.cancel();
    if (headers.get("content-type")?.includes("git-upload-pack")) return "public";
    return [401, 403].includes(status) ? "private" : null;
  } catch { return null; }
}

// Whether everyone can see the repository, going by each place it's pushed to: "public", "private", null when
// that can't be told, or "unhosted" when it's on no host yet. A folder that isn't there yet can still lie in one.
export async function whoSees(root) {
  const folder = nearestFolder(root);
  const git = (...args) => linesOf(gitRead(folder, args));
  let remotes;
  try { remotes = askRepository(folder, () => git("remote").flatMap((name) => git("remote", "get-url", "--push", "--all", name))) ?? []; } catch { return null; }
  const seen = await Promise.all(remotes.map(webAddress).filter(Boolean).map(askHost));
  return seen.length === 0 ? "unhosted" : ["public", null, "private"].find((kind) => seen.includes(kind));
}

// Takes what's private out of git's index, with the files kept, and gives their paths. Git takes all of it out
// or none, and refuses when a staged edit exists nowhere else.
function untrack(root, dryRun) {
  if (!isRepository(root)) return [];
  const { status, stdout, stderr, error } = spawnSync("git", ["-C", root, "rm", "-r", "--cached", "--ignore-unmatch", ...(dryRun ? ["--dry-run"] : []), "--", ...GATED_PATHS], { encoding: "utf8", maxBuffer: 1 << 26 });
  if (status !== 0) {
    console.error(`321_STD: git won't stop tracking the notes. Settle what it names, then run this again.\n${(stderr || error?.message || "").trim()}`);
    process.exit(20);
  }
  return linesOf(stdout).map((line) => line.replace(/^rm '(.*)'$/, "$1"));
}

// Gives the registry with the setting it has after this. The update that follows lays a local project's lock.
export function setPrivacy(index, root, to, dryRun) {
  const before = readIgnore(root);
  if (index.privacy === to && before?.includes(GATE) === (to === "public")) {
    console.log(`321_STD: ${index.project_name} is ${to} already. ${MEANS[to]}`);
    return index;
  }
  if (to === "local") checkLockable(root);
  const after = { ...index, privacy: to };
  const gate = before === null ? buildGitignore(to) : applyPrivacy(before, to);
  // Git goes first, since it can refuse. A lock comes off last, so nothing can be pushed before the rest is done.
  const leaving = to === "public" ? untrack(root, dryRun) : [];
  if (!dryRun) {
    saveIndex(after, root);
    writeFileSync(join(root, ".gitignore"), gate, "utf8");
    if (index.privacy === "local" && to !== "local" && isRepository(root)) unlock(root);
  }
  console.log(`321_STD: ${index.project_name} ${dryRun ? `would be ${to}. A dry run, so nothing changed` : `is ${to} now. ${MEANS[to]}`}`);
  if (leaving.length > 0) console.log(`  git ${dryRun ? "would stop" : "stopped"} tracking ${leaving.length} ${plural(leaving.length, "file", "files")}, which stay on this PC`);
  if (to === "public" && gitOutput(root, ["log", "-1", "--format=%h", "--", ...GATED_PATHS]) !== "") {
    console.log("  earlier commits still have them, and whoever sees the repository sees those too. Settle that before you open it.");
    // Git overwrites an ignored file without asking, and the notes written since would exist nowhere else.
    if (!dryRun) console.log("  a branch that still has them, such as main, writes its old ones over yours when you switch to it, and merging this one then deletes them. So right before that, copy them out of the project. `git diff --cached --name-only --diff-filter=D main` names them, after a commit too. Put them back once this branch is merged, and delete the copy.");
  }
  const ownRules = leaving.filter((rel) => rel.startsWith(".claude/rules/") && !rel.startsWith(`${RULES}/`));
  if (ownRules.length > 0) console.log(`  the project's own rules are among them (${ownRules.join(", ")}). \`git add -f\` puts back one that's meant for everyone.`);
  return after;
}
