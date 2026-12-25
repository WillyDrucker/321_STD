// doctorIntegrity.mjs - doctor's structural arm: the registry resolves, the memory and session
// docs hold their shape, every [+] bullet has its EXTENDED sub-section, AGENTS.md says where the rules
// and the commands are, nothing is left of an older version, the upgrade bookkeeping is well-formed,
// and .gitignore matches the privacy mode.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { hasPrivacyBlock } from "./gitignore.mjs";
import { bulletExtendedAnchor, findLifoSubsectionBounds, findSectionBounds } from "./markdown.mjs";
import { OLD_RUNBOOKS } from "./moveRunbooks.mjs";
import { fromRoot, isFile, RULES, readRegisteredFile, SKILLS } from "./paths.mjs";
import { OLD_RULES } from "./retireAutoMemory.mjs";
import { reviewQueue } from "./review.mjs";
import { plural } from "./text.mjs";

const BIG6 = ["Overview", "Stack", "Architecture", "Environment", "Pipeline", "Conventions"];

// Errors fail the run (the structure is wrong), warnings do not (drift the project survives).
export function runIntegrityChecks(index) {
  return {
    errors: {
      "Registry":             checkRegistry(index),
      "Memory shape":         checkMemoryShape(index),
      "Session shape":        checkSessionShape(index),
      "Orphan pairs":         checkOrphans(index),
      "Privacy gate":         checkPrivacyLeak(index),
      "Upgrade schema":       checkUpgradeSchema(index),
    },
    warns: {
      "Privacy drift":        checkPrivacyDrift(index),
      "Customizations":       checkCustomizedFiles(index),
      "Rules and commands":   checkRulesAndCommands(index),
      "Review queue":         reviewQueue(index),
    },
  };
}

// What an update has to leave whole: both files' shape and every [+] pair. mark refuses on these.
export const checkNotes = (index) => [...checkMemoryShape(index), ...checkSessionShape(index), ...checkOrphans(index)];

// Bold or plain, since a document's author picks how it looks.
function needPurpose(content, label, issues) {
  if (!/^(\*\*)?Purpose:/m.test(content)) issues.push(`${label}: missing its Purpose line`);
}

// Looked up the way every command finds a section, so a heading with extra words is named here.
function needSection(content, label, heading, issues) {
  if (!findSectionBounds(content.split(/\r?\n/), heading)) issues.push(`${label}: missing ## ${heading}`);
}

// Every registered path and file resolves, and every size key names a file key. TEMP is off git, so a
// fresh clone has none until something needs it.
function checkRegistry(index) {
  const issues = [];
  for (const [k, p] of Object.entries(index.paths || {})) {
    if (k !== "temp" && !existsSync(fromRoot(p))) issues.push(`path "${k}" -> ${p} does not exist`);
  }
  for (const [k, p] of Object.entries(index.files || {})) {
    const abs = fromRoot(p);
    if (!existsSync(abs)) issues.push(`file "${k}" -> ${p} does not exist`);
    else if (!isFile(abs)) issues.push(`file "${k}" -> ${p} is not a regular file`);
  }
  const fileKeys = new Set(Object.keys(index.files || {}));
  for (const k of Object.keys(index.sizes || {})) if (!fileKeys.has(k)) issues.push(`size key "${k}" has no matching file`);
  return issues;
}

function checkMemoryShape(index) {
  const issues = [];
  const mem = readRegisteredFile(index, "updatememory.memory");
  if (mem === null) { issues.push("updatememory.memory not found"); }
  else {
    needPurpose(mem, "MEMORY", issues);
    for (const s of BIG6) if (!mem.includes(`## ${s}`)) issues.push(`MEMORY: missing Big-6 section "## ${s}"`);
    if (!mem.includes("\n---")) issues.push("MEMORY: missing --- divider");
    needSection(mem, "MEMORY", "LIFO", issues);
  }
  const ext = readRegisteredFile(index, "updatememory.memory_extended");
  if (ext === null) issues.push("updatememory.memory_extended not found");
  else { needPurpose(ext, "MEMORY_EXTENDED", issues); needSection(ext, "MEMORY_EXTENDED", "LIFO", issues); }
  return issues;
}

function checkSessionShape(index) {
  const issues = [];
  const ses = readRegisteredFile(index, "updatesession.session");
  if (ses === null) { issues.push("updatesession.session not found"); }
  else {
    needPurpose(ses, "SESSION", issues);
    needSection(ses, "SESSION", "Current State", issues);
    if (!ses.includes("\n---")) issues.push("SESSION: missing --- divider");
    needSection(ses, "SESSION", "LIFO", issues);
  }
  const ext = readRegisteredFile(index, "updatesession.session_extended");
  if (ext === null) issues.push("updatesession.session_extended not found");
  else { needPurpose(ext, "SESSION_EXTENDED", issues); needSection(ext, "SESSION_EXTENDED", "LIFO", issues); }
  return issues;
}

