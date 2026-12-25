// gitignore.mjs - the .gitignore init lays, privacy flips, and doctor checks, in three tiers: the
// framework (A) is always tracked, what's the project's own (B: notes, rules, WDDOCS and ENV docs)
// is kept local only by the public gate, and scratch, secrets, and machine state (C) are ignored in
// every mode. The template's own .gitignore ("full") is hand-maintained.

export const PRIVACY_MODES = ["public", "private", "full"];

// Self-delimiting so privacy --set can strip and re-apply the block without touching the
// project's own ignores around it.
const BLOCK_BEGIN = "# Privacy gate (public) - BEGIN. Managed by `engine.mjs privacy`. Do not edit between the markers.";
const BLOCK_END = "# Privacy gate - END";

// Tier C and the always-local WDDOCS lanes, in every mode.
const COMMON = `# Scratch / temp
TEMP/
*.tmp
*.log

# The fetched copy of 321_STD a sync works from.
INSTALL/engine/

# Setup migration archive: keep the empty folder for reference, ignore captured contents.
AIDOCS/*_SETUP_ARCHIVE/*
!AIDOCS/*_SETUP_ARCHIVE/.gitkeep

# Environment docs: private tracks them, public keeps them local (the gate block). A doc
# never holds a secret, so every mode ignores a credential file dropped into the folder,
# and the code page channel doc, which names machine paths and the page's address.
AIDOCS/ENV/**/*.key
AIDOCS/ENV/**/*.pem
AIDOCS/ENV/**/*.p12
AIDOCS/ENV/**/*.pfx
AIDOCS/ENV/**/id_rsa
AIDOCS/ENV/**/id_ed25519
AIDOCS/ENV/**/*.env
AIDOCS/ENV/*_ENV_CODE.md

# Persistent script state (machine-local). Auto-bootstrapped on first run.
AIDOCS/tools/state.json

# WDDOCS always-local (every mode): deploy runbooks (machine paths / secrets) and the
# session handoff (live status). The rest of WDDOCS is privacy-gated (tracked when
# private, in the public block below when public).
/WDDOCS/RELEASES/*
!/WDDOCS/RELEASES/.gitkeep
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

# Local MCP server config (machine-local paths / IDs / tokens). Never commit.
.mcp.json
.claude/settings.local.json

# Build artifacts
dist/
out/
build/
`;

// The tier B gate, public only. Each folder keeps a .gitkeep, so the skeleton publishes without
// the content.
const PUBLIC_PATTERNS = `# The notes, the rules, WDDOCS and the ENV docs stay local. Flip to a private repo with
# \`node AIDOCS/tools/engine.mjs privacy --set private\` (then \`git add\` what you want tracked).
.claude/rules/*
AIDOCS/*_MEMORY.md
AIDOCS/*_MEMORY_EXTENDED.md
AIDOCS/*_SESSION.md
AIDOCS/*_SESSION_EXTENDED.md
AIDOCS/*_BACKLOG.md
AIDOCS/*_DEV-AUDIT.md
AIDOCS/*_AUTO-PUSH.md
# Pruned LIFO overflow: auto-prune writes <doc>_<LANE>_ARCHIVE/<datestamp>_*.md as the
# recovery net (the legacy flat-file *_ARCHIVE.md pattern is kept ignored for backcompat).
# Contents, not the folder, so the setup archive's .gitkeep stays publishable.
AIDOCS/*_ARCHIVE/*
!AIDOCS/*_SETUP_ARCHIVE/.gitkeep
AIDOCS/*_ARCHIVE.md
# The notes a project from before 0.2 still has there.
AIDOCS/automemory/*
AIDOCS/ENV/*
!AIDOCS/ENV/.gitkeep
/WDDOCS/ARCHIVE/*
!/WDDOCS/ARCHIVE/.gitkeep
/WDDOCS/DESIGN/*
!/WDDOCS/DESIGN/.gitkeep
/WDDOCS/IDEAS/*
!/WDDOCS/IDEAS/.gitkeep`;

function publicBlock() {
  return `${BLOCK_BEGIN}\n${PUBLIC_PATTERNS}\n${BLOCK_END}\n`;
}

// True when a .gitignore already carries the public privacy block.
export function hasPrivacyBlock(text) {
  return text.includes(BLOCK_BEGIN);
}

// A fresh .gitignore: the common set, plus the gate for public.
export function buildGitignore(mode) {
  if (mode === "public") return `${COMMON}\n${publicBlock()}`;
  return COMMON;
}

// An existing .gitignore with the gate laid or taken out for a mode. A gate that's there is replaced
// where it stands, so the project's own lines keep their order and their line endings. Without one
// clear pair of markers, nothing tells the gate from the project's own lines, so it throws.
export function applyPrivacy(text, mode) {
  const eol = text.includes("\r\n") ? "\r\n" : "\n";
  const lines = text.split(/\r?\n/);
  const gate = mode === "public" ? publicBlock().trimEnd().split("\n") : [];
  const [start, end, ...more] = lines.flatMap((line, i) => (line === BLOCK_BEGIN || line === BLOCK_END ? [i] : []));
  if (start !== undefined && (lines[start] !== BLOCK_BEGIN || lines[end] !== BLOCK_END || more.length > 0)) {
    throw new Error(`the public gate in .gitignore needs its first line and its last line, "${BLOCK_END}", once each. Put that right by hand, then run this again`);
  }
  if (start !== undefined) lines.splice(start, end - start + 1, ...gate);
  else if (gate.length > 0) lines.splice(lines.at(-1) === "" ? -1 : lines.length, 0, "", ...gate);
  const out = lines.join("\n");
  return (gate.length > 0 ? out : `${out.replace(/\n{3,}/g, "\n\n").trimEnd()}\n`).replace(/\n/g, eol);
}

// The tier B paths a flip to public untracks, so committed knowledge leaves the index. They're git's
// pathspecs, where a plain * crosses folders too and would take a project's SKILL_BACKLOG.md along.
export const TIER_B_PATHS = [
  ":(glob)AIDOCS/*_MEMORY.md",
  ":(glob)AIDOCS/*_MEMORY_EXTENDED.md",
  ":(glob)AIDOCS/*_SESSION.md",
  ":(glob)AIDOCS/*_SESSION_EXTENDED.md",
  ":(glob)AIDOCS/*_BACKLOG.md",
  ":(glob)AIDOCS/*_DEV-AUDIT.md",
  ":(glob)AIDOCS/*_AUTO-PUSH.md",
  ":(glob)AIDOCS/*_ARCHIVE/**",
  ":(glob)AIDOCS/*_ARCHIVE.md",
  "AIDOCS/automemory",
  ".claude/rules",
  "AIDOCS/ENV",
  "WDDOCS/ARCHIVE",
  "WDDOCS/DESIGN",
  "WDDOCS/IDEAS",
];
