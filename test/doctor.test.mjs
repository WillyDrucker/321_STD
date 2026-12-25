// doctor.test.mjs - what doctor finds, what only warns, and that it prints nothing else.

import assert from "node:assert/strict";
import { mkdirSync, renameSync, rmdirSync, rmSync } from "node:fs";
import { test } from "node:test";

import { project } from "./lib/project.mjs";

const p = await project("DocProj");
const clean = async () => { const { code, out } = await p.engine("doctor"); assert.equal(code, 0, out); assert.equal(out, "doctor: everything is in order.\n"); };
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
const REGISTRY = "AIDOCS/_index.json";
const registry = (change, check) => altered(REGISTRY, (text) => { const index = JSON.parse(text); change(index); return JSON.stringify(index, null, 2); }, check);

test("a fresh project is in order, and so is a clone of one, which has no TEMP", async () => {
  await clean();
  rmSync(p.at("TEMP"), { recursive: true });
  await clean();
  assert.equal((await p.engine("review", "--note", "why")).code, 0);
});

test("a private project hears about commands and rules that git leaves out", async () => {
  const q = await project("Ignored", { files: { ".gitignore": ".claude/\n" } });
  q.git("init", "-q");
  const left = async () => [...(await q.engine("doctor")).out.matchAll(/\[Left out of git\] git ignores (\S+), so a clone/g)].map((m) => m[1]);
  assert.deepEqual(await left(), [".claude/skills/321/SKILL.md", ".claude/rules/321_STD/CODE.md"]);
  q.registry((index) => { index.privacy = "public"; });
  assert.deepEqual(await left(), [], "a public one keeps the rules out on purpose");
});

test("a registered file that's gone, or a folder in its place, is an error", async () => {
  const [file, aside] = [p.at("BACKLOG"), p.at("aside.md")];
  renameSync(file, aside);
  await finds(/error: \[Registry\] file "updatememory\.backlog" .* does not exist/);
  mkdirSync(file);
  await finds(/is not a regular file/);
  rmdirSync(file);
  renameSync(aside, file);
  await clean();
});

test("notes that lost their shape are an error", async () => {
  await altered("MEMORY", (t) => t.replace("## Stack", "## Tools"), () => finds(/missing Big-6 section "## Stack"/));
  await altered("SESSION", (t) => t.replace("## Current State", "## Now"), () => finds(/SESSION: missing ## Current State/));
  await altered("SESSION", (t) => t.replace(/## LIFO[\s\S]*/, "## LIFO\n\n- [+] A headline alone\n"), () => finds(/the \[\+\] bullet "a-headline-alone" has no ### entry/));
});

test("a broken upgrade record is an error, and a protected file that's gone only warns", async () => {
  await registry((index) => { index.engine.operations_applied = "no list"; }, () => finds(/operations_applied is not an array/));
  await registry((index) => { index.customizations = [".claude/skills/321-Gone/SKILL.md"]; }, () => finds(/warning: \[Customizations\] .*321-Gone\/SKILL\.md" names a missing file/, { code: 0 }));
});

test("the user's own wording is never doctor's business", async () => {
  p.write("WDDOCS/DESIGN/notes.md", "# Notes\n\nA line; with a semicolon \u2014 and a dash.\n");
  await altered("MEMORY", (t) => `${t}\n- One; more \u2014 here.\n`, clean);
  rmSync(p.at("WDDOCS/DESIGN/notes.md"));
});
