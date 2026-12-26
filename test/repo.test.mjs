// repo.test.mjs - 321_STD's own repository, held to what it checks in a project. It's public, and every
// project copies its files from here.

import assert from "node:assert/strict";
import { test } from "node:test";

import { runExposureChecks } from "../AIDOCS/tools/lib/doctorExposure.mjs";
import { measured } from "../AIDOCS/tools/lib/scan.mjs";

test("it publishes no secret, nothing private and nobody's folder", () => {
  const { errors, warns } = runExposureChecks({ privacy: "template" });
  assert.deepEqual([errors, warns], [{ Exposure: [] }, { "Machine paths": [], "Left out of git": [] }]);
});

test("an audit has nothing to say about it", () => {
  const { count, toSettle, toLookAt } = measured([]);
  assert.ok(count > 50, `${count} files`);
  // MY_PROJECT stands for the reader's own, and a test may hold what the scan looks for.
  for (const { name, rows } of [...toSettle, ...toLookAt]) assert.deepEqual(rows.filter(({ rel, text }) => !text.includes("MY_PROJECT_") && !rel.startsWith("test/")), [], name);
});
