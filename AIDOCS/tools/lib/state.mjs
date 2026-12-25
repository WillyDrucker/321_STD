// state.mjs - AIDOCS/tools/state.json, this PC's record of the project: when the notes were last updated
// and against what, and how far a session has read since. Git ignores it.

import { existsSync, writeFileSync } from "node:fs";

import { fromRoot, readJSON, STATE } from "./paths.mjs";

const WEEK_MS = 7 * 24 * 60 * 60_000;

export function loadState() {
  if (!existsSync(fromRoot(STATE))) return {};
  try { return readJSON(fromRoot(STATE)); } catch { return {}; }
}

export function saveState(state) { writeFileSync(fromRoot(STATE), `${JSON.stringify(state, null, 2)}\n`, "utf8"); }

// Where the next update starts reading what was said: the end of what the last one covered. With none on
// record it's a week back.
export const coveredTo = ({ update }) => Date.parse(update?.covered_to) || Date.now() - WEEK_MS;

export const sessionId = () => process.env.CLAUDE_CODE_SESSION_ID ?? "";
