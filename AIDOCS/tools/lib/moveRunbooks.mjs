// moveRunbooks.mjs - the one-time step from runbooks behind a router to commands of their own, backing
// the `runbooks_move` manifest op. The ones 321_STD shipped go, since the copy brings them as commands.
// A project's own become commands under the names they had. A copy of each file stays in TEMP.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { gitOutput, ignoredPaths, publishableFiles } from "./git.mjs";
import { customizedPaths, isContained, removeFolder, rootRelative, SKILLS } from "./paths.mjs";

export const OLD_RUNBOOKS = "AIDOCS/SKILL";
const KEPT = "TEMP/old-runbooks";
// What names an old place, by the folder or by a file's name.
const OLD_PLACE = "AIDOCS/SKILL|SKILL_[A-Z0-9-]+\\.md";
// Not the project's own words, or its history.
const PASSED_OVER = ["AIDOCS/tools", "AIDOCS/_index.json", OLD_RUNBOOKS, `${SKILLS}/321`, "INSTALL", "*ARCHIVE*", "CHANGELOG.md"];

const frontOf = (text) => text.match(/^---\r?\n[\s\S]*?\n---/)?.[0] ?? "";

// "SKILL_SCRAPE-PROVIDER.md" answered to /321 -ScrapeProvider, unless a `flag:` line spelled it its own
// way. The command keeps that name.
function commandPath(file, text) {
  const flag = frontOf(text).match(/^flag:\s*["']?-?([\w-]+)/m)?.[1];
  const name = flag ?? file.slice("SKILL_".length, -".md".length).split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase()).join("");
  return `${SKILLS}/321-${name}/SKILL.md`;
}

// The runbook as a command. Its folder names it now, and it names the others the way they're typed. A
// path that ends in /321 isn't one of them.
function asCommand(text) {
  const front = frontOf(text);
  return `${front.replace(/^(?:name|flag):.*\r?\n/gm, "")}${text.slice(front.length)}`.replace(/(?<![\w./])\/321 -(?=[A-Za-z])/g, "/321-");
}

export function applyRunbooksMove({ shared }, index, _source, root, dryRun) {
  const at = (rel) => join(root, rel);
  const files = existsSync(at(OLD_RUNBOOKS)) ? readdirSync(at(OLD_RUNBOOKS)).filter((name) => /^SKILL_.+\.md$/.test(name)) : [];
  const customized = customizedPaths(index);
  const own = files.filter((name) => !shared.includes(name) || customized.has(`${OLD_RUNBOOKS}/${name}`)).map((name) => {
    const text = readFileSync(at(`${OLD_RUNBOOKS}/${name}`), "utf8");
    return { name, path: commandPath(name, text), text: asCommand(text) };
  });
  const linked = [OLD_RUNBOOKS, KEPT, ...own.map(({ path }) => path)].find((path) => !isContained(root, at(path)));
  if (linked) throw new Error(`${linked} leads out of the project through a link`);
  // What git ignored stays private, so its new place has to be ignored before anything lands there.
  const published = own.length > 0 ? publishableFiles(root)?.files : undefined;
  const hidden = published ? own.filter(({ name }) => !published.includes(`${OLD_RUNBOOKS}/${name}`)).map(({ path }) => path) : [];
  const covered = ignoredPaths(root, hidden);
  const open = hidden.filter((path) => !covered.has(path));
  if (open.length > 0) throw new Error(`git ignores a runbook that moves to ${open.join(", ")} and wouldn't ignore it there. Add that to .gitignore first`);
  // A different command that already has the name isn't replaced. The old file stays, for doctor to name.
  const taken = own.filter(({ path, text }) => existsSync(at(path)) && readFileSync(at(path), "utf8") !== text).map(({ name }) => name);
  const moved = own.filter(({ name }) => !taken.includes(name));

  // The project's files that name an old place. A public project's notes are off git, so they're
  // searched on their own, and so are the commands, which aren't there yet.
  const naming = (where, ...flags) => gitOutput(root, ["grep", "-l", "-I", "-E", ...flags, "-e", OLD_PLACE, "--", ...where, ...PASSED_OVER.map((path) => `:!${path}`)]).split("\n").filter(Boolean);
  const commands = moved.filter(({ text }) => new RegExp(OLD_PLACE).test(text)).map(({ path }) => path);
  const pointing = [...new Set([...naming(["."]), ...naming(["AIDOCS", "WDDOCS"], "--untracked", "--no-exclude-standard"), ...commands])];
  if (!dryRun) {
    for (const name of files) cpSync(at(`${OLD_RUNBOOKS}/${name}`), at(`${KEPT}/${name}`));
    for (const { path, text } of moved) {
      mkdirSync(dirname(at(path)), { recursive: true });
      writeFileSync(at(path), text, "utf8");
    }
    for (const name of files) if (!taken.includes(name)) rmSync(at(`${OLD_RUNBOOKS}/${name}`));
    if (existsSync(at(OLD_RUNBOOKS)) && readdirSync(at(OLD_RUNBOOKS)).every((name) => name === ".gitkeep")) removeFolder(at(OLD_RUNBOOKS));
  }

  // An entry follows its runbook by name, so it also does when a run that stopped had moved the file
  // already, or when the project had deleted it on purpose.
  index.customizations = (index.customizations ?? []).map((path) => {
    const [, name] = rootRelative(String(path)).match(/^AIDOCS\/SKILL\/(SKILL_.+\.md)$/) ?? [];
    if (!name || taken.includes(name)) return path;
    const file = [OLD_RUNBOOKS, KEPT].map((folder) => at(`${folder}/${name}`)).find((each) => existsSync(each));
    return commandPath(name, file ? readFileSync(file, "utf8") : "");
  });
  delete index.skills;
  delete index.paths?.skills_router;
  delete index.paths?.skills_bodies;
  if (index.paths) index.paths.commands = `./${SKILLS}`;

  if (files.length === 0) return { applied: true, note: `the commands are in ${SKILLS} now` };
  const names = moved.map(({ path }) => `/${path.split("/").at(-2)}`);
  return {
    applied: true,
    note: [
      `each runbook is a command of its own now, in ${SKILLS}, with copies of the old files in ${KEPT}`,
      names.length > 0 && `The project's own are ${names.join(", ")}`,
      taken.length > 0 && `${taken.join(", ")} stayed in ${OLD_RUNBOOKS}, since a different command has the name`,
      pointing.length > 0 && `These files still name the old ones: ${pointing.join(", ")}`,
    ].filter(Boolean).join(". "),
  };
}
