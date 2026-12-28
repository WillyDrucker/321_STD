// hold.mjs - keeps the project as it is right now, for work in sections, backing the `hold` command. Git has each
// state whole, as a tree without a commit, and a patch says what changed since the one before. What git ignores is
// in none of them.

import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

import { gitOutput, gitRead, idsIn, isRepository } from "./git.mjs";
import { fromRoot, ROOT } from "./paths.mjs";
import { plural } from "./text.mjs";

const REFS = "refs/audit/";
const PATCHES = "TEMP/DEV-AUDIT";
const SHOWN = 5;

// A command that writes. What only reads goes through git.mjs.
const change = (args, env) => execFileSync("git", ["-C", ROOT, ...args], { env: { ...process.env, ...env }, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const states = () => gitRead(ROOT, ["for-each-ref", "--sort=version:refname", "--format=%(refname:lstrip=2)", REFS]).split("\n").filter(Boolean);

// What the next `add -A` would make of the project, on a copy of git's index, so nothing gets staged.
function treeNow() {
  const index = resolve(ROOT, gitRead(ROOT, ["rev-parse", "--git-path", "index"]).trim());
  const copy = { GIT_INDEX_FILE: `${index}.held` };
  if (existsSync(index)) copyFileSync(index, copy.GIT_INDEX_FILE);
  try { change(["-c", "core.safecrlf=false", "add", "-A"], copy); return change(["write-tree"], copy); } finally { rmSync(copy.GIT_INDEX_FILE, { force: true }); }
}

function hold(name) {
  const earlier = states();
  const [before, now] = [earlier.at(-1), `${String(earlier.length + 1).padStart(2, "0")}-${name}`];
  change(["update-ref", REFS + now, treeNow()]);
  if (!before) { console.log(`hold: ${now} is the project as it is now`); return; }
  const changed = gitRead(ROOT, ["diff", "--shortstat", REFS + before, REFS + now]).trim();
  if (!changed) { console.log(`hold: ${now} is the project as it is now. Nothing changed since ${before}`); return; }
  // Git writes the file itself, since a text read here and written back can lose a sign.
  mkdirSync(fromRoot(PATCHES), { recursive: true });
  change(["diff", "--binary", `--output=${PATCHES}/${now}.patch`, REFS + before, REFS + now]);
  console.log(`hold: ${now} is the project as it is now. Since ${before}: ${changed}, in ${PATCHES}/${now}.patch`);
}

// Without them git clears away what no commit has. For the first one that's work from before the audit.
function end([first, ...more]) {
  const committed = new Set(gitOutput(ROOT, ["rev-list", "--objects", "--branches", "--remotes", "--tags", "HEAD"]).split("\n").map((line) => line.split(" ")[0]));
  const only = [...idsIn(ROOT, REFS + first, ["."])].filter(([, id]) => !committed.has(id)).map(([rel]) => rel);
  if (only.length > 0) {
    console.log(`hold: no commit has ${only.slice(0, SHOWN).join(", ")}${only.length > SHOWN ? ` and ${only.length - SHOWN} more` : ""} as ${plural(only.length, "it is", "they are")} in ${first}, so nothing was taken away. A branch keeps that state: git branch before-audit $(git commit-tree ${REFS}${first} -p HEAD -m "Before the audit")`);
    process.exitCode = 1;
    return;
  }
  for (const name of [first, ...more]) change(["update-ref", "-d", REFS + name]);
  console.log(`hold: ${more.length + 1} ${plural(more.length + 1, "state is", "states are")} gone. Their patches stay in ${PATCHES}`);
}

export function cmdHold(_index, name) {
  if (!isRepository(ROOT)) { console.log("hold: this project has no repository, so copy the files you change, but for those with keys in them"); process.exitCode = 1; return; }
  if (name && name !== "end") { hold(name); return; }
  const all = states();
  if (all.length === 0) { console.log("hold: there's no state yet"); return; }
  if (name) { end(all); return; }
  // The two settings keep git from changing the line ends, which would show every line as another one.
  console.log(`hold: ${all.join(", ")}\nTo lay one out as files: git -c core.autocrlf=false -c core.eol=lf archive -o ${PATCHES}/<name>.zip ${REFS}<name>`);
}
