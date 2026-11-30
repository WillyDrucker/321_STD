// doctorIntegrity.mjs - doctor's structural arm: the registry resolves, the memory and session
// docs hold their shape, every [+] bullet has its EXTENDED sub-section, the skill bodies carry
// their frontmatter, the auto-memory pointers and the dispatch match their sources, the upgrade
// bookkeeping is well-formed, and .gitignore matches the privacy mode.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { hasPrivacyBlock } from "./gitignore.mjs";
import { findOrphanBullets } from "./mutatorsExtended.mjs";
import { autoMemoryRuntime, autoMemorySeed, fromRoot, isFile, PROFILE_FILE, RULE_FILE, readRegisteredFile } from "./paths.mjs";
import { reviewQueue } from "./review.mjs";
import { autoMemoryDrift } from "./syncAutoMemory.mjs";
import { frontmatterField, registeredSkills } from "./syncSkills.mjs";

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
      "Auto-memory pointers": checkAutoMemory(index),
      "Auto-memory index":    checkAutoMemoryIndex(index),
      "Privacy gate":         checkPrivacyLeak(index),
      "Upgrade schema":       checkUpgradeSchema(index),
    },
    warns: {
      "Privacy drift":        checkPrivacyDrift(index),
      "Skill dispatch":       checkDispatch(index),
      "Customizations":       checkCustomizedFiles(index),
      "Auto-memory sync":     autoMemoryDrift(index),
      "Review queue":         reviewQueue(index),
    },
  };
}

function needPurpose(content, label, issues) {
  if (!/^\*\*Purpose:\*\*/m.test(content)) issues.push(`${label}: missing **Purpose:** callout`);
}

