// doctorIntegrity.mjs - doctor's structural arm: the files are in their places, the notes have their
// shape, the shared files are as they came, AGENTS.md says where the rules and the skills are, and
// .gitignore matches the privacy setting.

import { existsSync, readFileSync } from "node:fs";

import { hasPrivacyBlock } from "./gitignore.mjs";
import { checkShape } from "./notes.mjs";
import { fromRoot, isFile, notePath, ROOT, RULES, SKILLS } from "./paths.mjs";
import { changedHere } from "./shared.mjs";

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
  if (claude !== agents && !claude.includes("@AGENTS.md")) issues.push("CLAUDE.md doesn't load AGENTS.md, so Claude never sees it. Put @AGENTS.md on a line of its own there");
  if (laid && !agents.includes(RULES)) issues.push(`AGENTS.md doesn't say that the shared rules are in ${RULES}, so only Claude finds them. Say it there, and that any other AI reads them first`);
  if (!laid && agents.includes(RULES)) issues.push(`AGENTS.md sends an AI to ${RULES}, which isn't there. Take that part out, or copy the folder from 321_STD`);
  if (!agents.includes(SKILLS)) issues.push(`AGENTS.md doesn't say that the skills are folders in ${SKILLS}, so only Claude finds them. Say it there, and that any other AI opens the SKILL.md in one and follows it`);
  return issues;
}

function checkSharedFiles(index) {
  const changed = changedHere(ROOT, index);
  return changed.length === 0 ? [] : [`${changed.join(", ")} came from 321_STD and changed here, so the next update takes that away again. What only this project needs goes in a rule in .claude/rules or in a skill of its own`];
}

// A public project that doesn't gate its notes would commit them to an open repository, and without a
// .gitignore git takes secrets too.
function checkPrivacyLeak(index) {
  const ignore = read(".gitignore");
  if (ignore === null) return ["there's no .gitignore, so git would take secrets and scratch files too"];
  if (index.privacy === "public" && !hasPrivacyBlock(ignore)) return ["the project is public, and .gitignore doesn't keep the notes, the rules and WDDOCS off git. Run `node AIDOCS/tools/engine.mjs privacy --set public`"];
  return [];
}

// A private project with the public gate keeps its notes out of its own repository. Nothing leaks.
function checkPrivacyDrift(index) {
  return index.privacy !== "public" && hasPrivacyBlock(read(".gitignore") ?? "") ? ["the project is private, and .gitignore still keeps the notes off git. Run `node AIDOCS/tools/engine.mjs privacy --set private`"] : [];
}
