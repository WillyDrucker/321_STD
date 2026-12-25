// doctorIntegrity.mjs - doctor's structural arm: the registry resolves, the memory and session
// docs hold their shape, every [+] bullet has its EXTENDED sub-section, the skill bodies carry
// their frontmatter, AGENTS.md and the shared rules agree, the dispatch matches its bodies, the
// upgrade bookkeeping is well-formed, and .gitignore matches the privacy mode.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { hasPrivacyBlock } from "./gitignore.mjs";
import { bulletExtendedAnchor, findLifoSubsectionBounds, findSectionBounds } from "./markdown.mjs";
import { fromRoot, isFile, RULES, readRegisteredFile } from "./paths.mjs";
import { OLD_RULES } from "./retireAutoMemory.mjs";
import { reviewQueue } from "./review.mjs";
import { frontmatterField, registeredSkills } from "./syncSkills.mjs";
import { plural } from "./text.mjs";

const BIG6 = ["Overview", "Stack", "Architecture", "Environment", "Pipeline", "Conventions"];

// Errors fail the run (the structure is wrong), warnings do not (drift the project survives).
export function runIntegrityChecks(index) {
  return {
    errors: {
      "Registry":             checkRegistry(index),
      "Memory shape":         checkMemoryShape(index),
      "Session shape":        checkSessionShape(index),
      "Skill bodies":         checkSkillBodies(index),
      "Orphan pairs":         checkOrphans(index),
      "Privacy gate":         checkPrivacyLeak(index),
      "Upgrade schema":       checkUpgradeSchema(index),
    },
    warns: {
      "Privacy drift":        checkPrivacyDrift(index),
      "Skill dispatch":       checkDispatch(index),
      "Customizations":       checkCustomizedFiles(index),
      "Rules":                checkRules(index),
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

// Every registered path and file resolves, every size key names a file key, and every dispatch
// body exists.
function checkRegistry(index) {
  const issues = [];
  for (const [k, p] of Object.entries(index.paths || {})) {
    if (!existsSync(fromRoot(p))) issues.push(`path "${k}" -> ${p} does not exist`);
  }
  for (const [k, p] of Object.entries(index.files || {})) {
    const abs = fromRoot(p);
    if (!existsSync(abs)) issues.push(`file "${k}" -> ${p} does not exist`);
    else if (!isFile(abs)) issues.push(`file "${k}" -> ${p} is not a regular file`);
  }
  const fileKeys = new Set(Object.keys(index.files || {}));
  for (const k of Object.keys(index.sizes || {})) if (!fileKeys.has(k)) issues.push(`size key "${k}" has no matching file`);
  for (const [k, s] of Object.entries(index.skills?.dispatch || {})) {
    if (!s.body) issues.push(`dispatch "${k}" has no body path`);
    else if (!existsSync(fromRoot(s.body))) issues.push(`dispatch "${k}" body -> ${s.body} does not exist`);
  }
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

// Each body carries a frontmatter name and description (the router shows the description) and
// a Purpose line.
function checkSkillBodies(index) {
  const issues = [];
  const bodiesRel = index.paths?.skills_bodies;
  if (!bodiesRel || !existsSync(fromRoot(bodiesRel))) return issues;
  const dir = fromRoot(bodiesRel);
  for (const f of readdirSync(dir).filter((n) => /^SKILL_.+\.md$/.test(n))) {
    const content = readFileSync(join(dir, f), "utf8");
    if (!/^---\r?\n[\s\S]*?\r?\n---/.test(content)) { issues.push(`${f}: missing frontmatter block`); continue; }
    if (!frontmatterField(content, "name")) issues.push(`${f}: frontmatter missing name`);
    if (!frontmatterField(content, "description")) issues.push(`${f}: frontmatter missing description (sync-skills reads it into the router)`);
    needPurpose(content, f, issues);
  }
  return issues;
}

// Claude finds the shared rules by itself, and AGENTS.md is how any other AI does, so the folder and
// that line go together. A project from before 0.2 also has to let go of what described its old
// rules. Its own engine only learns that step from the first sync, and a second one takes it.
const OLD_RULE_LINK = /\]\(((?:feedback|reference|project|user)_[\w-]+\.md)\)/g;
function checkRules(index) {
  if (index.auto_memory !== undefined) return ["the rules from before 0.2 are still in place. Run /321 -UpdateSync once more, which swaps them for today's"];
  const issues = [];
  const agentsMd = index.paths?.agents_md ? fromRoot(index.paths.agents_md) : "";
  const agents = isFile(agentsMd) ? readFileSync(agentsMd, "utf8") : "";
  const laid = existsSync(fromRoot(RULES));
  if (laid && !agents.includes(RULES)) issues.push(`AGENTS.md doesn't say that the shared rules are in ${RULES}, so only Claude finds them. Say it there, and that any other AI reads them first and that AGENTS.md wins where the two differ`);
  if (!laid && agents.includes(RULES)) issues.push(`AGENTS.md sends an AI to ${RULES}, which isn't there. Take that part out, or copy the folder from 321_STD`);
  const deadLink = [...agents.matchAll(OLD_RULE_LINK)].some(([, file]) => !existsSync(fromRoot(file)));
  if (deadLink || agents.includes(OLD_RULES)) issues.push("AGENTS.md still points at the rules from before 0.2, which are gone. Take that part out");
  const old = existsSync(fromRoot(OLD_RULES)) ? readdirSync(fromRoot(OLD_RULES)).filter((f) => f.endsWith(".md") && f !== "MEMORY.md").length : 0;
  if (old > 0) issues.push(`${old} ${plural(old, "note", "notes")} of the project's own ${plural(old, "sits", "sit")} in ${OLD_RULES}, where nothing reads ${plural(old, "it", "them")} any more. Move what still counts into MEMORY, or into a rule in .claude/rules, then delete the folder`);
  return issues;
}

// The dispatch is a copy of what the skill bodies say, rebuilt by sync-skills and by upgrade,
// and nothing else says when a body changed. FRICTION: the template's own dispatch once
// drifted from its bodies and nothing caught it.
function checkDispatch(index) {
  const issues = [];
  const registered = index.skills?.dispatch || {};
  for (const [key, live] of Object.entries(registeredSkills(index)?.dispatch || {})) {
    const entry = registered[key];
    if (!entry) { issues.push(`${live.body} is not registered. Run \`engine.mjs sync-skills\` to register it.`); continue; }
    const drifted = entry.flag !== live.flag ? "flag" : (entry.description || "") !== live.description ? "description" : null;
    if (drifted) issues.push(`dispatch "${key}" ${drifted} has drifted from its skill body. Run \`engine.mjs sync-skills\` to regenerate.`);
  }
  return issues;
}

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
