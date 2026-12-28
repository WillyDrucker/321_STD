// exposure.mjs - doctor's check of what the repository would publish: what git has, what the next `add -A`
// takes, since an ignore rule never untracks an earlier file, and the commits no remote has yet. A secret or
// a private file is an error. Somebody's home folder warns where everyone can see it, and so do skills or
// rules a private project leaves out of git. Off a repository it stays silent.

import { existsSync } from "node:fs";
import { join } from "node:path";

import { filesMatching, gitOutput, publishableFiles, takenByCase, textsInGit, unpushed } from "./git.mjs";
import { readText, REGISTRY, ROOT, RULES, SKILLS } from "./paths.mjs";

// GitHub takes no larger file.
const MAX_BYTES = 100 << 20;

// What makes a match count. One that reads as an example or a placeholder passes, at the price of a real
// value with such a word in it. An everyday syllable such as sk- also needs a digit and a capital behind it,
// so a slug that ends in sk never reads as a key.
const isReal = ([match]) => !/example/i.test(match);
const isMixed = (match) => isReal(match) && /[A-Z]/.test(match[0]) && /[0-9]/.test(match[0]);
const isFilledIn = (match) => !/your|xxx|example|change|placeholder|dummy|todo|redacted|[<>$*]|\.\.\./i.test(match.at(-1));
// In 'SECRET = '):text.index(' the quote after the name ends a text, as an odd number of them before it shows, and
// what follows is code.
function isText(match) {
  const quote = match.index + match[0].lastIndexOf(match.at(-1)) - 1;
  const before = match.input.slice(match.input.lastIndexOf("\n", quote) + 1, quote);
  return /^\w/.test(match.at(-1)) || before.split(match.input[quote]).length % 2 === 1;
}

// The shapes a leaked credential takes, each prefix followed by a class bracket so the check never matches
// its own source. In the last two, the value is the last capture. The second of those is how a shell or a
// .env file has it: a name in capitals at the start of a line, and a value with a letter and a digit.
const SECRETS = [
  ["an AWS access key", /AKIA[0-9A-Z]{16}/g, isReal],
  ["a GitHub token", /gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}/g, isReal],
  ["a Slack token", /xox[baprs]-[A-Za-z0-9-]{10,}/g, isReal],
  ["an npm token", /npm_[A-Za-z0-9]{36}/g, isReal],
  ["an API key", /(?<![A-Za-z0-9])(?:sk-|[rs]k_live_)[A-Za-z0-9_-]{20,}|AIza[0-9A-Za-z_-]{35}/g, isMixed],
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY-----/g, isReal],
  ["a JWT", /eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, isReal],
  ["a credential assignment", /\b(?:password|passwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|private[_-]?key)[a-z_]*["']?[ \t]*[:=][ \t]*["']([^"'\s]{8,})["']/gi, (match) => isFilledIn(match) && isText(match)],
  ["a credential assignment", /^[ \t]*(?:export[ \t]+|\$env:)?[A-Z0-9_]*(?:PASSWORD|PASSWD|SECRET|TOKENS?(?![A-Z])|API_?KEY|PRIVATE_?KEY|(?<![A-Z])PASS(?![A-Z]))[A-Z0-9_]*[ \t]*=[ \t]*(["']?)(?=[^\s"']*[0-9])(?=[^\s"']*[A-Za-z])([A-Za-z0-9_\-+/=.]{8,})\1[ \t]*$/gm, isFilledIn],
];

// It names the PC's owner. A dotted folder right after home (a fixture's home/.claude) is a test tree, not
// a user.
const HOME_PATH = /[A-Za-z]:[\\/]+Users[\\/]+[A-Za-z0-9_-][A-Za-z0-9_.-]*|\/(?:Users|home)\/[A-Za-z0-9_-][A-Za-z0-9_.-]*\//;

