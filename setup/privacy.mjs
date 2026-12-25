// privacy.mjs - turns a project public or private: the setting in its registry, the gate in .gitignore, and
// what git still tracks that's private now. An update brings a public project's gate up to date through
// here. A project holds none of this, since it needs it once in its life at most.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { gitExit, gitOutput } from "../AIDOCS/tools/lib/git.mjs";
import { GATE, RULES, saveIndex } from "../AIDOCS/tools/lib/paths.mjs";
import { applyPrivacy, buildGitignore, GATED_PATHS } from "./gitignore.mjs";

const MEANS = {
  public: "Git leaves the notes, the rules and WDDOCS on this PC.",
  private: "Git can take the notes, the rules and WDDOCS. `git add` the ones you want in the repository.",
};

// Gives the registry with the setting it has after this.
export function setPrivacy(index, root, to, dryRun) {
  const path = join(root, ".gitignore");
  const before = existsSync(path) ? readFileSync(path, "utf8") : null;
  if (index.privacy === to && (before ?? "").includes(GATE) === (to === "public")) {
    console.log(`321_STD: ${index.project_name} is ${to} already. ${MEANS[to]}`);
    return index;
  }
  const after = { ...index, privacy: to };
  const gate = before?.trim() ? applyPrivacy(before, to) : buildGitignore(to);
  if (dryRun) {
    console.log(`321_STD: ${index.project_name} would be ${to}. A dry run, so nothing changed`);
    return after;
  }
  // The registry first. If the rest fails after it, doctor knows which way this was going.
  saveIndex(after, root);
  writeFileSync(path, gate, "utf8");
  const ownRules = to === "public" ? gitOutput(root, ["ls-files", "--", ".claude/rules"]).split("\n").filter((rel) => rel && !rel.startsWith(`${RULES}/`)) : [];
  const refusal = to === "public" ? untrack(root) : null;
  if (refusal !== null) {
    saveIndex(index, root);
    if (before === null) rmSync(path);
    else writeFileSync(path, before, "utf8");
    console.error(`321_STD: git won't stop tracking the notes, so nothing changed. Settle what it names, then run this again.\n${refusal}`);
    process.exit(20);
  }
  console.log(`321_STD: ${index.project_name} is ${to} now. ${MEANS[to]}`);
  if (to === "public" && gitOutput(root, ["log", "-1", "--format=%h", "--", ...GATED_PATHS]) !== "") console.log("  earlier commits still have them, and whoever sees the repository sees those too. Settle that before you open it.");
  if (ownRules.length > 0) console.log(`  git no longer tracks the project's own rules (${ownRules.join(", ")}). \`git add -f\` puts back one that's meant for everyone.`);
  return after;
}

// A public project's gate as this version writes it, so what's new to keep private is covered before
// the next commit. A project without a gate is doctor's to name.
export function refreshGate(index, root, dryRun) {
  const path = join(root, ".gitignore");
  const text = index.privacy === "public" && existsSync(path) ? readFileSync(path, "utf8") : "";
  if (!text.includes(GATE)) return false;
  const next = applyPrivacy(text, "public");
  if (next !== text && !dryRun) writeFileSync(path, next, "utf8");
  return next !== text;
}

// What's private out of git's index, with the files kept. Git takes all of it out or none, and refuses
// when a staged edit exists nowhere else. Null when it's out, or git's own words.
function untrack(root) {
  if (!existsSync(join(root, ".git")) && gitExit(root, ["rev-parse", "--is-inside-work-tree"]) !== 0) return null;
  const r = spawnSync("git", ["-C", root, "rm", "-r", "--cached", "--ignore-unmatch", "--quiet", "--", ...GATED_PATHS], { encoding: "utf8" });
  return r.status === 0 ? null : (r.stderr || r.error?.message || "git doesn't run here").trim();
}
