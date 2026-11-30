// route.mjs - the router's one read. Resolves a /321 flag the way the router reads it (all
// hyphens dropped, case ignored) and prints the body path, the gates a body checks first,
// and the registry's file map, so the router never loads the whole registry, dispatch
// descriptions and all. Read-only. Backs the `route` CLI command.

import { reconcilePending } from "./state.mjs";

export function cmdRoute(index, args) {
  const raw = args[0] || "";
  const dispatch = index.skills?.dispatch || {};
  const entry = dispatch[raw.replace(/-/g, "").toLowerCase()];
  if (!entry) {
    const flags = Object.values(dispatch).map((d) => d.flag).join(" ");
    console.log(`route: no skill for "${raw}". Available: ${flags}`);
    process.exit(2);
  }
  const pending = reconcilePending();
  console.log(`route: ${entry.flag} -> ${entry.body}`);
  console.log(`project: ${index.project_name}, ${index.graduated ? "graduated" : "not graduated"}, reconcile_pending: ${pending}`);
  console.log("files:");
  for (const [key, path] of Object.entries(index.files || {})) console.log(`  ${key}: ${path}`);
}
