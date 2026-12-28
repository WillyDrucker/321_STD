// skills.mjs - the project's skills with a line on each, the shared ones first, backing the `skills`
// command that /321 shows. It reads the folders every time, so a new skill is in it right away.

import { existsSync, readdirSync, readFileSync } from "node:fs";

import { fromRoot, SKILLS } from "./paths.mjs";

const LINE_CHARS = 200;

// A field from the first lines of a SKILL.md, over as many lines as it takes.
function field(front, name) {
  const [, first = "", more = ""] = front.match(new RegExp(`^${name}:[ \\t]*(.*)((?:\\r?\\n[ \\t]+.*)*)`, "m")) ?? [];
  return `${first} ${more}`.replace(/\s+/g, " ").trim().replace(/^[>|][+-]? /, "").replace(/^(["'])(.*)\1$/, "$2");
}

// Whole sentences as far as they fit, since some skills describe themselves in a long paragraph.
function inShort(text) {
  if (text.length <= LINE_CHARS) return text;
  const end = text.slice(0, LINE_CHARS).lastIndexOf(". ");
  return end > 0 ? text.slice(0, end + 1) : `${text.slice(0, LINE_CHARS - 3).trimEnd()}...`;
}

function described(name) {
  const text = readFileSync(fromRoot(`${SKILLS}/${name}/SKILL.md`), "utf8");
  const front = text.match(/^---\r?\n([\s\S]*?)\n---/)?.[1] ?? "";
  if (field(front, "user-invocable") === "false") return [];
  const [switches, about] = [field(front, "argument-hint"), inShort(field(front, "description"))];
  return [`- \`/${name}\`${switches && ` \`${switches}\``}${about && `: ${about}`}`];
}

export function cmdSkills(index) {
  const folders = existsSync(fromRoot(SKILLS)) ? readdirSync(fromRoot(SKILLS)).filter((name) => existsSync(fromRoot(`${SKILLS}/${name}/SKILL.md`))).sort() : [];
  const shared = folders.filter((name) => index.engine?.skills?.includes(name));
  const own = folders.filter((name) => !shared.includes(name)).flatMap(described);
  console.log("**Shared, the same in every project**\n");
  for (const line of shared.filter((name) => name !== "321").flatMap(described)) console.log(line);
  console.log("- `/321-Compact`: Compact this session, with a brief on what to keep that you see first. It comes with the plugin.");
  console.log("\n**This project's own**\n");
  for (const line of own.length > 0 ? own : [`None yet. One is a folder in \`${SKILLS}\` with a \`SKILL.md\` in it.`]) console.log(line);
}
