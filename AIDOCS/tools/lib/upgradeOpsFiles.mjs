// upgradeOpsFiles.mjs - the manifest ops that change the project tree: skill_delete,
// skill_rename, file_add_template, file_delete, automemory_add, and section_text_diff. Every
// target is held to the project root, and a customizations[] path defers a destructive op,
// which keeps it out of the journal so the run after the opt-out is dropped applies it.

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join } from "node:path";

import { overwriteSection } from "./mutators.mjs";
import { AUTOMEMORY_SEED, autoMemoryRuntime, autoMemorySeed, customizedPaths, isContained } from "./paths.mjs";

// A manifest path resolved against the root, refused when it is absolute or escapes through
// `..` or a link, so a typo or a hostile manifest cannot write outside the project.
function resolveContained(opName, root, relPath) {
  if (typeof relPath !== "string" || relPath === "") {
    throw new Error(`${opName}: relative path is required (got ${JSON.stringify(relPath)})`);
  }
  if (isAbsolute(relPath)) {
    throw new Error(`${opName}: "${relPath}" must be project-relative, not absolute`);
  }
  const target = join(root, relPath);
  if (!isContained(root, target)) {
    throw new Error(`${opName}: "${relPath}" escapes the project root`);
  }
  return target;
}

// A skill op names a bare SKILL_*.md basename, never a path, so it cannot reach outside
// AIDOCS/SKILL.
function requireSkillBasename(opName, field, value) {
  if (!value || value !== basename(value) || !/^SKILL_.+\.md$/.test(value)) {
    throw new Error(`${opName}: "${field}" must be a bare SKILL_*.md basename (got ${JSON.stringify(value)})`);
  }
}

export function applySkillDelete(op, index, _source, root, dryRun) {
  requireSkillBasename("skill_delete", "file", op.file);
  const relPath = `AIDOCS/SKILL/${op.file}`;
  if (customizedPaths(index).has(relPath)) {
    return { applied: false, deferred: true, note: `${op.file} deferred (customizations[]) - remove from customizations[] to apply` };
  }
  const target = join(root, "AIDOCS", "SKILL", op.file);
  if (!existsSync(target)) return { applied: false, note: `${op.file} already absent` };
  if (!dryRun) rmSync(target, { force: true });
  return { applied: true, note: `removed ${relPath}` };
}

export function applySkillRename(op, index, _source, root, dryRun) {
  // The rename deletes the old body, and the copy lands the new one. A customized old body is
  // kept, so both coexist until the entry is dropped and the sync re-runs.
  requireSkillBasename("skill_rename", "from", op.from);
  requireSkillBasename("skill_rename", "to", op.to);
  const oldRel = `AIDOCS/SKILL/${op.from}`;
  if (customizedPaths(index).has(oldRel)) {
    return { applied: false, deferred: true, note: `${op.from} deferred (customizations[]) - remove from customizations[] to apply (new ${op.to} still arrives via copy)` };
  }
  const oldTarget = join(root, "AIDOCS", "SKILL", op.from);
  if (!existsSync(oldTarget)) {
    return { applied: false, note: `${op.from} already absent (new ${op.to} arrives via copy)` };
  }
  if (!dryRun) rmSync(oldTarget, { force: true });
  return { applied: true, note: `removed ${oldRel} (new ${op.to} arrives via copy)` };
}

export function applyFileAddTemplate(op, index, _source, root, dryRun) {
  // The path and the body carry PROJECTNAME, so one op serves every project, and containment
  // runs on the substituted path so a `../` cannot hide inside the name.
  const name = index.project_name || "PROJECTNAME";
  const file = (op.file || "").replace(/PROJECTNAME/g, name);
  const target = resolveContained("file_add_template", root, file);
  if (existsSync(target)) {
    return { applied: false, note: `${file} already present, preserved` };
  }
  if (!dryRun) {
    const body = (op.body || "").replace(/PROJECTNAME/g, name);
    const dir = dirname(target);
    if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
    writeFileSync(target, body, "utf8");
  }
  return { applied: true, note: `wrote ${file}` };
}

