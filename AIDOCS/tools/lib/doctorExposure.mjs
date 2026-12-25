// doctorExposure.mjs - doctor's exposure arm: what the repository would publish, read from git's index
// and what the next `add -A` takes, since an ignore rule never untracks an earlier file. A secret or a
// gated path is an error. A user home path warns, and so does a private project that leaves the
// commands or the notes out of git. Off a repository it stays silent.

import { existsSync } from "node:fs";
import { join } from "node:path";

import { filesMatching, publishableFiles } from "./git.mjs";
import { readText, repoRoot, RULES, SKILLS } from "./paths.mjs";

const MAX_BYTES = 512 * 1024;

// The shapes a leaked credential takes, each prefix followed by a class bracket so the scan
// never matches its own source. A match that reads as an example passes. A MIXED shape, whose
// prefix is an everyday syllable (sk-), also needs a non-word left edge, a digit, and a
// capital, so a kebab-case slug ending in sk never reads as a key.
const MIXED = true;
const VENDOR_SHAPES = [
  ["an AWS access key", /AKIA[0-9A-Z]{16}/],
  ["a GitHub token", /gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/],
  ["a Slack token", /xox[baprs]-[A-Za-z0-9-]{10,}/],
  ["an API key", /(?<![A-Za-z0-9])sk-[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{35}/, MIXED],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["a JWT", /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/],
];
// The value is the last capture. The unquoted form is the shell and .env style: an upper-case
// name at the line start and a bare value with a letter and a digit. A value that reads as a
// placeholder passes, so a tracked .env.example does, at the price of a real value carrying one.
const ASSIGNMENT_SHAPES = [
  ["a credential assignment", /\b(password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|private[_-]?key)[a-z_]*["']?\s*[:=]\s*["']([^"'\s]{8,})["']/i],
  ["an unquoted credential assignment", /^\s*(?:export\s+)?[A-Z][A-Z0-9_]*(?:PASS(?:WORD)?|SECRET|TOKEN|API_?KEY|PRIVATE_?KEY)[A-Z0-9_]*\s*=\s*(?=[^\s"']*[0-9])(?=[^\s"']*[A-Za-z])([A-Za-z0-9_\-+/=.]{8,})\s*$/],
];
const EXAMPLE = /example/i;
const PLACEHOLDER = /your|xxx|example|change|placeholder|dummy|todo|redacted|[<>$*]|\.\.\./i;

// A user home path names the machine's owner and breaks on every other machine. A dotted
// folder right after home (a fixture's home/.claude) is a test tree, not a user.
const HOME_PATH = /[A-Za-z]:[\\/]+Users[\\/]+[A-Za-z0-9_-][A-Za-z0-9_.-]*|\/(?:Users|home)\/[A-Za-z0-9_-][A-Za-z0-9_.-]*\//;

// What every privacy mode keeps local, then what the public gate adds. Mirrors the blocks
// gitignore.mjs writes, checked against git's lists instead of the text. The dotfiles match
// at any depth, as the ignore patterns do.
const ALWAYS_LOCAL = [
  [/^AIDOCS\/ENV\/[^/]+_ENV_CODE\.md$/, "the code page ENV doc"],
  [/^AIDOCS\/ENV\/(?:.+\/)?(?:[^/]+\.(?:key|pem|p12|pfx|env)|id_rsa|id_ed25519)$/, "a credential file"],
  [/^AIDOCS\/tools\/state\.json$/, "the engine state"],
  [/^AIDOCS\/[^/]+_SETUP_ARCHIVE\/(?!\.gitkeep$)/, "a setup archive"],
  [/^WDDOCS\/SESSION_HANDOFF[^/]*\.md$/, "the session handoff"],
  [/^WDDOCS\/RELEASES\/(?!\.gitkeep$)/, "a release runbook"],
  [/^INSTALL\/engine\//, "the fetched engine"],
  [/^TEMP\//, "a scratch file"],
  [/(?:^|\/)\.env(?!(?:\..+)?\.(?:example|sample|template)$)(?:\..+)?$/, "a .env file"],
  [/(?:^|\/)\.mcp\.json$/, "the MCP config"],
  [/(?:^|\/)\.claude\/settings\.local\.json$/, "the local settings"],
];
const PUBLIC_LOCAL = [
  [/^AIDOCS\/[^/]+_(?:MEMORY|MEMORY_EXTENDED|SESSION|SESSION_EXTENDED|BACKLOG|DEV-AUDIT|AUTO-PUSH)\.md$/, "project knowledge"],
  [/^AIDOCS\/[^/]+_ARCHIVE(?:\/(?!\.gitkeep$)|\.md$)/, "a pruned archive"],
  [/^\.claude\/rules\/321_STD\//, "a shared rule"],
  [/^AIDOCS\/automemory\/(?!\.gitkeep$)/, "an old note"],
  [/^AIDOCS\/ENV\/(?!\.gitkeep$)/, "an ENV doc"],
  [/^WDDOCS\/(?:ARCHIVE|DESIGN|IDEAS)\/(?!\.gitkeep$)/, "a WDDOCS doc"],
];

// What a private project with a repository of its own keeps in it, one file for each place. A
// .gitignore that names .claude is common, and a clone would go without the commands unnoticed.
const IN_GIT = ["AGENTS.md", "AIDOCS/_index.json", `${SKILLS}/321/SKILL.md`, `${RULES}/CODE.md`];

// The upstream template repo receives reports that quote private project content.
const UPSTREAM_LOCAL = [[/^REVIEW\//, "a queued project review"]];

// exposure.skip_secret_scan: path globs for third-party content, such as scraped pages that
// ship their own public keys. Git resolves them as pathspecs, so they match as its own rules
// do. The privacy gate still covers these paths, and a list git cannot resolve is reported
// and leaves the scan on every file.
function secretScanSkips(root, index, notes) {
  const globs = index.exposure?.skip_secret_scan;
  if (!Array.isArray(globs) || globs.length === 0) return new Set();
  const usable = globs.filter((g) => typeof g === "string" && g.trim());
  if (usable.length !== globs.length) notes.push("exposure.skip_secret_scan holds an entry that is not a path glob, which is ignored");
  if (usable.length === 0) return new Set();
  const matched = filesMatching(root, usable);
  if (matched) return matched;
  notes.push("exposure.skip_secret_scan did not resolve as git pathspecs, so the secret scan covers every file");
  return new Set();
}

function secretShape(line) {
  for (const [label, re, mixed] of VENDOR_SHAPES) {
    const m = re.exec(line);
    if (!m || EXAMPLE.test(m[0])) continue;
    if (mixed && !(/[A-Z]/.test(m[0]) && /[0-9]/.test(m[0]))) continue;
    return label;
  }
  for (const [label, re] of ASSIGNMENT_SHAPES) {
    const m = re.exec(line);
    if (m && !PLACEHOLDER.test(m[m.length - 1])) return label;
  }
  return null;
}

export function runExposureChecks(index) {
  const root = repoRoot();
  const found = publishableFiles(root);
  const errors = [];
  const warns = [];
  const skipNotes = [];
  if (found) {
    const gated = index.privacy === "public" ? [...ALWAYS_LOCAL, ...PUBLIC_LOCAL]
      : index.privacy === "full" ? [...ALWAYS_LOCAL, ...UPSTREAM_LOCAL] : ALWAYS_LOCAL;
    const skip = secretScanSkips(root, index, skipNotes);
    for (const rel of found.files) {
      const tracked = found.tracked.has(rel);
      const gate = gated.find(([re]) => re.test(rel));
      if (gate) {
        errors.push(tracked
          ? `tracked ${gate[1]} "${rel}" - the privacy gate keeps it local (git rm --cached, then commit)`
          : `unignored ${gate[1]} "${rel}" - the next add -A would publish it (add the ignore rule)`);
      }
      const text = readText(join(root, rel), MAX_BYTES);
      if (text === null) continue;
      const lines = text.split(/\r?\n/);
      let homePathNamed = false;
      const scanSecrets = !skip.has(rel);
      lines.forEach((line, i) => {
        const label = scanSecrets ? secretShape(line) : null;
        if (label) errors.push(`"${rel}" line ${i + 1} looks like ${label} - rotate it, and if it was ever committed purge the history, a published secret stays in every clone`);
        if (!homePathNamed && HOME_PATH.test(line)) {
          warns.push(`"${rel}" line ${i + 1} carries a user home path`);
          homePathNamed = true;
        }
      });
    }
  }
  const left = found && index.privacy === "private" && existsSync(join(root, ".git")) ? IN_GIT.filter((rel) => existsSync(join(root, rel)) && !found.files.includes(rel)) : [];
  const warnsOut = { "Machine paths": warns, "Left out of git": left.map((rel) => `git ignores ${rel}, so a clone or a cloud session goes without it. Take the line that names it out of .gitignore`) };
  if (skipNotes.length > 0) warnsOut["Secret scan skips"] = skipNotes;
  return { errors: { Exposure: errors }, warns: warnsOut };
}
