// integrity.mjs - doctor's check of the project's parts: the files are in their places, the notes have
// their shape, the shared files are as they came, CLAUDE.md loads AGENTS.md, which says where the rules
// and the skills are, and .gitignore matches the privacy setting.

import { existsSync, readFileSync } from "node:fs";

import { needsLock } from "./lock.mjs";
import { checkShape } from "./notes.mjs";
import { fromRoot, GATE, isFile, notePath, REGISTRY, ROOT, RULES, SKILLS } from "./paths.mjs";
import { changedHere } from "./shared.mjs";

const INSTALL = "npx --yes --allow-git=root github:WillyDrucker/321_STD";

// Errors fail the run (the structure is wrong), warnings don't (the project works all the same).
export const runIntegrityChecks = (index) => ({
  errors: {
    "Files": checkFiles(index),
    "Notes": checkShape(index),
    "Privacy gate": checkPrivacyLeak(index),
  },
  warns: {
    "Setup": checkSetup(index),
    "Rules and skills": checkRulesAndSkills(),
    "Shared files": checkSharedFiles(index),
    "Privacy drift": checkPrivacyDrift(index),
  },
});

const read = (rel) => (isFile(fromRoot(rel)) ? readFileSync(fromRoot(rel), "utf8") : null);

// The push and audit files, which two skills open by name, and the files the registry lists for the
// project's own skills.
function checkFiles(index) {
  const named = ["AUTO-PUSH", "DEV-AUDIT"].map((name) => notePath(index, name));
  const listed = Object.values(index.files ?? {}).map((rel) => rel.replace(/^\.\//, ""));
  return [...named, ...listed].filter((rel) => !isFile(fromRoot(rel))).map((rel) => `there's no file at ${rel}`);
}

function checkSetup(index) {
  const guide = notePath(index, "SETUP");
  return isFile(fromRoot(guide)) ? [`the setup isn't finished. Follow ${guide} to its end`] : [];
}

// Claude finds the shared rules and the skills by itself, and AGENTS.md is how any other AI does. Claude
// reads CLAUDE.md in its place, so that one has to load it.
function checkRulesAndSkills() {
  const [agents, claude] = [read("AGENTS.md") ?? "", read("CLAUDE.md") ?? ""];
  const laid = existsSync(fromRoot(RULES));
  const issues = [];
  if (claude !== agents && !claude.includes("@AGENTS.md")) issues.push("there's no CLAUDE.md that loads AGENTS.md, so Claude may never see it. Put @AGENTS.md on a line of its own in one");
  if (laid && !agents.includes(RULES)) issues.push(`AGENTS.md doesn't say that the shared rules are in ${RULES}, so only Claude finds them. Say it there, and that any other AI reads them first`);
  if (!laid && agents.includes(RULES)) issues.push(`AGENTS.md sends an AI to ${RULES}, which isn't there. Have it name only .claude/rules, or copy the folder from 321_STD`);
  if (!agents.includes(SKILLS)) issues.push(`AGENTS.md doesn't say that the skills are folders in ${SKILLS}, so only Claude finds them. Say it there, and that any other AI opens the SKILL.md in one and follows it`);
  return issues;
}

function checkSharedFiles(index) {
  const changed = changedHere(ROOT, index);
  return changed.length === 0 ? [] : [`${changed.join(", ")} came from 321_STD and changed here, so the next update takes that away again. What only this project needs goes in a rule in .claude/rules or in a skill of its own`];
}

// Everything here goes by the setting. A public project that doesn't gate its notes would commit them to an
// open repository, one that's local has to be locked, and without a .gitignore git takes secrets too.
function checkPrivacyLeak(index) {
  if (!["public", "private", "local"].includes(index.privacy)) return [`${REGISTRY} has to say whether the project is public, private or local. Run \`${INSTALL}\` with --public, --private or --local`];
  const ignore = read(".gitignore");
  if (!ignore?.trim()) return [`.gitignore is missing or empty, so git would take secrets and scratch files too. Run \`${INSTALL} --${index.privacy}\``];
  if (index.privacy === "public" && !ignore.includes(GATE)) return [`the project is public, and .gitignore doesn't keep the notes, the rules and WDDOCS off git. Run \`${INSTALL} --public\``];
  if (needsLock(index, ROOT)) return [`the project never leaves this PC, and git would push it. Run \`${INSTALL} --local\``];
  return [];
}

// Any other with the public gate keeps its notes out of its own repository. Nothing leaks.
function checkPrivacyDrift(index) {
  return index.privacy !== "public" && read(".gitignore")?.includes(GATE) ? [`the project is ${index.privacy}, and .gitignore still keeps the notes off git. Run \`${INSTALL} --${index.privacy}\``] : [];
}