// A file upstream dropped. The copy only writes what the source carries, so a removed file
// lingers downstream until this op runs. A customized path is the user's, so it defers.
export function applyFileDelete(op, index, _source, root, dryRun) {
  if (customizedPaths(index).has(op.file)) {
    return { applied: false, deferred: true, note: `${op.file} deferred (customizations[]) - remove from customizations[] to apply` };
  }
  const target = resolveContained("file_delete", root, op.file);
  if (!existsSync(target)) return { applied: false, note: `${op.file} already absent` };
  if (!dryRun) rmSync(target, { force: true });
  return { applied: true, note: `removed ${op.file}` };
}

export function applyAutoMemoryAdd(op, index, source, root, dryRun) {
  // A basename, never a path or an empty value, which would write outside the seed or
  // journal a no-op as applied.
  if (!op.file || op.file !== basename(op.file)) {
    throw new Error(`automemory_add: "${op.file}" must be a non-empty basename, not a path`);
  }
  const seedDir = autoMemorySeed(index);
  const target = resolveContained("automemory_add", root, join(seedDir, op.file));
  const sourceFile = join(source, AUTOMEMORY_SEED, op.file);
  if (!existsSync(sourceFile)) throw new Error(`source seed missing ${op.file}`);

  // The seed and the runtime are judged apart, so a seed already written never stops the
  // runtime from catching up.
  const seedMissing = !existsSync(target);
  const externalAbs = autoMemoryRuntime(index);
  const externalFile = externalAbs ? join(externalAbs, op.file) : null;
  const externalMissing = externalFile != null && !existsSync(externalFile);

  if (!seedMissing && !externalMissing) {
    return { applied: false, note: `${op.file} already in seed${externalAbs ? " and external runtime" : ""}` };
  }

  if (!dryRun) {
    if (seedMissing) {
      const dir = dirname(target);
      if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
      cpSync(sourceFile, target);
    }
    if (externalMissing) {
      mkdirSync(externalAbs, { recursive: true });
      cpSync(sourceFile, externalFile);
    }
  }
  const parts = [];
  if (seedMissing) parts.push("seed");
  if (externalMissing) parts.push("external runtime");
  return { applied: true, note: `seeded automemory/${op.file} (${parts.join(" + ")})` };
}

// One canonical section of a project data file replaced, the path carrying PROJECTNAME as
// file_add_template's does. A missing file or heading defers, so the op waits for its target,
// and the prior body lands in the pre-upgrade snapshot, which never covers a data file.
export function applySectionTextDiff(op, index, _source, root, dryRun) {
  const name = index.project_name || "PROJECTNAME";
  const file = (op.file || "").replace(/PROJECTNAME/g, name);
  const target = resolveContained("section_text_diff", root, file);
  if (!existsSync(target)) return { applied: false, deferred: true, note: `${file} absent - the op waits until the file exists (init lays it)` };
  if (customizedPaths(index).has(file)) {
    return { applied: false, deferred: true, note: `${file} deferred (customizations[]) - section preserved, remove from customizations[] to apply` };
  }
  const content = readFileSync(target, "utf8");
  let updated;
  try {
    updated = overwriteSection(content, op.section, (op.body || "").replace(/PROJECTNAME/g, name));
  } catch {
    return { applied: false, deferred: true, note: `section "${op.section}" not found in ${file} - the op waits until the heading exists, or list the file in customizations[] to opt out` };
  }
  if (updated === content) return { applied: false, note: `"${op.section}" in ${file} already matches` };
  if (!dryRun) {
    try {
      const snapshot = join(root, "TEMP", "engine-backup-pre-upgrade", file);
      mkdirSync(dirname(snapshot), { recursive: true });
      cpSync(target, snapshot);
    } catch { /* best-effort */ }
    writeFileSync(target, updated, "utf8");
  }
  return { applied: true, note: `replaced "${op.section}" in ${file}` };
}