// What stays on this PC in every project, then what the public gate adds. It mirrors the .gitignore that
// 321_STD writes, checked against git's lists instead of the text.
const ALWAYS_LOCAL = [
  [/^AIDOCS\/ENV\/[^/]+_ENV_CODE\.md$/, "the code page ENV doc"],
  [/^AIDOCS\/ENV\/(?:.+\/)?(?:[^/]+\.(?:key|pem|p12|pfx|env)|id_rsa|id_ed25519)$/, "a credential file"],
  [/^AIDOCS\/tools\/state\.json$/, "this PC's record"],
  [/^WDDOCS\/SESSION_HANDOFF[^/]*\.md$/, "the session handoff"],
  [/^WDDOCS\/RELEASES\//, "a release runbook"],
  [/(?:^|\/)TEMP\//, "a scratch file"],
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

// exposure.skip_secret_scan: path globs for third-party content, such as scraped pages that ship their own
// public keys, with the files they match. Git resolves them, so they match as its own rules do. The privacy
// gate still covers these files. A list git can't resolve is reported and leaves the check on every file.
function skipped(index, notes) {
  const listed = index.exposure?.skip_secret_scan;
  const globs = Array.isArray(listed) ? listed.filter((glob) => typeof glob === "string" && glob.trim()).map((glob) => glob.trim()) : [];
  if (Array.isArray(listed) && globs.length !== listed.length) notes.push("exposure.skip_secret_scan holds an entry that is not a path glob, which is ignored");
  const files = globs.length > 0 ? filesMatching(ROOT, globs) : new Set();
  if (files) return { globs, files };
  notes.push("exposure.skip_secret_scan did not resolve as git pathspecs, so the secret scan covers every file");
  return { globs: [], files: new Set() };
}

// What a text gives away, one find for each line.
function secretsIn(text) {
  const found = new Map();
  for (const [label, shape, counts] of SECRETS) {
    let [line, at] = [1, 0];
    for (const match of text.matchAll(shape)) {
      if (!counts(match)) continue;
      line += text.slice(at, match.index).split("\n").length - 1;
      at = match.index;
      if (!found.has(line)) found.set(line, { line, label, secret: match[0] });
    }
  }
  return [...found.values()].sort((a, b) => a.line - b.line);
}

const homeIn = (text, where) => { const at = text.search(HOME_PATH); return at < 0 ? undefined : `line ${text.slice(0, at).split("\n").length}${where}`; };

export function runExposureChecks(index) {
  const skipNotes = [];
  let found, skip, inGit, waiting, taken;
  try {
    found = publishableFiles(ROOT);
    if (!found) return { errors: {}, warns: {} };
    taken = takenByCase(ROOT, found.tracked);
    skip = skipped(index, skipNotes);
    // A local project never pushes, so its commits aren't on their way.
    [inGit, waiting] = [textsInGit(ROOT), index.privacy === "local" ? { files: [], added: new Map() } : unpushed(ROOT, skip.globs)];
  } catch (e) { return { errors: { Exposure: [e.message] }, warns: {} }; }

  const [errors, homes, seen] = [[], [], new Set()];
  const everyoneSees = !["private", "local"].includes(index.privacy);
  const gated = index.privacy === "public" ? [...ALWAYS_LOCAL, ...PUBLIC_LOCAL] : ALWAYS_LOCAL;
  // What's private about a file. What keeps an empty folder in git holds nothing.
  const kindOf = (rel, text) => (rel.endsWith("/.gitkeep") && !text ? undefined : gated.find(([shape]) => shape.test(rel))?.[1]);
  // Each thing once for a file, though its older texts have it too.
  const report = (rel, what, text) => { if (!seen.has(`${rel}\n${what}`)) errors.push(text); seen.add(`${rel}\n${what}`); };
  const checkText = (rel, text, where) => {
    for (const { line, label, secret } of skip.files.has(rel) ? [] : secretsIn(text)) report(rel, secret, `"${rel}"${where(line)} looks like ${label} - rotate it, and if it was ever committed purge the history, a published secret stays in every clone. One made up for a test passes with the word example in it`);
  };
  const staged = (rel) => gitOutput(ROOT, ["diff", "--cached", "--name-only", "--", rel]) !== "";

  for (const rel of found.files) {
    const [here, kept] = [readText(join(ROOT, rel), MAX_BYTES) ?? "", inGit.get(rel) ?? ""];
    const what = kindOf(rel, here + kept);
    // A deleted file leaves git with the next commit, unless it's staged.
    if (what && (existsSync(join(ROOT, rel)) || staged(rel))) {
      report(rel, what, found.tracked.has(rel)
        ? `tracked ${what} "${rel}" - the privacy gate keeps it local (git rm --cached, then commit)`
        : `unignored ${what} "${rel}" - the next add -A would publish it (add the ignore rule)`);
    }
    checkText(rel, here, (line) => ` line ${line}`);
    checkText(rel, kept, (line) => ` line ${line}, as git still has it,`);
    const home = everyoneSees ? homeIn(here, "") ?? homeIn(kept, ", as git still has it,") : undefined;
    if (home) homes.push(`"${rel}" ${home} names somebody's home folder`);
  }
  for (const rel of waiting.files) {
    const what = kindOf(rel, waiting.added?.get(rel));
    if (what) report(rel, what, `a commit no remote has yet has ${what} "${rel}" - a push would publish it, though a later one takes it out (make one commit of them without it, such as with git reset --soft)`);
  }
  for (const [rel, text] of waiting.added ?? []) checkText(rel, text, () => ", in a commit no remote has yet,");

  const left = index.privacy === "private" && existsSync(join(ROOT, ".git")) ? IN_GIT.filter((rel) => existsSync(join(ROOT, rel)) && !found.files.includes(rel)) : [];
  const warns = {
    "Machine paths": homes,
    "Left out of git": [
      ...left.map((rel) => `git ignores ${rel}, so a clone or a cloud session goes without it. Take the line that names it out of .gitignore`),
      ...taken.map(({ rule, where, files: [first, ...more] }) => `${rule} in ${where}, also takes ${first}${more.length > 0 ? ` and ${more.length} more` : ""}, since capitals don't count on this PC, so no commit gets ${more.length > 0 ? "them" : "it"}. With a / in front, the rule only takes what's right beside .gitignore. If git should leave this out, give it a line of its own`),
    ],
  };
  if (skipNotes.length > 0) warns["Secret scan skips"] = skipNotes;
  if (waiting.added === null) warns["Not checked"] = ["the commits no remote has yet are too much to read, so only the names of their files were checked. Look through them for secrets yourself before you push"];
  return { errors: { Exposure: errors }, warns };
}
