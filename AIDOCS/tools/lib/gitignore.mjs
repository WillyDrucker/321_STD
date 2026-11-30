// gitignore.mjs - the .gitignore init lays, privacy flips, and doctor checks, in three tiers: the
// framework (A) is always tracked, the project's own knowledge (B: memory, auto-memory, WDDOCS and
// ENV docs) is kept local only by the public gate, and scratch, secrets, and machine state (C) are
// ignored in every mode. The template's own .gitignore ("full") is hand-maintained.

export const PRIVACY_MODES = ["public", "private", "full"];

// Self-delimiting so privacy --set can strip and re-apply the block without touching
// custom ignores or the migrate-restore "preserved from" tail around it.
const BLOCK_BEGIN = "# Privacy gate (public) - BEGIN. Managed by `engine.mjs privacy`. Do not edit between the markers.";
const BLOCK_END = "# Privacy gate - END";

// Tier C and the always-local WDDOCS lanes, in every mode.
const COMMON = `# Scratch / temp
TEMP/
*.tmp
*.log

# Onboarding: INSTALL/install.md + setup.md are tracked source - init copies them into
# a target. Ignore only the runtime artifacts (the fetched engine, plus INSTALL.log via
# the *.log rule above). graduate removes INSTALL/.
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

# Staging files (transient, written by the engine, cleared on commit). Keep the folder.
AIDOCS/tools/staging/*
!AIDOCS/tools/staging/.gitkeep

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
const PUBLIC_PATTERNS = `# Project memory + auto-memory + WDDOCS docs + ENV docs stay local. Flip to a private repo with
# \`node AIDOCS/tools/engine.mjs privacy --set private\` (then \`git add\` what you want tracked).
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
AIDOCS/automemory/*
!AIDOCS/automemory/.gitkeep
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

// The public block removed wherever it sits, every other line (custom ignores, the
// migrate-restore tail) untouched.
function stripPrivacyBlock(text) {
  const lines = text.split("\n");
  const out = [];
  let inside = false;
  for (const line of lines) {
    if (line === BLOCK_BEGIN) { inside = true; continue; }
    if (inside) { if (line === BLOCK_END) inside = false; continue; }
    out.push(line);
  }
  // Collapse the blank gap the removed block can leave.
  return out.join("\n").replace(/\n{3,}/g, "\n\n");
}

// A fresh .gitignore: the common set, plus the gate for public.
export function buildGitignore(mode) {
  if (mode === "public") return `${COMMON}\n${publicBlock()}`;
  return COMMON;
}

// An existing .gitignore flipped to a mode: the gate stripped, then re-added for public.
export function applyPrivacy(text, mode) {
  const base = stripPrivacyBlock(text).replace(/\n*$/, "\n");
  if (mode === "public") return `${base}\n${publicBlock()}`;
  return base;
}

// The tier B paths a flip to public untracks, so committed knowledge leaves the index.
export const TIER_B_PATHS = [
  "AIDOCS/*_MEMORY.md",
  "AIDOCS/*_MEMORY_EXTENDED.md",
  "AIDOCS/*_SESSION.md",
  "AIDOCS/*_SESSION_EXTENDED.md",
  "AIDOCS/*_BACKLOG.md",
  "AIDOCS/*_DEV-AUDIT.md",
  "AIDOCS/*_AUTO-PUSH.md",
  "AIDOCS/*_ARCHIVE",
  "AIDOCS/*_ARCHIVE.md",
  "AIDOCS/automemory",
  "AIDOCS/ENV",
  "WDDOCS/ARCHIVE",
  "WDDOCS/DESIGN",
  "WDDOCS/IDEAS",
];
