# 321_STD - Updates

**Purpose:** What each version brought, the newest on top, for whoever wants to know what an update changes. The details are in git. `CHANGELOG.md` in this repository is the blank one every project gets.

## 0.7.0

- **`/321-DevAudit` starts with the packages and the framework,** then goes to the code, the docs and the leftovers. It keeps what the project makes now, so it can compare, and it writes the test first where nothing would show a fault.
- **Its switches mean something else.** Alone it takes what changed since the last audit. `-AUTO` goes over the whole project. `-FULL` overhauls it file by file. For the quick list that `-AUTO` used to print, run `node AIDOCS/tools/engine.mjs scan`.
- **Its work can be looked at and undone,** with a note and a patch per section in `TEMP/DEVAUDIT`. Another AI checks it at the end, if one can be reached, and ideas go in a file of their own.
- **Documents on the design, the direction and the versions** are in `WDDOCS`.
- An install says so when it takes a repository for private because it's on no host yet.
- A project without a dev server isn't asked to add one, and one that deleted the shared rules isn't told that they changed.

## 0.6

- `/321-DevAudit` fixes what it finds, and `scan` counts what nobody should have to read for.
- One dev server per project, with `server` to start, stop and watch it.
- `/321-Install`, in the plugin. The install asks the repository's host whether everyone can see it, and when it can't tell, git leaves the notes out.
- Old texts an update keeps are named so that Claude doesn't follow them again.

## 0.5

- Shorter skills without lists of limits, since the rules do that job.
- `--public` and `--private` on the install line, and the MIT license.

## 0.4

- One line installs and updates, straight from GitHub.
- The skills are the same in every project, `/321` lists them with the project's own, and the router in between is gone.
- BACKLOG takes only work that's agreed and ready. IDEAS holds the rest.

## 0.3

- Each skill became a command of its own.

## 0.2

- The rebuild. 28 rules became 11, 32,000 words of instructions became 2,300, and half of the code went.
- An update reads the conversation again, so nothing said before a compaction is lost.
