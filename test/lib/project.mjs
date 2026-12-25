// project.mjs - a scratch project for a test file: set up by this checkout in a temporary folder, with
// Claude's home inside it, so a run never touches the real one.

import { execFile, execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after } from "node:test";
import { fileURLToPath } from "node:url";

export const REAL = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
export const RULES = ".claude/rules/321_STD";
export const SKILLS = ".claude/skills";
export const REGISTRY = "AIDOCS/_index.json";

const run = (file, args, env, cwd) => new Promise((done) => execFile(process.execPath, [file, ...args], { cwd, env: { ...process.env, ...env } }, (e, out, err) => done({ code: e?.code ?? 0, out: `${out}${err}` })));

function scratch(prefix) {
  const folder = mkdtempSync(join(tmpdir(), prefix));
  after(() => rmSync(folder, { recursive: true, force: true }));
  return folder;
}

// Reading and writing below a folder. A note goes by its short name: "MEMORY" is AIDOCS/<name>_MEMORY.md.
function files(root, name) {
  const at = (rel) => join(root, rel.replace(/^(SESSION|MEMORY|BACKLOG|IDEAS|SETUP|UPDATE|AUTO-PUSH|DEV-AUDIT)(_EXTENDED)?$/, `AIDOCS/${name}_$&.md`));
  return {
    at,
    has: (rel) => existsSync(at(rel)),
    read: (rel) => readFileSync(at(rel), "utf8"),
    write: (rel, text) => { mkdirSync(dirname(at(rel)), { recursive: true }); writeFileSync(at(rel), text, "utf8"); },
    remove: (rel) => rmSync(at(rel), { recursive: true }),
    // Every file below a folder with its text, without git's own folder, TEMP and links.
    all: (folder = "") => Object.fromEntries((function walk(rel) {
      return readdirSync(join(root, rel), { withFileTypes: true }).flatMap((e) => {
        const path = rel ? `${rel}/${e.name}` : e.name;
        return [".git", "TEMP"].includes(e.name) || e.isSymbolicLink() ? [] : e.isDirectory() ? walk(path) : [[path, readFileSync(join(root, path), "utf8")]];
      });
    })(folder)),
  };
}

// A copy of this checkout that `change` can edit, standing in for a newer 321_STD. Gives its setup.mjs.
export function newer(change = () => {}) {
  const root = scratch("321-std-");
  for (const part of ["setup.mjs", "setup", "package.json", "AGENTS.md", "CLAUDE.md", "CHANGELOG.md", "AIDOCS", ".claude"]) cpSync(join(REAL, part), join(root, part), { recursive: true });
  const std = files(root, "PROJECTNAME");
  std.write("package.json", std.read("package.json").replace(/"version": "[^"]*"/, '"version": "9.9.9"'));
  change(std);
  return join(root, "setup.mjs");
}

// `engine(...)` runs the project's own scripts, `setup(...)` this checkout's setup.mjs on it and `from`
// a newer one's, each to its exit code and output. `existing` files are there before the install, and `git` commits everything
// after it. The setup guide is gone, as at the end of a setup, unless `guide` keeps it.
export async function project(name, { git = false, args = [], existing = {}, guide = false } = {}) {
  const base = scratch("321-");
  const root = join(base, name);
  const env = { STD321_HOME: join(base, "home"), CLAUDE_CODE_SESSION_ID: "", GIT_CEILING_DIRECTORIES: base };
  const p = {
    ...files(root, name),
    root,
    base,
    env,
    home: env.STD321_HOME,
    engine: (...more) => run(join(root, "AIDOCS/tools/engine.mjs"), more, p.env, root),
    setup: (...more) => p.setupAt(root, ...more),
    setupAt: (folder, ...more) => run(join(REAL, "setup.mjs"), [folder, ...more], p.env, base),
    setupIn: (folder, ...more) => run(join(REAL, "setup.mjs"), more, p.env, folder),
    from: (std, ...more) => run(std, [root, ...more], p.env, base),
    git: (...more) => execFileSync("git", ["-C", root, "-c", "user.email=t@t.t", "-c", "user.name=t", "-c", "commit.gpgsign=false", "-c", "core.autocrlf=false", ...more], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }),
    commit: (message = "more") => { if (!p.has(".git")) p.git("init", "-q"); p.git("add", "-A"); p.git("commit", "-q", "--allow-empty", "-m", message); },
    index: () => JSON.parse(p.read(REGISTRY)),
    // The registry with `change` applied to it.
    registry: (change) => { const index = p.index(); change(index); p.write(REGISTRY, `${JSON.stringify(index, null, 2)}\n`); },
  };
  for (const [rel, text] of Object.entries(existing)) p.write(rel, text);
  const laid = await p.setup(...args);
  if (laid.code !== 0) throw new Error(laid.out);
  p.installed = laid.out;
  if (!guide) p.remove("SETUP");
  if (git) p.commit("set up");
  return p;
}
