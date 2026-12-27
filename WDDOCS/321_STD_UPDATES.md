# 321_STD - Updates

**Purpose:** What each version brought, the newest on top, for whoever wants to know what an update changes. The details are in git. `CHANGELOG.md` in this repository is the blank one every project gets.

## 1.0.3

- `/321-Update` says where a fact about a tool goes, where a long list of open questions goes, and that a project can have its own place for new lines in the changelog. The largest project so far needed all three.
- The scripts import `Buffer`, so they pass the lint of a project that covers `AIDOCS/tools` too.
- `AGENTS.md` says that a project may have no rules of its own. A fresh session couldn't tell that from rules that went missing.
- `/321-StartWatcher` no longer registers the channel at every start. A project does that once, when it's put on the code page, and the watch command says so if the channel is ever missing.

## 1.0.2

- No skill sets an effort any more. What the user picked for the session holds, and the model decides how much work something needs.
- `/321-UpdateSync` says that npm may warn, since it only does so on a PC that has an older version.

## 1.0.1

- `/321` shows every skill's line whole. It cut the one on `/321-DevAudit` off before it got to `-FULL`.
- `/321-DevAudit` tries to get past what's guarded, looks for what fails without a word, compares pages by the computed style of each element too, keeps the tests it writes in the repository, makes what's alike look alike, takes all of `WDDOCS` along, and gives a long list of open findings a document of its own.
- When a project turns public, the install says how to keep its notes through the next merge. Git takes them off the disk there, together with everything written since. `/321-AutoPush` says so for any file that leaves git.
- `/321-StopWatcher -FULL` collects what still waits on the page before it takes the project off it.
- The README, `/std` and `/321-Install` name the places in a project that an install takes for its own.
- `/321-UpdateSync` says which of npm's warnings is normal.
- A new project's changelog opens with its purpose, in plain words.

## 1.0.0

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
