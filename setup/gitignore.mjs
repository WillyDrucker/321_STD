// gitignore.mjs - the .gitignore a new project gets. Scratch, secrets and this PC's own files are ignored
// everywhere. The project's notes, rules and documents are kept off git only by the public gate, a block
// between two marked lines, so the project's own lines around it are never touched.

import { GATE } from "../AIDOCS/tools/lib/paths.mjs";

const GATE_END = "# Privacy gate - END";

const COMMON = `# Scratch
TEMP/
*.tmp
*.log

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

# OS
.DS_Store
Thumbs.db
desktop.ini

# Editors
.vscode/
.idea/
*.swp
*~

# Node
node_modules/
npm-debug.log*
pnpm-debug.log*
.pnpm-store/

# Secrets
.env
.env.local
.env.*.local

# Settings with paths, addresses or tokens of this PC
.mcp.json
.claude/settings.local.json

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

export const buildGitignore = (mode) => (mode === "public" ? `${COMMON}\n${PUBLIC_LINES}\n` : COMMON);

// An existing .gitignore with the gate laid or taken out for a mode. A gate that's there is replaced
// where it stands, so the project's own lines keep their order and their line endings. Without one
// clear pair of markers, nothing tells the gate from the project's own lines, so it throws.
export function applyPrivacy(text, mode) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  const gate = mode === "public" ? PUBLIC_LINES.split("\n") : [];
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
