// init.mjs - lays the 321 skeleton into a target, backing the `init` command. The template is this
// repository's own tree, real formed files rather than strings in code: the engine, the commands and
// the shared rules copy verbatim, and the scaffold copies with the source name replaced. The run ends
// by pointing at the setup that continues the install.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

import { applyPrivacy, PRIVACY_MODES } from "./gitignore.mjs";
import { scaffoldFiles, writeScaffolds } from "./initScaffold.mjs";
import { canonicalPath, engineClass, isContained, RULES, readJSON, SKILLS, SOURCE_ROOT } from "./paths.mjs";

const STOCK_DIRS = ["WDDOCS/DESIGN", "WDDOCS/ARCHIVE", "WDDOCS/RELEASES", "WDDOCS/IDEAS", "AIDOCS/ENV", "TEMP"];
const archiveOf = (name) => `AIDOCS/${name}_SETUP_ARCHIVE`;
// Every version of 321 has laid this file, so it says that one was here.
const MARKER = `${SKILLS}/321/SKILL.md`;

// A letter or a digit, then letters, digits, _ and -, so a name never carries a separator into a
// path like AIDOCS/<name>_SETUP_ARCHIVE. A leading digit is real (321DONE-web, 9to5).
const validName = (name) => typeof name === "string" && /^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(name);

// Whether there's a project here already. The judgment on each file is the setup's.
const holdsProject = (target) => ["AGENTS.md", "CLAUDE.md", "README.md", "package.json", "src", "AIDOCS"].some((p) => existsSync(join(target, p)));

function refuse(message) { console.error(`init: ${message}`); process.exit(5); }

// Laying the files again would replace the commands and scripts a project has changed, and anything
// of the project's own under a name the setup uses would go with the setup. A linked folder would
// carry the files out of the project.
function refuseIfTaken(target, shared) {
  const has = (rel) => existsSync(join(target, rel));
  if (has("AIDOCS/_index.json")) refuse("321 is already set up here. /321-UpdateSync brings it up to date.");
  const notes = has("AIDOCS") && readdirSync(join(target, "AIDOCS")).some((f) => /_(?:MEMORY|SESSION)\.md$/.test(f));
  if (has(MARKER) || notes) refuse(`321 was set up here, but AIDOCS/_index.json is gone. Bring it back first, from git or a backup. If a first install stopped halfway, delete ${MARKER} and run this again.`);
  const guides = [target, SOURCE_ROOT].map((root) => join(root, "INSTALL", "setup.md"));
  const [theirs, ours] = guides.map((path) => (existsSync(path) ? readFileSync(path, "utf8") : null));
  if (has("INSTALL/engine") || (theirs !== null && theirs !== ours)) refuse("the setup needs INSTALL/setup.md and INSTALL/engine for itself, and one of them is there already. Move it first.");
  const linked = shared.find((rel) => !isContained(target, join(target, rel)));
  if (linked) refuse(`${linked} leads out of the project through a link. Take the link out first.`);
}

// The shared files and the setup guide hold no project data, so they always copy. This PC's record
// of updates and a fetched engine stay behind. What's there already under one of their names goes into
// the setup's archive first.
function layEngine(target, name, shared) {
  const before = shared.filter((rel) => existsSync(join(target, rel)));
  for (const rel of before) cpSync(join(target, rel), join(target, archiveOf(name), basename(rel)), { recursive: true });
  for (const rel of [...shared, "INSTALL"]) {
    if (!existsSync(join(SOURCE_ROOT, rel))) continue;
    mkdirSync(dirname(join(target, rel)), { recursive: true });
    cpSync(join(SOURCE_ROOT, rel), join(target, rel), { recursive: true, filter: (src) => !["state.json", "engine"].includes(basename(src)) });
  }
  if (before.length > 0) console.log(`  replaced: ${before.join(", ")}. What was there is in ${archiveOf(name)}.`);
}

// Stock folders kept by a .gitkeep, the archive the setup copies old notes into among them.
function layStockDirs(target, name) {
  for (const d of [...STOCK_DIRS, archiveOf(name)]) {
    mkdirSync(join(target, d), { recursive: true });
    writeFileSync(join(target, d, ".gitkeep"), "", "utf8");
  }
}

// Setup continues straight from the install, and nothing in it overwrites the project's own files.
// FRICTION: a "Next: /321 -Setup" wording made an AI-driven install stop and ask.
function printNextStep(existing, target) {
  console.log(`  ${existing ? "There was a project here already, and its files were kept" : "This is a new project"}. Next: continue into setup now and follow INSTALL/setup.md.`);
  console.log(`  doctor: node "${join(target, "AIDOCS", "tools", "engine.mjs")}" doctor`);
}

export function cmdInit(_index, options, [folder]) {
  if (!folder) {
    console.error("init requires the project's folder as the first argument. Usage: init <folder> --name <PROJECT>");
    process.exit(5);
  }
  const { name, force } = options;
  if (!validName(name)) {
    console.error("init requires --name <PROJECT> (start with a letter or digit, then letters / digits / _ / - only).");
    process.exit(5);
  }
  const target = resolve(process.cwd(), folder);
  if (canonicalPath(SOURCE_ROOT) === canonicalPath(target)) refuse("this is 321_STD itself.");
  const rules = !options["no-rules"];
  const shared = engineClass(SOURCE_ROOT).filter((rel) => rules || rel !== RULES);
  refuseIfTaken(target, shared);
  const privacy = options.privacy ?? "private";
  if (!PRIVACY_MODES.includes(privacy)) refuse(`--privacy must be one of ${PRIVACY_MODES.join(" / ")} (got "${privacy}").`);
  const existing = holdsProject(target);
  const source = readJSON(join(SOURCE_ROOT, "AIDOCS", "_index.json"));
  layEngine(target, name, shared);

  const upstream = options.upstream || process.env.STD321_UPSTREAM;
  const { wrote, kept } = writeScaffolds(scaffoldFiles(target, name, source, { privacy, upstream, rules }), force);
  // A .gitignore that was there keeps its own lines, and a public project's gets the gate all the same.
  const ignore = join(target, ".gitignore");
  if (privacy === "public") writeFileSync(ignore, applyPrivacy(readFileSync(ignore, "utf8"), "public"), "utf8");
  console.log(`  scaffold: ${wrote} written, ${kept} preserved${force ? " (--force)" : ""}.`);
  console.log(`  shared rules: ${rules ? `in ${RULES}, where Claude loads them by itself` : "left out"}.`);

  layStockDirs(target, name);
  console.log(`init: laid ${source.project_name} skeleton into ${target} as "${name}" (privacy: ${privacy}).`);
  printNextStep(existing, target);
}
