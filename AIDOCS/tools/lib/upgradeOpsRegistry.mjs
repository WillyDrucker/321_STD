// upgradeOpsRegistry.mjs - the manifest ops that change the registry in memory: registry_extend,
// registry_rename, and their literal-key twins dictionary_extend and dictionary_rename, for keys
// that carry dots. No I/O: upgrade writes the registry once, and a dry run that mutates its copy
// keeps every later op reading the view it would see for real.

// A dotted path never walks a prototype segment. The manifest is trusted, but a typo or a
// hostile fork must not reach Object.prototype through the in-memory registry.
const PROTOTYPE_SEGMENTS = new Set(["__proto__", "constructor", "prototype"]);
function segments(dottedPath) {
  const parts = String(dottedPath).split(".");
  const bad = parts.find((p) => PROTOTYPE_SEGMENTS.has(p));
  if (bad) throw new Error(`registry path "${dottedPath}" carries a prototype segment ("${bad}")`);
  return parts;
}
// A dictionary key is used literally (it may carry dots), so the whole name is checked.
function literalKey(name) {
  if (PROTOTYPE_SEGMENTS.has(String(name))) throw new Error(`registry key "${name}" is a prototype segment`);
}

// Additive only, so a project-tuned value (a cap, a path) is never overwritten.
export function applyRegistryExtend(op, index) {
  if (readNestedKey(index, op.path) !== undefined) return { applied: false, note: `${op.path} already set, preserved` };
  writeNestedKey(index, op.path, op.value);
  return { applied: true, note: `set ${op.path}` };
}

// A dotted key moved. A re-run, a partial run, and a project it never applied to all converge:
// a moved key is a no-op, an equal value at both ends drops the old one, and two different
// values throw for the operator to resolve.
export function applyRegistryRename(op, index) {
  const fromVal = readNestedKey(index, op.from);
  const toVal = readNestedKey(index, op.to);
  if (fromVal === undefined) return { applied: false, note: toVal === undefined ? `${op.from} absent, nothing to rename` : `${op.from} -> ${op.to} already migrated` };
  if (toVal !== undefined) {
    if (JSON.stringify(fromVal) !== JSON.stringify(toVal)) {
      throw new Error(`${op.from} and ${op.to} both present with different values, resolve by hand and re-run`);
    }
    deleteNestedKey(index, op.from);
    return { applied: true, note: `dropped ${op.from} (already mirrored at ${op.to})` };
  }
  writeNestedKey(index, op.to, fromVal);
  deleteNestedKey(index, op.from);
  return { applied: true, note: `renamed ${op.from} to ${op.to}` };
}

// A literal key moved inside one dictionary, for keys that carry dots (files["updatememory.memory"])
// and so escape registry_rename's splitting. It converges the way registry_rename does.
export function applyDictionaryRename(op, index) {
  const parent = readNestedKey(index, op.dictionary);
  if (parent == null || typeof parent !== "object") {
    return { applied: false, note: `${op.dictionary} not found, nothing to rename` };
  }
  literalKey(op.from);
  literalKey(op.to);
  const fromPresent = parent[op.from] !== undefined;
  const toPresent = parent[op.to] !== undefined;
  if (!fromPresent) return { applied: false, note: toPresent ? `${op.dictionary}.${op.from} -> .${op.to} already migrated` : `${op.from} absent in ${op.dictionary}, nothing to rename` };
  if (toPresent) {
    if (JSON.stringify(parent[op.from]) !== JSON.stringify(parent[op.to])) {
      throw new Error(`${op.dictionary} has both ${op.from} and ${op.to} with different values, resolve by hand and re-run`);
    }
    delete parent[op.from];
    return { applied: true, note: `dropped ${op.dictionary}.${op.from} (already mirrored at .${op.to})` };
  }
  parent[op.to] = parent[op.from];
  delete parent[op.from];
  return { applied: true, note: `renamed ${op.dictionary}.${op.from} to .${op.to}` };
}

// A literal key added to one dictionary if absent, creating the dictionary when missing. A
// project that points the key elsewhere keeps its choice.
export function applyDictionaryExtend(op, index) {
  let parent = readNestedKey(index, op.dictionary);
  if (parent == null || typeof parent !== "object") {
    parent = {};
    writeNestedKey(index, op.dictionary, parent);
  }
  literalKey(op.key);
  if (parent[op.key] !== undefined) return { applied: false, note: `${op.dictionary}.${op.key} already set, preserved` };
  parent[op.key] = op.value;
  return { applied: true, note: `set ${op.dictionary}.${op.key}` };
}

// A missing segment reads as undefined, so a present key and an absent one stay distinct.
function readNestedKey(obj, dottedPath) {
  let cursor = obj;
  for (const p of segments(dottedPath)) {
    if (cursor == null || typeof cursor !== "object") return undefined;
    cursor = cursor[p];
  }
  return cursor;
}

function writeNestedKey(obj, dottedPath, value) {
  const parts = segments(dottedPath);
  let cursor = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (cursor[parts[i]] == null) cursor[parts[i]] = {};
    cursor = cursor[parts[i]];
  }
  cursor[parts[parts.length - 1]] = value;
}

function deleteNestedKey(obj, dottedPath) {
  const parts = segments(dottedPath);
  let cursor = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (cursor == null || typeof cursor !== "object") return;
    cursor = cursor[parts[i]];
  }
  if (cursor != null && typeof cursor === "object") delete cursor[parts[parts.length - 1]];
}
