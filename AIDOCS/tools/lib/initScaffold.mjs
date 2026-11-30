// initScaffold.mjs - the scaffold init lays: the root docs, the registry, the .gitignore, and the
// registered data files, each with the source project's name replaced by the target's. They are
// write-if-missing, so an install over an existing project never clobbers its content, and
// --force rewrites them.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

import { buildGitignore } from "./gitignore.mjs";
import { readJSON, SOURCE_ROOT } from "./paths.mjs";

const VERBATIM_ROOT = ["CLAUDE.md"];
const SUBSTITUTED_ROOT = ["AGENTS.md", "CHANGELOG.md"];

// The source registry with the resolved privacy mode, runtime path, and upstream in place of the
// template's own. A fresh scaffold already embodies every manifest op, so its journal starts
// full and the first compare reads current instead of replaying the whole manifest.
function scaffoldRegistry(source, { privacy, memRef, upstream }) {
  const manifest = join(SOURCE_ROOT, "AIDOCS", "MANIFEST.json");
  const journal = existsSync(manifest) ? (readJSON(manifest).operations || []).map((o) => o.name) : [];
  const registry = { ...source, privacy, auto_memory: { ...source.auto_memory, path: memRef } };
  registry.engine = { ...(registry.engine || {}), operations_applied: journal };
  if (upstream) registry.engine.upstream = upstream;
  return `${JSON.stringify(registry, null, 2)}\n`;
}

// Every scaffold file as { dst, body }. During a bootstrap rename the data docs wait for the
// reinstall over the emptied tree, since new-name docs laid now would shadow the real source.
export function scaffoldFiles(target, name, source, options) {
  const sub = (s) => s.split(source.project_name).join(name);
  const files = [];
  for (const f of VERBATIM_ROOT) {
    const srcAbs = join(SOURCE_ROOT, f);
    if (existsSync(srcAbs)) files.push({ dst: join(target, f), body: readFileSync(srcAbs, "utf8") });
  }
  for (const f of SUBSTITUTED_ROOT) files.push({ dst: join(target, f), body: sub(readFileSync(join(SOURCE_ROOT, f), "utf8")) });
  files.push({ dst: join(target, "AIDOCS", "_index.json"), body: sub(scaffoldRegistry(source, options)) });
  files.push({ dst: join(target, ".gitignore"), body: buildGitignore(options.privacy) });
  if (!options.renaming) {
    for (const rel of Object.values(source.files)) {
      const body = sub(readFileSync(join(SOURCE_ROOT, rel.replace(/^\.\//, "")), "utf8"));
      files.push({ dst: join(target, sub(rel).replace(/^\.\//, "")), body });
    }
  }
  return files;
}

export function writeScaffolds(files, force) {
  let wrote = 0, kept = 0;
  for (const { dst, body } of files) {
    if (!force && existsSync(dst)) { kept++; continue; }
    mkdirSync(dirname(dst), { recursive: true });
    writeFileSync(dst, body, "utf8");
    wrote++;
  }
  return { wrote, kept };
}
