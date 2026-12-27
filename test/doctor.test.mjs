// doctor.test.mjs - what doctor finds in a project's files and notes, what only warns, and that it
// prints nothing else. exposure.test.mjs has what git would publish.

import assert from "node:assert/strict";
import { mkdirSync, renameSync } from "node:fs";
import { test } from "node:test";

import { project, RULES, SKILLS } from "./lib/project.mjs";

const p = await project("DocProj");
const clean = async (q = p) => { const { code, out } = await q.engine("doctor"); assert.equal(code, 0, out); assert.equal(out, "doctor: everything is in order.\n"); };
async function finds(what, { code = 20 } = {}) {
  const r = await p.engine("doctor");
  assert.match(r.out, what);
  assert.equal(r.code, code, r.out);
}
// Changes a file, checks, and puts it back.
async function altered(rel, change, check) {
  const was = p.read(rel);
  p.write(rel, change(was));
  try { await check(); } finally { p.write(rel, was); }
}

test("a project in order says so in one line, in the user's own wording too", async () => {
  await clean();
  p.write("WDDOCS/DESIGN.md", "# Notes\n\nA line; with a semicolon \u2014 and a dash.\n");
  await altered("MEMORY", (t) => `${t}\n- One; more \u2014 here.\n`, clean);
});

test("a file that's gone, or a folder in its place, is an error, one the project lists itself too", async () => {
  p.write("docs/guide.md", "# Ours\n");
  p.registry((index) => { index.files = { "ours.guide": "./docs/guide.md" }; });
  for (const [check, file] of [["\\[Notes\\] BACKLOG:", "AIDOCS/DocProj_BACKLOG.md"], ["\\[Files\\]", "AIDOCS/DocProj_DEV-AUDIT.md"], ["\\[Files\\]", "docs/guide.md"]]) {
    const gone = () => finds(new RegExp(`error: ${check} there's no file at ${file}\n`));
    renameSync(p.at(file), p.at("aside.md"));
    try {
      await gone();
      mkdirSync(p.at(file));
      await gone();
    } finally {
      if (p.has(file)) p.remove(file);
      renameSync(p.at("aside.md"), p.at(file));
    }
  }
  await clean();
});

test("notes that lost their shape are an error", async () => {
  await altered("SESSION", (t) => t.replace("## Current State", "## Current_State"), clean);
  await altered("MEMORY", (t) => t.replace("## Stack", "## Tools"), () => finds(/error: \[Notes\] MEMORY: missing ## Stack/));
  await altered("SESSION", (t) => t.replace("## Current State", "## Now"), () => finds(/SESSION: missing ## Current State/));
  await altered("SESSION", (t) => `${t}\n## LIFO\n\n- [+] Hidden below\n`, () => finds(/SESSION: ## LIFO is there twice, and only the first one counts\. Make them one/));
  await altered("BACKLOG", (t) => t.replace("## Next", "## Later").replace("**Purpose:**", ""), () => finds(/BACKLOG: missing its Purpose line\nerror: \[Notes\] BACKLOG: missing ## Next/));
  await altered("MEMORY", (t) => t.replace("## Stack", "Caf\ufffd\n\n## Stack"), () => finds(/MEMORY: some of its characters are damaged\. Put them right, and save it as UTF-8/));
  await altered("SESSION", (t) => t.replace(/## LIFO[\s\S]*/, "## LIFO\n\n- [+] A headline alone\n"), () => finds(/the \[\+\] bullet "a-headline-alone" has no ### entry/));
});

test("AGENTS.md has to say where the rules and the skills are, for an AI that isn't Claude", async () => {
  await altered("AGENTS.md", (t) => t.replace(/## Rules[\s\S]*?(?=## Only here)/, ""), () => finds(/^warning: \[Rules and skills\] AGENTS\.md doesn't say that the shared rules are in \.claude\/rules\/321_STD/m, { code: 0 }));
  await altered("AGENTS.md", (t) => t.replaceAll(SKILLS, "somewhere"), () => finds(/AGENTS\.md doesn't say that the skills are folders in \.claude\/skills/, { code: 0 }));
  // Claude reads CLAUDE.md in its place.
  await altered("CLAUDE.md", () => "# Ours\n\nBe brief.\n", () => finds(/^warning: \[Rules and skills\] there's no CLAUDE\.md that loads AGENTS\.md, so Claude may never see it\./m, { code: 0 }));
  await altered("CLAUDE.md", (t) => `# Ours\n\n${t}`, clean);
  await altered("CLAUDE.md", () => p.read("AGENTS.md"), clean);
  const q = await project("NoRules");
  q.remove(RULES);
  assert.match((await q.engine("doctor")).out, /AGENTS\.md sends an AI to \.claude\/rules\/321_STD, which isn't there/);
});

test("a private project hears about skills and rules that git leaves out", async () => {
  const q = await project("Ignored", { existing: { ".gitignore": ".claude/\n" } });
  q.git("init", "-q");
  const left = async () => [...(await q.engine("doctor")).out.matchAll(/\[Left out of git\] git ignores (\S+), so a clone/g)].map((m) => m[1]);
  assert.deepEqual(await left(), [".claude/skills/321-Update/SKILL.md", ".claude/rules/321_STD/CODE.md"]);
  q.registry((index) => { index.privacy = "public"; });
  assert.deepEqual(await left(), [], "a public one keeps the rules out on purpose");
});
