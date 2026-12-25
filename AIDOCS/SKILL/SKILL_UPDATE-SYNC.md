---
name: updatesync
description: Bring this project's copy of 321_STD up to date. The project's own notes, rules and commands stay as they are.
---

# /321 -UpdateSync

**Purpose:** Bring this project's copy of 321_STD up to date, and leave its own work alone.

Every command here is `node AIDOCS/tools/engine.mjs <command>`, and `help` explains each one.

1. Run `review`. It lists the shared files this project changed, which the sync will replace. For the ones worth keeping, add the reason with `review --note "<why>"`, then run `review --send`, and leave out what's private or only this project's with `--skip <name>`.
2. Run `fetch-engine`, then `compare`. Stop here if nothing is new.
3. If `customizations` in `AIDOCS/_index.json` lists any files, run `merge-status`. Bring the new version into each one that changed on both sides, and take a file off the list once it matches again.
4. Run `upgrade --dry-run`, then `upgrade`. If this runbook changed, finish with the new one.
5. Run `doctor`. An error means the sync didn't land, so find out why. Do what it says about rules too, since that part is the project's own.
6. Report what changed, what was kept, what went, and anything that needs the user.

**Limits**

- The sync replaces the shared runbooks, the shared rules, the scripts and the router, and removes the rules and scripts 321_STD no longer has. Notes, the project's own commands and rules, and the files under `customizations` stay. A script can't be on that list, so a change to one goes to 321_STD through `review`.
- A project without the folder `.claude/rules/321_STD` goes without the shared rules, and a sync doesn't add it.
- The files it replaces are kept in `TEMP/engine-backup-pre-upgrade`.
- Coming from before 0.2, run the new version's own engine on this project with `--root`. That takes the old rules out too, with copies in `TEMP/old-rules`.
