// init.mjs - lays the 321 skeleton into a target, backing the `init` command. The template is this
// repository's own tree, real formed files rather than strings in code: the engine, the skill
// bodies, the router, and the runbooks copy verbatim, and the scaffold copies with the source
// name replaced. The run ends by pointing at the setup that continues the install.

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";

import { flag, validName } from "./args.mjs";
import { PRIVACY_MODES } from "./gitignore.mjs";
import { recallMemoryPath, recallPrivacy, recallUpstream } from "./initRecall.mjs";
import { scaffoldFiles, writeScaffolds } from "./initScaffold.mjs";
import { installLog } from "./installLog.mjs";
import { AUTOMEMORY_SEED, canonicalPath, claudeMemoryDir, fromHomeRef, ROUTER, readJSON, SOURCE_ROOT, toHomeRef } from "./paths.mjs";

const STOCK_DIRS = ["WDDOCS/DESIGN", "WDDOCS/ARCHIVE", "WDDOCS/RELEASES", "WDDOCS/IDEAS", "AIDOCS/ENV", "AIDOCS/tools/staging", "TEMP"];

// The project names behind the AIDOCS data docs (<NAME>_MEMORY.md, <NAME>_SESSION.md).
function dataDocNames(aidocsDir) {
  try { return readdirSync(aidocsDir).map((f) => f.match(/^(.+)_(?:MEMORY|SESSION)\.md$/)?.[1]).filter(Boolean); }
  catch { return []; }
}

// Recognition by existence alone, so a malformed registry still reads as existing. The per-file
// judgment is the -Setup pass's, made safe there by migrate-archive.
function recognizeTarget(target) {
  const has = (...p) => existsSync(join(target, ...p));
  if (existsSync(dirname(join(target, ROUTER))) || has("AIDOCS", "_index.json") || dataDocNames(join(target, "AIDOCS")).length > 0) {
    return "existing-321";
  }
  if (has("AGENTS.md") || has("CLAUDE.md") || has("README.md") || has("package.json") || has("src") || has("AIDOCS")) {
    return "generic-existing";
  }
  return "fresh";
}

// An explicit path wins, then a reinstall's recorded one, then the derived default. Recording the
// result rather than re-deriving it shields a project from a change in Claude Code's folder keys.
function resolveMemoryPath(args, target, name) {
  const explicit = flag(args, "--memory-path") || process.env.STD321_MEMORY_PATH;
  if (explicit) return resolve(process.cwd(), explicit);
  const recalled = recallMemoryPath(target, name);
  return recalled ? fromHomeRef(recalled) : claudeMemoryDir(target);
}

// The engine, the skill bodies, the router, and the onboarding runbooks hold no project data, so
// they always copy. A dogfooded source's machine-local state, fetched engine, and install log
// never travel. Auto-memory does hold project data, so it is laid only when absent or forced,
// and a bootstrap install keeps the project's rules for migrate-archive to capture.
function layEngine(target, force) {
  const without = (...names) => (src) => !names.includes(basename(src));
  mkdirSync(join(target, "AIDOCS"), { recursive: true });
  cpSync(join(SOURCE_ROOT, "AIDOCS", "tools"), join(target, "AIDOCS", "tools"), { recursive: true, filter: without("state.json", "staging") });
  const automemory = join(target, AUTOMEMORY_SEED);
  if (force || !existsSync(automemory)) cpSync(join(SOURCE_ROOT, AUTOMEMORY_SEED), automemory, { recursive: true });
  cpSync(join(SOURCE_ROOT, "AIDOCS", "SKILL"), join(target, "AIDOCS", "SKILL"), { recursive: true });
  if (existsSync(join(SOURCE_ROOT, ROUTER))) {
    mkdirSync(dirname(join(target, ROUTER)), { recursive: true });
    cpSync(join(SOURCE_ROOT, ROUTER), join(target, ROUTER));
  }
  const runbooks = join(SOURCE_ROOT, "INSTALL");
  if (existsSync(runbooks)) cpSync(runbooks, join(target, "INSTALL"), { recursive: true, filter: without("engine", "INSTALL.log") });
  return automemory;
}

// Stock folders kept by a .gitkeep, the SETUP_ARCHIVE migrate-archive moves into among them. A
// public project gates auto-memory's content, so a .gitkeep keeps its folder in the skeleton.
function layStockDirs(target, name, privacy, automemory) {
  for (const d of [...STOCK_DIRS, `AIDOCS/${name}_SETUP_ARCHIVE`]) {
    mkdirSync(join(target, d), { recursive: true });
    writeFileSync(join(target, d, ".gitkeep"), "", "utf8");
  }
  if (privacy === "public") {
    mkdirSync(automemory, { recursive: true });
    writeFileSync(join(automemory, ".gitkeep"), "", "utf8");
  }
}