// Claude finds the shared rules and the commands by itself, and AGENTS.md is how any other AI does. A
// project from an older version also has to let go of its old rules and runbooks. Its own engine only
// learns those steps from the first sync, and a second one takes them.
const OLD_RULE_LINK = /\]\(((?:feedback|reference|project|user)_[\w-]+\.md)\)/g;
function checkRulesAndCommands(index) {
  if (index.auto_memory !== undefined || index.skills !== undefined) return ["the update of 321_STD is only half done, with the old rules or runbooks still in place. Run `node AIDOCS/tools/engine.mjs fetch-engine`, then `node AIDOCS/tools/engine.mjs upgrade`"];
  const issues = [];
  const agentsMd = index.paths?.agents_md ? fromRoot(index.paths.agents_md) : "";
  const agents = isFile(agentsMd) ? readFileSync(agentsMd, "utf8") : "";
  const laid = existsSync(fromRoot(RULES));
  if (laid && !agents.includes(RULES)) issues.push(`AGENTS.md doesn't say that the shared rules are in ${RULES}, so only Claude finds them. Say it there, and that any other AI reads them first and that AGENTS.md wins where the two differ`);
  if (!laid && agents.includes(RULES)) issues.push(`AGENTS.md sends an AI to ${RULES}, which isn't there. Take that part out, or copy the folder from 321_STD`);
  if (!agents.includes(SKILLS)) issues.push(`AGENTS.md doesn't say that the commands are folders in ${SKILLS}, so only Claude finds them. Say it there, and that any other AI opens the SKILL.md in one and follows it`);
  const deadLink = [...agents.matchAll(OLD_RULE_LINK)].some(([, file]) => !existsSync(fromRoot(file)));
  if (deadLink || agents.includes(OLD_RULES)) issues.push("AGENTS.md still points at the rules from before 0.2, which are gone. Take that part out");
  const notes = leftIn(OLD_RULES);
  if (notes.length > 0) issues.push(`${notes.length} ${plural(notes.length, "note", "notes")} of the project's own ${plural(notes.length, "sits", "sit")} in ${OLD_RULES}, where nothing reads ${plural(notes.length, "it", "them")} any more. Move what still counts into MEMORY, or into a rule in .claude/rules, then delete the folder`);
  const runbooks = leftIn(OLD_RUNBOOKS);
  if (runbooks.length > 0) issues.push(`${OLD_RUNBOOKS} still holds ${runbooks.join(", ")}, where nothing finds ${plural(runbooks.length, "it", "them")} any more. Make a runbook a folder in ${SKILLS}, move anything else you still need, then delete the folder`);
  return issues;
}

// What's left in a folder that's no longer used, without its index.
const leftIn = (folder) => (existsSync(fromRoot(folder)) ? readdirSync(fromRoot(folder)).filter((f) => ![".gitkeep", "MEMORY.md"].includes(f)) : []);

// Every [+] bullet in a main file pairs with a ### sub-section in its EXTENDED.
function checkOrphans(index) {
  const issues = [];
  for (const key of Object.keys(index.files || {})) {
    if (!index.files[`${key}_extended`]) continue;
    const main = readRegisteredFile(index, key);
    const entries = readRegisteredFile(index, `${key}_extended`)?.split("\n");
    if (main === null || !entries) continue;
    for (const anchor of main.split("\n").map(bulletExtendedAnchor).filter(Boolean)) {
      if (!findLifoSubsectionBounds(entries, anchor)) issues.push(`${key}: the [+] bullet "${anchor}" has no ### entry in its EXTENDED file`);
    }
  }
  return issues;
}

// A public project that does not gate its own knowledge would commit it to an open repository,
// and a missing .gitignore tracks secrets in any mode. "full" (the template) is hand-maintained
// and an unset mode is a legacy project, so both skip.
function checkPrivacyLeak(index) {
  const mode = index.privacy;
  if (!mode || mode === "full") return [];
  const giAbs = fromRoot("./.gitignore");
  if (!existsSync(giAbs)) return ["privacy is set but .gitignore is missing - secrets and project knowledge would be tracked"];
  if (mode === "public" && !hasPrivacyBlock(readFileSync(giAbs, "utf8"))) {
    return ['privacy is "public" but .gitignore has no public gate - the notes, the rules, WDDOCS and the archives would be tracked (run privacy --set public)'];
  }
  return [];
}

// A private project still carrying the public gate keeps its own knowledge local. Nothing
// leaks, so it warns.
function checkPrivacyDrift(index) {
  if (index.privacy !== "private") return [];
  const giAbs = fromRoot("./.gitignore");
  if (existsSync(giAbs) && hasPrivacyBlock(readFileSync(giAbs, "utf8"))) {
    return ['privacy is "private" but .gitignore still carries the public gate (run privacy --set private)'];
  }
  return [];
}

// The journal is a list of unique op names and customizations[] a list of paths. Both are
// optional, since a project laid before upgrades existed carries neither.
function checkUpgradeSchema(index) {
  const issues = [];
  const applied = index.engine?.operations_applied;
  if (applied !== undefined) {
    if (!Array.isArray(applied)) issues.push("engine.operations_applied is not an array");
    else {
      const seen = new Set();
      for (const name of applied) {
        if (typeof name !== "string") { issues.push(`engine.operations_applied has a non-string entry: ${JSON.stringify(name)}`); continue; }
        if (seen.has(name)) issues.push(`engine.operations_applied has duplicate operation "${name}"`);
        seen.add(name);
      }
    }
  }
  const custom = index.customizations;
  if (custom !== undefined && !Array.isArray(custom)) issues.push("customizations is not an array");
  else for (const path of custom || []) if (typeof path !== "string") issues.push(`customizations has a non-string entry: ${JSON.stringify(path)}`);
  return issues;
}

// A customizations[] entry for a missing file is a deliberate deletion (merge-status calls it
// local-absent and keeps it) or a stale entry, so it warns. FRICTION: as an error it failed
// the release lane for a state -UpdateSync sanctions.
function checkCustomizedFiles(index) {
  if (!Array.isArray(index.customizations)) return [];
  return index.customizations.filter((p) => typeof p === "string" && !existsSync(fromRoot(p)))
    .map((p) => `customizations entry "${p}" names a missing file - keep it for a deliberate deletion, drop it if stale`);
}
