// shared-rules.mjs - what the tests of the shared rules and of the move to them have in common.

import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import { join } from "node:path";

import { REAL } from "./project.mjs";

export const RULES = ".claude/rules/321_STD";
export const SHARED = readdirSync(join(REAL, RULES)).sort();
export const rules = (p) => readdirSync(p.at(RULES)).sort();
export const inOrder = async (p) => assert.equal((await p.engine("doctor")).out, "doctor: everything is in order.\n");
export async function run(p, ...args) {
  const { code, out } = await p.engine(...args);
  assert.equal(code, 0, out);
  return out;
}
// `change` edits the fetched copy, standing in for what a newer 321_STD ships.
export async function sync(p, change = () => {}, ...flags) {
  await run(p, "fetch-engine", "--from", REAL);
  change();
  return run(p, "upgrade", ...flags);
}
