// graduate.mjs - ends the setup, backing the `graduate` command: what 321 put into INSTALL goes, and
// the project is marked as set up, so every later sync cleans up after itself and old setup
// archives clear.

import { existsSync, lstatSync, readdirSync, rmdirSync } from "node:fs";
import { join } from "node:path";

import { fromRoot, removeFolder, saveIndex } from "./paths.mjs";

// Takes these out of INSTALL. A project's own files stay, and the folder with them, and a link isn't
// followed to what it leads to.
export function clearInstall(names) {
  const dir = fromRoot("INSTALL");
  if (!existsSync(dir) || lstatSync(dir).isSymbolicLink()) return;
  for (const name of names) removeFolder(join(dir, name));
  if (readdirSync(dir).length === 0) rmdirSync(dir);
}

export function cmdGraduate(index) {
  saveIndex({ ...index, graduated: true });
  clearInstall(["setup.md", "engine"]);
  console.log(`graduate: the setup is done${existsSync(fromRoot("INSTALL")) ? ". INSTALL holds files of the project's own, so it stays" : ""}.`);
}
