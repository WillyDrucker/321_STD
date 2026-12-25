// privacy.mjs - shows or changes whether git tracks the project's notes and rules, backing the `privacy`
// command. A flip rewrites the gate in .gitignore, records the setting, and takes what's private now out
// of git's index. An update brings a public project's gate up to date through here.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { gitExit, gitOutput } from "./git.mjs";
import { applyPrivacy, buildGitignore, GATED_PATHS, hasPrivacyBlock } from "./gitignore.mjs";
import { fromRoot, ROOT, RULES, saveIndex } from "./paths.mjs";

export function cmdPrivacy(index, { set }) {
  const path = fromRoot(".gitignore");
  const before = existsSync(path) ? readFileSync(path, "utf8") : null;
  if (!set) {
    console.log(`privacy: ${index.privacy}. ${hasPrivacyBlock(before ?? "") ? "Git leaves" : "Git tracks"} the notes, the rules and WDDOCS${hasPrivacyBlock(before ?? "") ? " alone" : ""}.`);
    return;
  }
  if (!["public", "private"].includes(set)) {
    console.error("privacy --set <public | private>");
    process.exit(5);
  }

  const gate = before?.trim() ? applyPrivacy(before, set) : buildGitignore(set);
  // The registry first. If the rest fails after it, doctor knows which way this was going.
  saveIndex({ ...index, privacy: set });
  writeFileSync(path, gate, "utf8");
  if (set === "private") {
    console.log("privacy: set to private. Git can take the notes, the rules and WDDOCS now. `git add` the ones you want in the repository.");
    return;
  }
  const ownRules = gitOutput(ROOT, ["ls-files", "--", ".claude/rules"]).split("\n").filter((rel) => rel && !rel.startsWith(`${RULES}/`));
  const refusal = untrack();
  if (refusal !== null) {
    saveIndex(index);
    if (before === null) rmSync(path);
    else writeFileSync(path, before, "utf8");
    console.error(`privacy: git won't stop tracking the notes, so nothing changed. Settle what it names, then run this again.\n${refusal}`);
    process.exit(20);
  }
  console.log("privacy: set to public. The notes, the rules and WDDOCS stay on this PC.");
  if (ownRules.length > 0) console.log(`  git no longer tracks the project's own rules (${ownRules.join(", ")}). \`git add -f\` puts back one that's meant for everyone.`);
}

// A public project's gate as this version writes it, so what's new to keep private is covered before
// the next commit. A project without a gate is doctor's to name.
export function refreshGate(index, root, dryRun) {
  const path = join(root, ".gitignore");
  const text = index.privacy === "public" && existsSync(path) ? readFileSync(path, "utf8") : "";
  if (!hasPrivacyBlock(text)) return false;
  const next = applyPrivacy(text, "public");
  if (next !== text && !dryRun) writeFileSync(path, next, "utf8");
  return next !== text;
}

// What's private out of git's index, with the files kept. Git takes all of it out or none, and refuses
// when a staged edit exists nowhere else. Null when it's out, or git's own words.
function untrack() {
  if (!existsSync(fromRoot(".git")) && gitExit(ROOT, ["rev-parse", "--is-inside-work-tree"]) !== 0) return null;
  const r = spawnSync("git", ["-C", ROOT, "rm", "-r", "--cached", "--ignore-unmatch", "--quiet", "--", ...GATED_PATHS], { encoding: "utf8" });
  return r.status === 0 ? null : (r.stderr || r.error?.message || "git doesn't run here").trim();
}
