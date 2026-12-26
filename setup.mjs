#!/usr/bin/env node
// setup.mjs - puts 321_STD into a project, or brings one that has it up to date. It runs from 321_STD
// itself, so the newest version always does the work. The shared files become a copy of the ones here,
// and everything else in the project is its own and stays.

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { parseArgs } from "node:util";

import { gitExit, idsIn, idsOnDisk } from "./AIDOCS/tools/lib/git.mjs";
import { canonicalPath, inPlace, readJSON, REGISTRY, ROOT as SOURCE, RULES, saveIndex, sharedFolders, SKILLS, STATE, TOOLS } from "./AIDOCS/tools/lib/paths.mjs";
import { changedHere } from "./AIDOCS/tools/lib/shared.mjs";
import { fileStamp } from "./AIDOCS/tools/lib/text.mjs";
import { buildGitignore } from "./setup/gitignore.mjs";
import { refreshGate, setPrivacy, whoSees } from "./setup/privacy.mjs";

const USAGE = `npx --yes --allow-git=root github:WillyDrucker/321_STD [folder] [options]

Puts 321_STD into a project's folder, the current one if none is named. A project that has it is
brought up to date.

  --public       the notes and the rules stay off git, because everyone can see the repository
  --private      git can take them
  --dry-run      only say what would change

Without the first two, a new project is what its repository is, and an update changes nothing about it.

Only for a new project:

  --name <NAME>  its name, if it isn't the folder's
  --no-rules     go without the shared rules`;
const ONLY_NEW = ["name", "no-rules"];

const VERSION = readJSON(join(SOURCE, "package.json")).version;
const SHIPPED = readdirSync(join(SOURCE, SKILLS)).sort();
// The name that stands for the project's own in the files a new project gets.
const TEMPLATE = "PROJECTNAME";
const KEPT = "TEMP/before-update";

function stop(message, code = 20) { console.error(`321_STD: ${message}`); process.exit(code); }

// Every file below a folder, by its path from the root.
function filesIn(root, folder) {
  if (!existsSync(join(root, folder))) return [];
  return readdirSync(join(root, folder), { withFileTypes: true }).flatMap((entry) => {
    const rel = `${folder}/${entry.name}`;
    return entry.isDirectory() ? filesIn(root, rel) : rel === STATE ? [] : [rel];
  });
}

// The same text, whatever line endings git gave it here.
const textOf = (path) => { try { return readFileSync(path, "utf8").replaceAll("\r\n", "\n"); } catch { return null; } };
// Git reads .gitignore as UTF-8, and rewriting any other text would damage it.
const ignoresOf = (path) => { try { return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(readFileSync(path)); } catch { throw new Error(`${path} isn't UTF-8 text, so git can't read it. Save it as UTF-8 first`); } };
const same = (root, rel) => textOf(join(SOURCE, rel)) === textOf(join(root, rel));

// What has to change in the shared folders: the ones there that 321_STD doesn't have, and the files to put
// there after them. `before` are the skills the last update brought.
function planned(root, before, rules) {
  const folders = (skills) => sharedFolders({ engine: { skills } }).filter((folder) => rules || folder !== RULES);
  const theirs = folders([...new Set([...before, ...SHIPPED])]);
  const ours = folders(SHIPPED).flatMap((folder) => filesIn(SOURCE, folder));
  const drop = theirs.flatMap((folder) => filesIn(root, folder)).filter((rel) => !ours.includes(rel));
  // Windows takes a name in other capitals for the same file, so that one goes and comes back.
  const going = new Set(drop.map((rel) => rel.toLowerCase()));
  const put = ours.filter((rel) => !same(root, rel) || going.has(rel.toLowerCase()));
  const linked = [...theirs, ...drop, ...put, "AIDOCS", KEPT].find((rel) => !inPlace(root, rel));
  if (linked) throw new Error(`${linked} leads elsewhere through a link`);
  return { drop, put };
}

// Of the files that go or get replaced, the ones git couldn't bring back as they are.
function onlyHere(root, files) {
  const there = files.filter((rel) => existsSync(join(root, rel)));
  const [committed, now] = [idsIn(root, "HEAD", [TOOLS, RULES, SKILLS]), idsOnDisk(root, there)];
  return there.filter((rel) => !now.has(rel) || committed.get(rel) !== now.get(rel));
}

// A file's old text in there. The folder .claude loses its dot, since Claude would follow a rule in it again
// as soon as a session reads the old text.
const oldText = (folder, rel) => `${folder}/${rel.replace(/^\./, "")}`;

// Where this run keeps the old text. A second one in the same minute gets a folder of its own.
function freshFolder(root) {
  const stamp = `${KEPT}/${fileStamp()}`;
  let folder = stamp;
  for (let n = 2; existsSync(join(root, folder)); n += 1) folder = `${stamp}-${n}`;
  return folder;
}

