---
description: Bring the notes up to date, so a new session can take over. -FULL checks every section.
argument-hint: "[-FULL]"
effort: high
---

# /321-Update

**Purpose:** Leave the project so a new session can take over without asking what happened.

1. Run `node AIDOCS/tools/engine.mjs context`. It shows what changed since the last update, and brings back what was said since then that you no longer have in front of you. Read all of it, and cover everything since that update.
2. **Current State**, at the top of SESSION. Rewrite it for someone who never saw this conversation: what's in progress, what comes next, what waits on the user, which questions are open, what has a date and what's easy to break.
3. **The log**, below it. Add a bullet on top for each thing that changed, was decided or was learned, one per piece of work.
4. **MEMORY.** Correct what this work proved wrong, where it stands. Add only what will still be true in six months and can't be read from the code. A trap in certain code gets a comment there instead. The code itself stays as it is.
5. **Rules.** How the user wants something done from now on becomes a short rule in `.claude/rules`, next to the `321_STD` folder.
6. **The push and audit files**, `AIDOCS/<PROJECT>_AUTO-PUSH.md` and `_DEV-AUDIT.md`. When a check, a release step or a settled exception changed, correct it there, and in any doc that says otherwise.
7. **IDEAS and BACKLOG.** What the user thought of that isn't ready to start gets one line in IDEAS. Work goes in BACKLOG only when the user said yes to it, nothing is left to find out, and it isn't starting now. What's left of the work in hand goes in neither. Take out what was done or dropped, and an idea that moved on.
8. **CHANGELOG.** Add a line under `## [Unreleased]` for anything the project's users would notice.
9. Run `node AIDOCS/tools/engine.mjs mark`. It checks the notes, archives the oldest entries and records the update. Fix what it names and run it again.

**Limits**

- Current State has 500 words at most, and MEMORY 2,000. A bullet in the log, BACKLOG or IDEAS is one line of 60.
- A bullet in the log that needs more is a headline that starts with `[+]`. Its story goes in the EXTENDED file, under a `###` heading in the same words, in 150 at most.
- What outgrows MEMORY gets a document of its own, and MEMORY says when to open it.
- An entry in BACKLOG ends with "Done when ...".
- Get every number from a command, not from memory.
- Leave out passwords, keys and anything the user wants kept out of files.
- Adding nothing is fine when nothing happened.

`-FULL` also holds every section of the notes, the project's own rules and the push and audit files against the project as it is now, and corrects or takes out what no longer fits.
