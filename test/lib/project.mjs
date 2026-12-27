// project.mjs - a scratch project for a test file: set up by this checkout in a temporary folder that counts
// as the home folder, so a run never touches the real one. And what more than one test file asks.

import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after } from "node:test";

import { REGISTRY, ROOT as REAL, RULES, SKILLS, STATE } from "../../AIDOCS/tools/lib/paths.mjs";

export { REAL, REGISTRY, RULES, SKILLS, STATE };
export const IN_ORDER = "doctor: everything is in order.\n";

// A git hook that runs the tests hands its own repository on in these, and they'd point a test at it.
for (const name of Object.keys(process.env)) if (name.startsWith("GIT_")) delete process.env[name];

// A text of this checkout, and the output of a run that has to go well.
export const real = (rel) => readFileSync(join(REAL, rel), "utf8");
export const done = async (running, why = "a run") => { const { code, out } = await running; assert.equal(code, 0, `${why}: ${out}`); return out; };

const run = (file, args, env, cwd) => new Promise((done) => execFile(process.execPath, [file, ...args], { cwd, env: { ...process.env, ...env } }, (e, out, err) => done({ code: e?.code ?? 0, out: `${out}${err}` })));

function scratch(prefix) {
  // A Mac's temporary folder is behind a link, and a script sees where it leads.
  const folder = mkdtempSync(join(realpathSync(tmpdir()), prefix));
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
  const env = { HOME: base, USERPROFILE: base, XDG_CONFIG_HOME: "", CLAUDE_CONFIG_DIR: "", CLAUDE_CODE_SESSION_ID: "", GIT_CEILING_DIRECTORIES: base };
  const p = {
    ...files(root, name),
    root,
    base,
    env,
    engine: (...more) => run(join(root, "AIDOCS/tools/engine.mjs"), more, p.env, root),
    setup: (...more) => p.setupAt(root, ...more),
    setupAt: (folder, ...more) => run(join(REAL, "setup.mjs"), [folder, ...more], p.env, base),
    setupIn: (folder, ...more) => run(join(REAL, "setup.mjs"), more, p.env, folder),
    from: (std, ...more) => run(std, [root, ...more], p.env, base),
    git: (...more) => execFileSync("git", ["-C", root, "-c", "user.email=t@t.t", "-c", "user.name=t", ...more], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, ...p.env } }),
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