// The shared files as they are here. What's `kept` goes to TEMP first, which git never takes.
function lay(root, { drop, put }, kept, folder) {
  if (kept.length > 0) {
    mkdirSync(join(root, KEPT), { recursive: true });
    writeFileSync(join(root, KEPT, ".gitignore"), "*\n", "utf8");
    for (const rel of kept) cpSync(join(root, rel), join(root, oldText(folder, rel)));
  }
  for (const rel of drop) {
    rmSync(join(root, rel));
    for (let dir = dirname(rel); dir.split("/").length > 2 && readdirSync(join(root, dir)).length === 0; dir = dirname(dir)) rmdirSync(join(root, dir));
  }
  for (const rel of put) {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    cpSync(join(SOURCE, rel), join(root, rel));
  }
}

const checkUp = (root) => { process.exitCode = spawnSync(process.execPath, [join(root, TOOLS, "engine.mjs"), "doctor"], { cwd: root, stdio: "inherit" }).status; };

const say = (label, files) => { if (files.length > 0) console.log(`  ${label}: ${files.join(", ")}`); };
// A rule by its file, a skill the way it's typed, the scripts by number.
function inShort(files) {
  const below = (folder) => files.filter((rel) => rel.startsWith(`${folder}/`)).map((rel) => rel.slice(folder.length + 1));
  const skills = below(SKILLS).map((rel) => rel.replace(/^([^/]+)\/SKILL\.md$/, "/$1"));
  const scripts = below(TOOLS).length;
  return [...below(RULES), ...skills, ...(scripts > 0 ? [scripts === 1 ? "one script" : `${scripts} scripts`] : [])];
}

// `privacy` is the setting that was asked for, if one was.
function update(root, privacy, dryRun) {
  let index = readJSON(join(root, REGISTRY));
  const old = index.engine?.version;
  if (!Array.isArray(index.engine?.skills)) stop(`${index.project_name} has a copy that's too old to update (${old}). Delete ${REGISTRY} and run this again with --name ${index.project_name}${index.privacy === "public" ? " --public" : ""}. That sets it up anew, and the notes and everything else of its own stay.`);
  // A name no shared skill ever had would point the update at something of the project's own.
  const before = index.engine.skills.filter((name) => /^321(-\w+)*$/.test(name));
  const taken = SHIPPED.filter((name) => !before.includes(name) && filesIn(root, `${SKILLS}/${name}`).some((rel) => !same(root, rel)));
  if (taken.length > 0) stop(`${index.project_name} has a skill of its own named ${taken.join(", ")}, and 321_STD has one with that name now. Rename the project's first. Nothing changed.`);

  const plan = planned(root, before, existsSync(join(root, RULES)));
  if (privacy) index = setPrivacy(index, root, privacy, dryRun);
  const gate = refreshGate(index, root, true);
  const files = [...plan.put, ...plan.drop];
  const engine = { version: VERSION, skills: SHIPPED };
  if (files.length === 0 && !gate && JSON.stringify(index.engine) === JSON.stringify(engine)) {
    console.log(`321_STD: ${index.project_name} is up to date, at ${VERSION}.`);
    if (!dryRun) checkUp(root);
    return;
  }
  const changed = changedHere(root, index).filter((rel) => files.includes(rel));
  const kept = [...new Set([...changed, ...onlyHere(root, files)])].filter((rel) => existsSync(join(root, rel)));
  const folder = freshFolder(root);
  console.log(`321_STD: ${index.project_name}, ${old === VERSION ? VERSION : `${old} -> ${VERSION}`}${dryRun ? ". A dry run, so nothing changed" : ""}`);
  say("new or changed", inShort(plan.put));
  say("gone", inShort(plan.drop));
  if (gate) console.log("  .gitignore: the lines that keep the notes off git");
  say("the project had changed these itself, so see what still counts", changed);
  if (kept.length > 0) console.log(`  the old text of ${kept.length} ${dryRun ? "would be" : "is"} in ${folder}`);
  if (dryRun) return;

  // The gate first, so nothing private is ever open to the next commit, and the registry last, so a run
  // that stopped halfway starts over.
  refreshGate(index, root, false);
  lay(root, plan, kept, folder);
  saveIndex({ ...index, engine }, root);
  checkUp(root);
}

// AGENTS.md says where the shared rules are. In a project without them it only names the project's own.
const withoutRules = (agents) => agents.replace(/^- The shared rules are .*\n- If AGENTS\.md or one of .*$/m, "- This project's rules are in .claude/rules. Claude loads them by itself, any other AI reads them first.");

