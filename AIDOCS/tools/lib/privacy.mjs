// privacy.mjs - flips a project between public and private tracking, backing the `privacy` command,
// the runtime twin of init's --privacy. It rewrites the .gitignore gate block (custom ignores kept),
// records the mode, and on a flip to public untracks the gated content. With no --set it only
// reports. An upgrade brings a public project's gate up to date through here.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { gitExit, gitOutput } from "./git.mjs";
import { applyPrivacy, buildGitignore, hasPrivacyBlock, TIER_B_PATHS } from "./gitignore.mjs";
import { RULES, repoRoot, saveIndex } from "./paths.mjs";

export function cmdPrivacy(index, { set }) {
  const root = repoRoot();
  const giPath = join(root, ".gitignore");

  if (!set) {
    const mode = index.privacy || "(unset - defaults private)";
    const gate = existsSync(giPath) && hasPrivacyBlock(readFileSync(giPath, "utf8")) ? "present" : "absent";
    console.log(`privacy: ${mode}. .gitignore public gate: ${gate}.`);
    return;
  }

  if (!["public", "private"].includes(set)) {
    console.error('privacy --set <public | private>. ("full" is the 321 template repo - set it by hand.)');
    process.exit(5);
  }
  // "full" ships its notes and rules as the product template, so its .gitignore is hand-maintained.
  // Refuse to regenerate it - flipping it would untrack the template.
  if (index.privacy === "full") {
    console.error('privacy: this project is "full" (the template repo). Its .gitignore is hand-maintained - refusing to regenerate.');
    process.exit(5);
  }

  const before = existsSync(giPath) ? readFileSync(giPath, "utf8") : null;
  writeFileSync(giPath, before?.trim() ? applyPrivacy(before, set) : buildGitignore(set), "utf8");
  const ownRules = gitOutput(root, ["ls-files", "--", ".claude/rules"]).split("\n").filter((p) => p && !p.startsWith(`${RULES}/`));
  const refusal = set === "public" ? untrack(root) : null;
  if (refusal !== null) {
    if (before === null) rmSync(giPath);
    else writeFileSync(giPath, before, "utf8");
    console.error(`privacy: git won't stop tracking the notes, so nothing changed. Settle what it names, then run this again.\n${refusal}`);
    process.exit(20);
  }

  index.privacy = set;
  saveIndex(index);

  console.log(`privacy: set ${set}. .gitignore ${set === "public" ? "now gates" : "no longer gates"} the notes, the rules and the WDDOCS docs.`);
  if (set === "private") console.log("  these are now trackable - `git add` the ones you want committed.");
  if (set === "public" && ownRules.length > 0) console.log(`  git no longer tracks the project's own rules (${ownRules.join(", ")}). \`git add -f\` puts back one that's meant for everyone.`);
}

// A public project's gate as this version writes it, so what's new to keep private is covered before
// the next commit. A project without a gate is doctor's to name. Says whether it changed.
export function refreshGate(index, root, dryRun) {
  const path = join(root, ".gitignore");
  const text = index.privacy === "public" && existsSync(path) ? readFileSync(path, "utf8") : "";
  if (!hasPrivacyBlock(text)) return false;
  const next = applyPrivacy(text, "public");
  if (next !== text && !dryRun) writeFileSync(path, next, "utf8");
  return next !== text;
}

// The project's own knowledge out of git's index, with the files kept. Git takes all of it out or
// none, and refuses when a staged edit exists nowhere else. Null when it's out, or git's own words.
function untrack(root) {
  if (!existsSync(join(root, ".git")) && gitExit(root, ["rev-parse", "--is-inside-work-tree"]) !== 0) return null;
  const r = spawnSync("git", ["-C", root, "rm", "-r", "--cached", "--ignore-unmatch", "--quiet", "--", ...TIER_B_PATHS], { encoding: "utf8" });
  return r.status === 0 ? null : (r.stderr || r.error?.message || "git doesn't run here").trim();
}
