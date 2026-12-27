// gitignore.mjs - how a project's .gitignore is read, and what it gets. Scratch, secrets and this PC's own
// files are ignored everywhere. The project's notes, rules and documents are kept off git only by the public
// gate, a block between two marked lines, so the project's own lines around it are never touched.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { ignoredPaths } from "../AIDOCS/tools/lib/git.mjs";
import { GATE } from "../AIDOCS/tools/lib/paths.mjs";

const GATE_END = "# Privacy gate - END";

// What stays on this PC in every project.
const LOCAL = `# Scratch
TEMP/

# An ENV doc never holds a secret, so a key dropped into the folder stays off git, and so does the code
# page's doc, which names paths on this PC.
AIDOCS/ENV/**/*.key
AIDOCS/ENV/**/*.pem
AIDOCS/ENV/**/*.p12
AIDOCS/ENV/**/*.pfx
AIDOCS/ENV/**/id_rsa
AIDOCS/ENV/**/id_ed25519
AIDOCS/ENV/**/*.env
AIDOCS/ENV/*_ENV_CODE.md

# This PC's record of the last update
AIDOCS/tools/state.json

# Release steps with paths on this PC, and the handoff
/WDDOCS/RELEASES/
/WDDOCS/SESSION_HANDOFF*.md

# Secrets
.env
.env.*
!.env.example
!.env.*.example
!.env.sample
!.env.*.sample
!.env.template
!.env.*.template
.dev.vars
.dev.vars.*
!.dev.vars.example

# Settings with paths, addresses or tokens of this PC
.mcp.json
**/.claude/settings.local.json
`;

// What a new project gets on top. One that was there has its own way with these.
const USUAL = `# What tools leave behind
*.tmp
*.log

# OS
.DS_Store
Thumbs.db
desktop.ini

# Editors, but for the task that starts the dev server
.vscode/*
!.vscode/tasks.json
.idea/
*.swp
*~

# Node
node_modules/
npm-debug.log*
pnpm-debug.log*
.pnpm-store/

# Build artifacts
dist/
out/
build/
`;

const PUBLIC_LINES = `${GATE}. 321_STD writes these lines, so leave them as they are.
# The notes, the rules and the documents stay on this PC. The line that installs 321_STD opens them, with
# --private behind it, and \`git add\` takes the ones you want in the repository.
.claude/rules/*
AIDOCS/*
!AIDOCS/_index.json
!AIDOCS/tools/
/WDDOCS/
/TEMP/
${GATE_END}`;

// A project's .gitignore, or null when it has none or nothing in it. Git reads it as UTF-8, and rewriting any
// other text would damage it.
export function readIgnore(root) {
  const path = join(root, ".gitignore");
  if (!existsSync(path)) return null;
  let text = "\0";
  try { text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(path)); } catch { /* it isn't UTF-8 */ }
  if (text.includes("\0")) throw new Error(`${path} isn't UTF-8 text, so git can't read it. Save it as UTF-8 first`);
  return text.trim() ? text : null;
}

const ADDED = "# What 321_STD keeps on this PC";

// A path that a line of the first list is there for, as deep in the project as it reaches.
function sampleOf(line) {
  const path = `${line.replaceAll("**/", "x/").replaceAll("*", "x")}${line.endsWith("/") ? "x" : ""}`;
  return line.slice(0, -1).includes("/") ? path.replace(/^\//, "") : `x/${path}`;
}

// The project's own .gitignore with the lines of the first list it needs, at its top or with the ones that came
// before them. Git goes by the last line that fits, so what the project itself opens or closes stays that way.
function withLocal(text, root) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const there = text.split(/\r?\n/).map((line) => line.trim());
  // A line goes along with the exceptions below it, unless git closes what it's for already.
  const groups = LOCAL.match(/^[^#!\n].*(?:\n!.*)*/gm).map((group) => group.split("\n"));
  const closed = ignoredPaths(root, groups.map(([line]) => sampleOf(line)));
  const lacks = groups.filter(([line]) => !there.includes(line) && !closed.has(sampleOf(line))).flat();
  if (lacks.length === 0) return text;
  if (there.includes(ADDED)) return text.replace(ADDED, [ADDED, ...lacks].join(eol));
  // To git, the mark that some editors put first is only one at the very start.
  return text.replace(/^\uFEFF?/, (mark) => `${mark}${[ADDED, ...lacks, "", ""].join(eol)}`);
}

// What a new project gets, or the project's `own` with what it needs.
export function buildGitignore(privacy, own = null, root = null) {
  const text = own === null ? `${LOCAL}\n${USUAL}` : withLocal(own, root);
  return privacy === "public" ? applyPrivacy(text, privacy) : text;
}

// The project's .gitignore with what this version keeps off git and it doesn't yet, its gate included, or null
// when there's nothing to add. A public project without a gate is doctor's to name.
export function renewedIgnore({ privacy }, root) {
  const text = readIgnore(root);
  if (text === null) return null;
  const next = buildGitignore(privacy === "public" && text.includes(GATE) ? "public" : "private", text, root);
  return next === text ? null : next;
}

// An existing .gitignore with the gate laid or taken out. A gate that's there is replaced
// where it stands, so the project's own lines keep their order and their line endings. Without one
// clear pair of markers, nothing tells the gate from the project's own lines, so it throws.
export function applyPrivacy(text, privacy) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  const gate = privacy === "public" ? PUBLIC_LINES.split("\n") : [];
  const [start, end, ...more] = lines.flatMap((line, i) => (line.startsWith(GATE) || line === GATE_END ? [i] : []));
  if (start !== undefined && (!lines[start].startsWith(GATE) || lines[end] !== GATE_END || more.length > 0)) {
    throw new Error(`the public gate in .gitignore needs its first line and its last line, "${GATE_END}", once each. Put that right by hand, then run this again`);
  }
  if (start !== undefined) lines.splice(start, end - start + 1, ...gate);
  else if (gate.length > 0) lines.splice(lines.at(-1) === "" ? -1 : lines.length, 0, "", ...gate);
  const out = lines.join("\n");
  return (gate.length > 0 ? out : `${out.replace(/\n{3,}/g, "\n\n").trimEnd()}\n`).replace(/\n/g, eol);
}

// What a flip to public takes out of git's index, as git's pathspecs. Git keeps a path's capitals as they
// were added, even where the disk doesn't care.
export const GATED_PATHS = [":(icase)AIDOCS", ":(icase).claude/rules", ":(icase)WDDOCS", ":(exclude,icase)AIDOCS/_index.json", ":(exclude,icase)AIDOCS/tools"];