// A project gets every file it doesn't have. What's there already stays, except under a shared name.
async function install(root, { name = basename(root), "no-rules": bare }, asked, dryRun) {
  if (!/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(name)) stop(`"${name}" can't be a project's name. Give one with --name: a letter or a digit first, then letters, digits, _ and -.`);
  const seen = asked ?? await whoSees(root);
  // Off git is the side a note can come back from. On no host yet, nobody else can see it.
  const privacy = seen === "unhosted" ? "private" : seen ?? "public";
  const open = privacy === "public";
  const plan = planned(root, [], !bare);
  // .gitignore comes first, so git never sees what it keeps out.
  const ignore = existsSync(join(root, ".gitignore")) ? ignoresOf(join(root, ".gitignore")) : null;
  const files = { ".gitignore": buildGitignore(privacy, ignore) };
  for (const file of ["AGENTS.md", "CLAUDE.md", "CHANGELOG.md", ...readdirSync(join(SOURCE, "AIDOCS")).filter((entry) => entry.startsWith(`${TEMPLATE}_`)).map((entry) => `AIDOCS/${entry}`)]) {
    const text = readFileSync(join(SOURCE, file), "utf8");
    files[file.replace(TEMPLATE, name)] = (file === "AGENTS.md" && bare ? withoutRules(text) : text).replaceAll(TEMPLATE, name);
  }
  const there = Object.keys(files).filter((rel) => existsSync(join(root, rel)) && (rel !== ".gitignore" || files[rel] === ignore));
  const kept = [...plan.put, ...plan.drop].filter((rel) => existsSync(join(root, rel)));
  const folder = freshFolder(root);

  console.log(`321_STD: ${name}, ${seen === null ? "kept off git for now" : open ? "a public project" : "private"}, at ${VERSION}${dryRun ? ". A dry run, so nothing changed" : ""}`);
  if (seen === null) console.log("  couldn't see whether everyone can see the repository, so git leaves the notes and the rules out. If it's private, run this again with --private");
  if (seen === "unhosted") console.log("  the repository is on no host yet, so git can take the notes and the rules. If everyone will see it there, run this again with --public before the first commit");
  say("already there, and left as they are", there);
  if (ignore !== null && files[".gitignore"] !== ignore) console.log("  .gitignore: added the lines it lacked, for what stays off git");
  say(`replaced, with the old text in ${folder}`, kept);
  if (dryRun) return;

  const empty = !existsSync(root) || readdirSync(root).length === 0;
  mkdirSync(join(root, "AIDOCS"), { recursive: true });
  for (const [rel, text] of Object.entries(files)) if (!there.includes(rel)) writeFileSync(join(root, rel), text, "utf8");
  lay(root, plan, kept, folder);
  saveIndex({ project_name: name, privacy: open ? "public" : "private", engine: { version: VERSION, skills: SHIPPED } }, root);
  if (empty && gitExit(root, ["rev-parse", "--is-inside-work-tree"]) !== 0) spawnSync("git", ["-C", root, "init", "--quiet"]);
  console.log(`Now follow AIDOCS/${name}_SETUP.md in ${root}. It's the second half of the install.`);
}

// The project a folder is part of, if it's not one itself.
function projectAbove(folder) {
  const above = dirname(folder);
  return above === folder ? null : existsSync(join(above, REGISTRY)) ? above : projectAbove(above);
}

async function main() {
  let options, folders;
  try {
    ({ values: options, positionals: folders } = parseArgs({ allowPositionals: true, options: { name: { type: "string" }, public: { type: "boolean" }, private: { type: "boolean" }, "no-rules": { type: "boolean" }, "dry-run": { type: "boolean" }, help: { type: "boolean", short: "h" } } }));
    if (folders.length > 1) throw new Error(`One folder at a time, not ${folders.length}.`);
    if (options.public && options.private) throw new Error("--public or --private, not both.");
  } catch (e) { stop(`${e.message}\n\n${USAGE}`, 2); }
  if (options.help) { console.log(USAGE); return; }

  const root = resolve(folders[0] ?? ".");
  const place = canonicalPath(root);
  if (place === canonicalPath(SOURCE)) stop("this is 321_STD itself. Name the project's folder.");
  // Claude Code reads the skills and rules in the home folder in every project.
  if (place === canonicalPath(homedir()) || dirname(place) === place) stop(`${root} is no project's folder. Go to the project's, or name it.`);
  const dryRun = options["dry-run"] === true;
  const privacy = ["public", "private"].find((setting) => options[setting]);
  if (!existsSync(join(root, REGISTRY))) {
    // A shell that happens to stand in a subfolder would get a second one there.
    const above = folders.length === 0 ? projectAbove(root) : null;
    if (above) stop(`this folder is part of ${above}, which has 321_STD. Run this there. If this folder is a project of its own, name it.`);
    await install(root, options, privacy, dryRun);
    return;
  }
  const misplaced = ONLY_NEW.find((name) => options[name] !== undefined);
  if (misplaced) stop(`this project is set up already, and --${misplaced} is only for a new one.`);
  update(root, privacy, dryRun);
}

try { await main(); } catch (e) { stop(`${e.message}. If anything changed already, running this again finishes it.`); }
