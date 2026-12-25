// state.mjs - AIDOCS/tools/state.json, the engine's machine-local record: when the notes were last
// updated and against what, and when the project last synced or sent a review. It sits under the
// active root, so an engine driven with --root reads the target's.

import { existsSync, readFileSync, writeFileSync } from "node:fs";

import { statePath } from "./paths.mjs";

export function loadState() {
  if (!existsSync(statePath())) return {};
  try { return JSON.parse(readFileSync(statePath(), "utf8")); } catch { return {}; }
}

export function saveState(state) {
  writeFileSync(statePath(), `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

// Where the next update starts reading what was said: the end of what the last one covered. A record
// from before that was kept has the update's time, and with none at all it's a week back.
export function coveredTo({ conversation, updatesession }) {
  return Date.parse(conversation?.covered_to ?? updatesession?.last_committed_at) || Date.now() - 7 * 24 * 60 * 60_000;
}
export const sessionId = () => process.env.CLAUDE_CODE_SESSION_ID ?? "";

// The moment an upgrade landed. The review command's window opens here, so the files the sync
// itself wrote never read as the project's own changes.
export function stampSynced() {
  const state = loadState();
  saveState({ ...state, updatesync: { ...state.updatesync, last_synced_at: new Date().toISOString() } });
}
