// doctorExposure.mjs - doctor's exposure arm: what the repository would publish, read from what git has
// and what the next `add -A` takes, since an ignore rule never untracks an earlier file. A secret or a
// gated path is an error. A user home path warns, and so does a private project that leaves the skills
// or the rules out of git. Off a repository it stays silent.

import { existsSync } from "node:fs";
import { join } from "node:path";

import { filesMatching, gitOutput, publishableFiles, textsInGit } from "./git.mjs";
import { readText, REGISTRY, ROOT, RULES, SKILLS, STATE } from "./paths.mjs";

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
  ["an unquoted credential assignment", /^\s*(?:export\s+)?[A-Z0-9_]*(?:PASS(?:WORD)?|SECRET|TOKEN|API_?KEY|PRIVATE_?KEY)[A-Z0-9_]*\s*=\s*(?=[^\s"']*[0-9])(?=[^\s"']*[A-Za-z])([A-Za-z0-9_\-+/=.]{8,})\s*$/],
];
const EXAMPLE = /example/i;
const PLACEHOLDER = /your|xxx|example|change|placeholder|dummy|todo|redacted|[<>$*]|\.\.\./i;

// A user home path names the machine's owner and breaks on every other machine. A dotted
// folder right after home (a fixture's home/.claude) is a test tree, not a user.
const HOME_PATH = /[A-Za-z]:[\\/]+Users[\\/]+[A-Za-z0-9_-][A-Za-z0-9_.-]*|\/(?:Users|home)\/[A-Za-z0-9_-][A-Za-z0-9_.-]*\//;

// What stays on this PC in every project, then what the public gate adds. It mirrors the .gitignore that
// 321_STD writes, checked against git's lists instead of the text. The dotfiles match at any depth, as
// the ignore patterns do.
const ALWAYS_LOCAL = [
  [/^AIDOCS\/ENV\/[^/]+_ENV_CODE\.md$/, "the code page ENV doc"],
  [/^AIDOCS\/ENV\/(?:.+\/)?(?:[^/]+\.(?:key|pem|p12|pfx|env)|id_rsa|id_ed25519)$/, "a credential file"],
  [new RegExp(`^${STATE}$`), "this PC's record"],
  [/^WDDOCS\/SESSION_HANDOFF[^/]*\.md$/, "the session handoff"],
  [/^WDDOCS\/RELEASES\//, "a release runbook"],
  [/^TEMP\//, "a scratch file"],
  [/(?:^|\/)\.env(?!(?:\..+)?\.(?:example|sample|template)$)(?:\..+)?$/, "a .env file"],
  [/(?:^|\/)\.dev\.vars(?!\.example$)(?:\..+)?$/, "a .dev.vars file"],
  [/(?:^|\/)\.mcp\.json$/, "the MCP config"],
  [/(?:^|\/)\.claude\/settings\.local\.json$/, "the local settings"],
];
const PUBLIC_LOCAL = [
  [/^AIDOCS\/(?!_index\.json$|tools\/)/i, "project knowledge"],
  [/^\.claude\/rules\/321_STD\//i, "a shared rule"],
  [/^WDDOCS\//i, "a WDDOCS doc"],
];

// What a private project with a repository of its own keeps in it, one file for each place. A
// .gitignore that names .claude is common, and a clone would go without the skills unnoticed.
const IN_GIT = ["AGENTS.md", REGISTRY, `${SKILLS}/321-Update/SKILL.md`, `${RULES}/CODE.md`];

// exposure.skip_secret_scan: path globs for third-party content, such as scraped pages that
// ship their own public keys. Git resolves them as pathspecs, so they match as its own rules
// do. The privacy gate still covers these paths, and a list git cannot resolve is reported
// and leaves the scan on every file.
function secretScanSkips(index, notes) {
  const globs = index.exposure?.skip_secret_scan;
  if (!Array.isArray(globs) || globs.length === 0) return new Set();
  const usable = globs.filter((g) => typeof g === "string" && g.trim());
  if (usable.length !== globs.length) notes.push("exposure.skip_secret_scan holds an entry that is not a path glob, which is ignored");
  if (usable.length === 0) return new Set();
  const matched = filesMatching(ROOT, usable);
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
  let found, inGit;
  try {
    found = publishableFiles(ROOT);
    if (!found) return { errors: {}, warns: {} };
    inGit = textsInGit(ROOT);
  } catch (e) { return { errors: { Exposure: [e.message] }, warns: {} }; }

  const errors = [];
  const homes = [];
  const skipNotes = [];
  const gated = index.privacy === "public" ? [...ALWAYS_LOCAL, ...PUBLIC_LOCAL] : ALWAYS_LOCAL;
  const skip = secretScanSkips(index, skipNotes);
  const checkLine = (rel, line, where) => {
    const label = skip.has(rel) ? null : secretShape(line);
    if (label) errors.push(`"${rel}" ${where} looks like ${label} - rotate it, and if it was ever committed purge the history, a published secret stays in every clone. One made up for a test passes with the word example in it`);
  };
  const staged = (rel) => gitOutput(ROOT, ["diff", "--cached", "--name-only", "--", rel]) !== "";
  for (const rel of found.files) {
    // An empty folder's placeholder holds nothing to keep private, and a deleted file leaves git with the
    // next commit, unless it's staged.
    const what = rel.endsWith("/.gitkeep") ? undefined : gated.find(([re]) => re.test(rel))?.[1];
    if (what && (existsSync(join(ROOT, rel)) || staged(rel))) {
      errors.push(found.tracked.has(rel)
        ? `tracked ${what} "${rel}" - the privacy gate keeps it local (git rm --cached, then commit)`
        : `unignored ${what} "${rel}" - the next add -A would publish it (add the ignore rule)`);
    }
    const lines = readText(join(ROOT, rel), MAX_BYTES)?.split(/\r?\n/) ?? [];
    lines.forEach((line, i) => checkLine(rel, line, `line ${i + 1}`));
    const here = new Set(inGit.has(rel) ? lines : []);
    inGit.get(rel)?.split(/\r?\n/).forEach((line, i) => { if (!here.has(line)) checkLine(rel, line, `line ${i + 1}, as git still has it,`); });
    const home = lines.findIndex((line) => HOME_PATH.test(line));
    if (home >= 0) homes.push(`"${rel}" line ${home + 1} carries a user home path`);
  }

  const left = index.privacy === "private" && existsSync(join(ROOT, ".git")) ? IN_GIT.filter((rel) => existsSync(join(ROOT, rel)) && !found.files.includes(rel)) : [];
  const warns = { "Machine paths": homes, "Left out of git": left.map((rel) => `git ignores ${rel}, so a clone or a cloud session goes without it. Take the line that names it out of .gitignore`) };
  if (skipNotes.length > 0) warns["Secret scan skips"] = skipNotes;
  return { errors: { Exposure: errors }, warns };
}
