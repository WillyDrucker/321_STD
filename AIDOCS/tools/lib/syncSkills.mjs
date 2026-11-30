// syncSkills.mjs - registers the skill bodies, backing the `sync-skills` command: it rebuilds
// skills.dispatch in the registry from the SKILL_*.md files on disk, so adding a skill is
// placing its body and running the command, never a hand edit. upgrade runs the same rebuild
// after its copy step.

import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { fromRoot, indexPath } from "./paths.mjs";

// "SKILL_UPDATE-SESSION.md" -> flag "-UpdateSession", key "updatesession". The router's
// quick-ref and upgrade's rename report derive a flag the same way.
export function flagFromFilename(file) {
  const stem = file.replace(/^SKILL_/, "").replace(/\.md$/, "");
  const camel = stem.split("-").map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase()).join("");
  return { flag: `-${camel}`, key: camel.toLowerCase() };
}

// One frontmatter field with its quotes stripped, or "" when the block or the field is
// missing, so a body without an override falls through to the filename's flag.
export function frontmatterField(content, field) {
  const block = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!block) return "";
  const line = block[1].match(new RegExp(`^${field}:\\s*(.+)$`, "m"));
  return line ? line[1].trim().replace(/^["']|["']$/g, "") : "";
}

// The skills block the bodies on disk define, or null when the registry names no bodies
// folder. A frontmatter flag: overrides the filename's casing, and the key stays lowercase
// so the router matches either way.
export function registeredSkills(index) {
  const bodiesRel = index.paths?.skills_bodies;
  if (!bodiesRel) return null;
  const dir = fromRoot(bodiesRel);
  const dispatch = {};
  if (existsSync(dir)) {
    for (const file of readdirSync(dir).filter((f) => /^SKILL_.+\.md$/.test(f)).sort()) {
      const { flag, key } = flagFromFilename(file);
      const body = readFileSync(join(dir, file), "utf8");
      dispatch[key] = { flag: frontmatterField(body, "flag") || flag, body: `${bodiesRel.replace(/\/$/, "")}/${file}`, description: frontmatterField(body, "description") };
    }
  }
  return { router: index.skills?.router || "/321", dispatch };
}

export function cmdSyncSkills(index, args) {
  const skills = registeredSkills(index);
  if (!skills) { console.error("sync-skills: paths.skills_bodies not registered"); process.exit(10); }
  index.skills = skills;
  const dryRun = args.includes("--dry-run");
  if (!dryRun) writeFileSync(indexPath(), `${JSON.stringify(index, null, 2)}\n`, "utf8");
  const flags = Object.values(skills.dispatch).map((d) => d.flag).join(", ") || "(none)";
  console.log(`sync-skills: ${Object.keys(skills.dispatch).length} skill(s) registered${dryRun ? " (dry-run)" : ""}: ${flags}`);
}
