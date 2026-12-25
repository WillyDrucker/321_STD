// engineDrift.mjs - names a committed-vs-working engine.version mismatch, usually an applied but
// uncommitted /321-UpdateSync, before /321-AutoPush folds the bumped files into an unrelated commit.
// Information only: it never acts or changes an exit code, and every uncertain case (no
// repository, no HEAD, an untracked registry) stays silent.

import { gitRead } from "./git.mjs";
import { engineClass, repoRoot } from "./paths.mjs";

// HEAD's engine.version, or null. "HEAD:./path" resolves against root, so a project nested in a
// larger repository reads its own registry.
function committedEngineVersion(root) {
  try {
    return JSON.parse(gitRead(root, ["show", "HEAD:./AIDOCS/_index.json"])).engine?.version ?? null;
  } catch {
    return null;
  }
}

// Uncommitted engine-class files, the registry with engine.version among them, or 0 when git cannot
// say, so the note still prints.
function dirtyEngineFileCount(root) {
  try {
    const out = gitRead(root, ["status", "--porcelain", "--", ...engineClass(root), "AIDOCS/_index.json"]).trim();
    return out ? out.split("\n").length : 0;
  } catch {
    return 0;
  }
}

// The note when HEAD and the tree disagree, else null. A revert trips it as surely as an
// upgrade, so it says "mismatch" and "commit or revert" rather than naming a direction.
export function engineDriftNote(index) {
  const tree = index?.engine?.version;
  if (!tree) return null;
  const root = repoRoot();
  const head = committedEngineVersion(root);
  if (head === null || head === tree) return null;
  const dirty = dirtyEngineFileCount(root);
  const pending = dirty > 0 ? `, ${dirty} engine file(s) uncommitted` : "";
  return `engine version mismatch: HEAD ${head}, tree ${tree}${pending}. Commit or revert the engine change on its own before /321-AutoPush folds it into an unrelated commit.`;
}