// Code lives in the source, never in EXTENDED. The staging gate blocks a fence, and this
// catches one a direct-edit reconcile let through.
function needNoFence(content, label, issues) {
  if (/^\s*```/m.test(content)) issues.push(`${label}: contains a fenced code block (code lives in source - summarize the takeaway to prose)`);
}

// Every registered path and file resolves, the seed exists, every bucket and size key names a
// file key, and every dispatch body exists.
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
  const seed = index.auto_memory?.seed;
  if (seed && !existsSync(fromRoot(seed))) issues.push(`auto_memory seed -> ${seed} does not exist`);
  const fileKeys = new Set(Object.keys(index.files || {}));
  for (const k of Object.keys(index.buckets || {})) if (!fileKeys.has(k)) issues.push(`bucket key "${k}" has no matching file`);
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
    if (!mem.includes("## LIFO")) issues.push("MEMORY: missing ## LIFO");
  }
  const ext = readRegisteredFile(index, "updatememory.memory_extended");
  if (ext === null) issues.push("updatememory.memory_extended not found");
  else { needPurpose(ext, "MEMORY_EXTENDED", issues); if (!ext.includes("## LIFO")) issues.push("MEMORY_EXTENDED: missing ## LIFO"); needNoFence(ext, "MEMORY_EXTENDED", issues); }
  return issues;
}

function checkSessionShape(index) {
  const issues = [];
  const ses = readRegisteredFile(index, "updatesession.session");
  if (ses === null) { issues.push("updatesession.session not found"); }
  else {
    needPurpose(ses, "SESSION", issues);
    if (!ses.includes("## Current State")) issues.push("SESSION: missing ## Current State");
    if (!ses.includes("\n---")) issues.push("SESSION: missing --- divider");
    if (!ses.includes("## LIFO")) issues.push("SESSION: missing ## LIFO");
  }
  const ext = readRegisteredFile(index, "updatesession.session_extended");
  if (ext === null) issues.push("updatesession.session_extended not found");
  else { needPurpose(ext, "SESSION_EXTENDED", issues); if (!ext.includes("## LIFO")) issues.push("SESSION_EXTENDED: missing ## LIFO"); needNoFence(ext, "SESSION_EXTENDED", issues); }
  return issues;
}

// Each body carries a frontmatter name and description (the router shows the description) and
// a Purpose callout. A plural AIDOCS/SKILLS/ is a pre-321 skill set the migration has not
// brought into AIDOCS/SKILL/ yet.
function checkSkillBodies(index) {
  const issues = [];
  if (existsSync(fromRoot("./AIDOCS/SKILLS"))) issues.push("legacy AIDOCS/SKILLS/ (plural) present - migrate it into AIDOCS/SKILL/");
  const bodiesRel = index.paths?.skills_bodies;
  if (!bodiesRel || !existsSync(fromRoot(bodiesRel))) return issues;
  const dir = fromRoot(bodiesRel);
  for (const f of readdirSync(dir).filter((n) => /^SKILL_.+\.md$/.test(n))) {
    const content = readFileSync(join(dir, f), "utf8");
    if (!/^---\r?\n[\s\S]*?\r?\n---/.test(content)) { issues.push(`${f}: missing frontmatter block`); continue; }
    if (!frontmatterField(content, "name")) issues.push(`${f}: frontmatter missing name`);
    if (!frontmatterField(content, "description")) issues.push(`${f}: frontmatter missing description (sync-skills reads it into the router)`);
    if (!/^\*\*Purpose:\*\*/m.test(content)) issues.push(`${f}: missing **Purpose:** callout`);
  }
  return issues;
}

// Every AGENTS.md link to a seed rule resolves, since a dangling link is always a bug. The
// full mirror, every rule linked from AGENTS.md for a model that cannot load Claude's memory,
// is opt-in through auto_memory.agents_mirror. FRICTION: on by default it failed once per
// rule on every run, and a check that is always red trains everyone to skim the doctor.
function checkAutoMemory(index) {
  const issues = [];
  const agentsRel = index.paths?.agents_md;
  if (!agentsRel) return issues;
  const agentsAbs = fromRoot(agentsRel);
  const dirAbs = fromRoot(autoMemorySeed(index));
  if (!existsSync(agentsAbs) || !existsSync(dirAbs)) return issues;
  const seedFile = (f) => RULE_FILE.test(f) || PROFILE_FILE.test(f);
  const linked = [...readFileSync(agentsAbs, "utf8").matchAll(/\]\(([^)/]+\.md)\)/g)].map((m) => m[1]).filter(seedFile);
  const onDisk = readdirSync(dirAbs).filter(seedFile);
  for (const l of linked) if (!onDisk.includes(l)) issues.push(`AGENTS auto-memory link "${l}" has no rule file`);
  if (index.auto_memory?.agents_mirror !== true) return issues;
  for (const f of onDisk) if (!linked.includes(f)) issues.push(`auto-memory "${f}" has no AGENTS pointer`);
  return issues;
}

// The rule index (MEMORY.md in the seed, and in the runtime when the registry can reach
// it) is a pointer list, and a pointer to a missing file is always a bug. FRICTION: the
// index reconcile once carried upstream's placeholder-profile line into a project that
// had renamed the profile, and nothing read the index to notice.
function checkAutoMemoryIndex(index) {
  const issues = [];
  const homes = [["seed", fromRoot(autoMemorySeed(index))]];
  const runtimeDir = autoMemoryRuntime(index);
  if (runtimeDir) homes.push(["runtime", runtimeDir]);
  for (const [label, dir] of homes) {
    const md = join(dir, "MEMORY.md");
    if (!existsSync(md)) continue;
    for (const line of readFileSync(md, "utf8").split(/\r?\n/)) {
      const hit = line.match(/\]\(([^)]+\.md)\)/);
      if (!hit) continue;
      const target = hit[1].replace(/^\.\//, "");
      if (!existsSync(join(dir, target))) issues.push(`${label} rule index points at "${target}", which is not there`);
    }
  }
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

// Every [+] bullet in a main file pairs with a ### sub-section in its EXTENDED. commit holds
// staged writes to this, and doctor holds a direct-edit reconcile to it.
function checkOrphans(index) {
  const issues = [];
  for (const key of Object.keys(index.files || {})) {
    if (!index.files[`${key}_extended`]) continue;
    const main = readRegisteredFile(index, key);
    const ext = readRegisteredFile(index, `${key}_extended`);
    if (main === null || ext === null) continue;
    for (const e of findOrphanBullets(main, ext)) issues.push(`${key}: ${e}`);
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
    return ['privacy is "public" but .gitignore has no public gate - memory / auto-memory / WDDOCS / pruned archives would be tracked (run privacy --set public)'];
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
