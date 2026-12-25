// route.mjs - finds the runbook a /321 flag names, backing the `route` command. It prints the path
// and the project's files, so the router never has to read the whole registry.

export function cmdRoute(index, _options, [flag = ""]) {
  const dispatch = index.skills?.dispatch ?? {};
  const entry = dispatch[flag.replace(/-/g, "").toLowerCase()];
  if (!entry) {
    console.log(`route: no runbook for "${flag}". The flags are ${Object.values(dispatch).map((d) => d.flag).join(" ")}`);
    process.exit(2);
  }
  console.log(`route: ${entry.flag} -> ${entry.body}`);
  console.log(`project: ${index.project_name}`);
  console.log("files:");
  for (const [key, path] of Object.entries(index.files ?? {})) console.log(`  ${key}: ${path}`);
}
