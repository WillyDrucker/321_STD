// mergeStatus.mjs - the merge punch list for customizations[] against the fetched upstream,
// backing the `merge-status` command: identical, diverged, both-absent, local-absent, or
// upstream-absent. --auto-drop-clean drops the two classes that put no file at risk, and the
// rest wait for judgment, since dropping one lets upgrade restore, delete, or overwrite a file.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { plural } from "./args.mjs";
import { requireFetchedEngine } from "./fetchEngine.mjs";
import { indexPath, repoRoot } from "./paths.mjs";

// A project data file carries the project's name where upstream ships PROJECTNAME, read the
// way the upgrade ops read it, so a customized DEV-AUDIT finds its upstream template.
function upstreamPathOf(source, rel, name) {
  const cut = rel.lastIndexOf("/") + 1;
  const templated = name ? `${rel.slice(0, cut)}${rel.slice(cut).split(name).join("PROJECTNAME")}` : rel;
  return [join(source, rel), join(source, templated)].find((p) => existsSync(p)) ?? join(source, rel);
}

function classify(index, source) {
  const root = repoRoot();
  const customizations = index.customizations || [];
  const identical = [], diverged = [], bothAbsent = [], localAbsent = [], upstreamAbsent = [];
  for (const rel of customizations) {
    const projectPath = join(root, rel);
    const upstreamPath = upstreamPathOf(source, rel, index.project_name);
    const projectExists = existsSync(projectPath);
    const upstreamExists = existsSync(upstreamPath);
    if (!projectExists && !upstreamExists) { bothAbsent.push(rel); continue; }
    if (!projectExists) { localAbsent.push(rel); continue; }
    if (!upstreamExists) { upstreamAbsent.push(rel); continue; }
    if (readFileSync(projectPath, "utf8") === readFileSync(upstreamPath, "utf8")) identical.push(rel);
    else diverged.push(rel);
  }
  return { identical, diverged, bothAbsent, localAbsent, upstreamAbsent, source, total: customizations.length };
}

export function cmdMergeStatus(index, args = []) {
  const source = requireFetchedEngine("merge-status");
  if ((index.customizations || []).length === 0) {
    console.log("merge-status: customizations[] is empty - nothing to merge.");
    return;
  }

  const result = classify(index, source);
  const { identical, diverged, bothAbsent, localAbsent, upstreamAbsent, total } = result;
  const autoDrop = args.includes("--auto-drop-clean");

  console.log(`merge-status: ${total} customizations[] ${plural(total, "entry", "entries")} against ${result.source}`);
  if (identical.length > 0) {
    console.log(`  identical (${identical.length}) - upstream matches local, safe to drop from customizations[]:`);
    for (const r of identical) console.log(`    - ${r}`);
  }
  if (diverged.length > 0) {
    console.log(`  diverged (${diverged.length}) - needs AI merge (preserve local intent + fold in upstream changes), then drop the entry if the merge result equals upstream:`);
    for (const r of diverged) console.log(`    - ${r}`);
  }
  if (bothAbsent.length > 0) {
    console.log(`  both-absent (${bothAbsent.length}) - no file in project or upstream, customization is a dead reference, safe to drop:`);
    for (const r of bothAbsent) console.log(`    - ${r}`);
  }
  if (localAbsent.length > 0) {
    console.log(`  local-absent (${localAbsent.length}) - upstream has the file, project does not. Dropping the customization would let the next upgrade restore it from upstream. Keep the entry if the local deletion was intentional, drop it if the file should come back:`);
    for (const r of localAbsent) console.log(`    - ${r}`);
  }
  if (upstreamAbsent.length > 0) {
    console.log(`  upstream-absent (${upstreamAbsent.length}) - project has the file, upstream does not. Check MANIFEST.json for a file_delete op covering each path. If covered: dropping the customization would let the next upgrade delete the local file - judge whether the local content is still worth keeping. If not covered: the file is a project-custom skill or doc mistakenly listed - drop the entry (project-custom files survive by absence):`);
    for (const r of upstreamAbsent) console.log(`    - ${r}`);
  }

  if (!autoDrop) return;

  const drops = new Set([...identical, ...bothAbsent]);
  if (drops.size === 0) {
    console.log("merge-status --auto-drop-clean: no clean entries to drop (all remaining need AI judgment: diverged, local-absent, or upstream-absent).");
    return;
  }
  const kept = (index.customizations || []).filter((rel) => !drops.has(rel));
  const updated = { ...index, customizations: kept };
  writeFileSync(indexPath(), `${JSON.stringify(updated, null, 2)}\n`, "utf8");
  console.log(`merge-status --auto-drop-clean: dropped ${drops.size} ${plural(drops.size, "entry", "entries")} from customizations[]:`);
  for (const r of identical) console.log(`    - ${r} (identical to upstream)`);
  for (const r of bothAbsent) console.log(`    - ${r} (both-absent)`);
  const remaining = diverged.length + localAbsent.length + upstreamAbsent.length;
  if (remaining > 0) console.log(`merge-status --auto-drop-clean: ${remaining} ${plural(remaining, "entry", "entries")} left for AI judgment (${diverged.length} diverged, ${localAbsent.length} local-absent, ${upstreamAbsent.length} upstream-absent).`);
}
