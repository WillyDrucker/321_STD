# 321_STD - Updates

**Purpose:** What each version brought, the newest on top, for whoever wants to know what an update changes. The details are in git. `CHANGELOG.md` in this repository is the blank one every project gets.

## 1.1.0

- **A project can be local.** `--local` on the install line is for one that never leaves the PC. Git keeps all of it and refuses every push but one to a folder or a drive, and `/321-AutoPush` only commits there.
- **`doctor` looks at more before a push.** The commits no remote has yet count, even where a later one took something out again. So do files up to 100 MB, and keys of npm and Stripe. Somebody's home folder is only named where others would see it.
- **The install is more careful.** It asks every host the project is pushed to. When one doesn't say, the notes stay off git. It never takes the place of a hook or a link that's there.
- **An update keeps a project's `.gitignore` complete.** It gets the lines for what git would still take there, such as `.env.production`, and only those. They go to the top, so the project's own have the last word.
- **`/321-AutoPush` reads the push file first and runs `doctor` last,** right before the commit. A project can name a skill of its own for closing the work.
- **`/321-DevAudit` holds the state before its first change,** and puts right what went stale in the push and audit files before it goes by them. Its notes and patches are in `TEMP/DEV-AUDIT`.
- **`/321-Update` leaves out what a project doesn't keep,** such as a changelog. `mark` stops at text under a heading of its own, since that got past every limit.
- **The dev server's log is in `.321` in the home folder,** because a server that watches its project started over at every line. A stop or a restart that didn't work says so.

After this update, restart a running dev server once, so its log is found.

## 1.0.3

`/321-Update` says where a fact about a tool goes and where a long list of open questions goes. The channel on the code page is registered once, and not at every start.

## 1.0.2

No skill sets an effort any more. What the user picked for the session holds.

## 1.0.1

- `/321-DevAudit` tries to get past what's guarded, looks for what fails without a word, and keeps the tests it writes.
- When a project turns public, the install says how its notes get through the next merge. Git takes them off the disk there, together with everything written since.
- `/321` shows every skill's line whole.

## 1.0.0

- `/321-DevAudit` starts with the packages and the framework, then goes to the code, the docs and the leftovers. Its work can be looked at and undone.
- Its switches mean something else. Alone it takes what changed since the last audit, `-AUTO` goes over the whole project, and `-FULL` overhauls it file by file. The quick list that `-AUTO` used to print comes from `node AIDOCS/tools/engine.mjs scan`.

## Before 1.0

- **0.6** `/321-DevAudit` fixes what it finds. One dev server per project. The install asks the host whether everyone can see the repository.
- **0.5** Shorter skills, `--public` and `--private`, and the MIT license.
- **0.4** One line installs and updates, straight from GitHub. The skills are the same in every project. BACKLOG takes only work that's agreed and ready.
- **0.3** Each skill became a command of its own.
- **0.2** The rebuild. 28 rules became 11, 32,000 words of instructions became 2,300, and half of the code went.