// The seed copied into the runtime write-if-missing, so an existing project's live rules are
// never replaced. The sync and the reconcile pass settle the rest.
function seedExternalMemory(seedDir, externalAbs) {
  if (!existsSync(seedDir)) return 0;
  mkdirSync(externalAbs, { recursive: true });
  let n = 0;
  for (const f of readdirSync(seedDir)) {
    const dst = join(externalAbs, f);
    if (f === ".gitkeep" || existsSync(dst)) continue;
    cpSync(join(seedDir, f), dst, { recursive: true });
    n++;
  }
  return n;
}

// Setup continues straight from the install: the migration archives rather than deletes and
// parks at the reconcile gate, so it is safe to run unasked. FRICTION: a "Next: /321 -Setup"
// wording made an AI-driven install stop and ask.
function printNextStep(kind, name, target) {
  if (kind === "fresh") {
    console.log("  fresh project. Next: continue into setup - execute INSTALL/setup.md to fill the Big 6 from your code.");
  } else if (kind === "existing-321") {
    console.log("  recognized an existing 321 project. Existing content preserved. Next: execute INSTALL/setup.md now to migrate it.");
    console.log(`  Run it through automatically - do not ask how to proceed and do not overwrite. It archives into AIDOCS/${name}_SETUP_ARCHIVE (move, never delete - the recovery net, so no git backup is needed) and parks at the reconcile gate, which is the only stop.`);
  } else {
    console.log("  recognized an existing project (no 321 yet). Your files are untouched. Next: continue into setup - execute INSTALL/setup.md to capture it (automatic, non-destructive).");
  }
  console.log(`  doctor: node "${join(target, "AIDOCS", "tools", "engine.mjs")}" doctor`);
}

export function cmdInit(args) {
  const targetArg = args[0];
  if (!targetArg || targetArg.startsWith("--")) {
    console.error("init requires a target directory as the first argument. Usage: init <target-dir> --name <PROJECT>");
    process.exit(5);
  }
  const name = flag(args, "--name");
  if (!validName(name)) {
    console.error("init requires --name <PROJECT> (start with a letter or digit, then letters / digits / _ / - only).");
    process.exit(5);
  }
  const force = args.includes("--force");
  const target = resolve(process.cwd(), targetArg);
  if (canonicalPath(SOURCE_ROOT) === canonicalPath(target)) { console.error("init: refusing to scaffold over the source project."); process.exit(5); }
  const privacy = flag(args, "--privacy") || recallPrivacy(target, name);
  if (!PRIVACY_MODES.includes(privacy)) {
    console.error(`init: --privacy must be one of ${PRIVACY_MODES.join(" / ")} (got "${privacy}").`);
    process.exit(5);
  }
  const kind = recognizeTarget(target);
  // Over an existing 321 project --force would point the registry at the new name's docs while
  // the old-named ones stay, the data-loss path the non-destructive migration exists to avoid.
  if (force && kind === "existing-321") {
    console.error("init: refusing --force on an existing 321 project - it would desync the registry from the preserved data docs, and overwriting an existing project is the data-loss path the migration avoids.");
    console.error("  Migrate non-destructively: execute INSTALL/setup.md (it archives, relays, and recaptures). To start genuinely fresh, clear the AIDOCS data docs and _index.json by hand first, then init.");
    process.exit(5);
  }
  // A data doc under another name is a bootstrap rename, where new-name docs laid now would be
  // archived and then shadow the real source at restore.
  const renaming = dataDocNames(join(target, "AIDOCS")).some((n) => n !== name);
  const source = readJSON(join(SOURCE_ROOT, "AIDOCS", "_index.json"));
  const automemory = layEngine(target, force);

  // The runtime path and the upstream are recalled before the scaffold rewrites the registry.
  const memAbs = resolveMemoryPath(args, target, name);
  const memRef = toHomeRef(memAbs);
  const upstream = flag(args, "--upstream") || process.env.STD321_UPSTREAM || recallUpstream(target, name);
  const { wrote, kept } = writeScaffolds(scaffoldFiles(target, name, source, { privacy, memRef, upstream, renaming }), force);
  console.log(`  scaffold: ${wrote} written, ${kept} preserved${force ? " (--force)" : ""}.`);
  installLog(target, `init: ${kind} target, scaffold ${wrote} written, ${kept} preserved${force ? " (--force)" : ""}.`);

  layStockDirs(target, name, privacy, automemory);
  const seeded = seedExternalMemory(automemory, memAbs);
  console.log(`  auto-memory: ${seeded} rule(s) seeded into ${memRef} (Claude's memory - the runtime source).`);
  installLog(target, `init: seeded ${seeded} auto-memory rule(s) into ${memRef}.`);
  console.log(`init: laid ${source.project_name} skeleton into ${target} as "${name}" (privacy: ${privacy}).`);
  printNextStep(kind, name, target);
}
