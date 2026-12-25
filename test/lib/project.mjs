// project.mjs - a scratch project for a test file: installed by this checkout's engine into a
// temporary folder, with Claude's home inside it, so a run never touches the real one.

import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after } from "node:test";
import { fileURLToPath } from "node:url";

export const REAL = join(dirname(fileURLToPath(import.meta.url)), "..", "..");

const run = (file, args, env) => new Promise((done) => execFile(process.execPath, [file, ...args], { env: { ...process.env, ...env } }, (e, out, err) => done({ code: e?.code ?? 0, out: `${out}${err}` })));

// `engine(...args)` runs the project's own engine and resolves to its exit code and output. `git`
// makes the project a repository with everything in it committed. `files` are there before the install.
export async function project(name, { git = false, init = [], files = {} } = {}) {
  const base = mkdtempSync(join(tmpdir(), "321-"));
  after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, "project");
  const env = { STD321_HOME: join(base, "home"), CLAUDE_CODE_SESSION_ID: "", GIT_CEILING_DIRECTORIES: base };
  const at = (rel) => join(root, rel.replace(/^(SESSION|MEMORY|BACKLOG)(_EXTENDED)?$/, `AIDOCS/${name}_$&.md`));
  const write = (rel, text) => { mkdirSync(dirname(at(rel)), { recursive: true }); writeFileSync(at(rel), text, "utf8"); };
  for (const [rel, text] of Object.entries(files)) write(rel, text);
  const laid = await run(join(REAL, "AIDOCS/tools/engine.mjs"), ["init", root, "--name", name, ...init], env);
  if (laid.code !== 0) throw new Error(laid.out);
  const p = {
    root,
    home: env.STD321_HOME,
    env,
    engine: (...args) => run(join(root, "AIDOCS/tools/engine.mjs"), args, p.env),
    git: (...args) => execFileSync("git", ["-C", root, "-c", "user.email=t@t.t", "-c", "user.name=t", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }),
    at,
    read: (rel) => readFileSync(at(rel), "utf8"),
    write,
    // The registry with `change` applied to it.
    registry: (change) => { const index = JSON.parse(p.read("AIDOCS/_index.json")); change(index); p.write("AIDOCS/_index.json", `${JSON.stringify(index, null, 2)}\n`); },
  };
  if (git) { p.git("init", "-q"); p.git("add", "-A"); p.git("commit", "-q", "-m", "baseline"); }
  return p;
}
