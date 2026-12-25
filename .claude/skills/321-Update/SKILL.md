---
description: Bring the project's notes up to date, so a new session can take over without asking what happened. -FULL checks every section, not only what's new.
argument-hint: "[-FULL]"
---

# /321-Update

**Purpose:** Leave the project so a new session can take over without asking what happened.

1. Run `node AIDOCS/tools/engine.mjs context`. It shows when the notes were last updated and what changed since. It also brings back what was said since then that you no longer have in front of you, from before a compaction or in another session. Read all of that, then cover everything since the last update.
2. **Current State**, at the top of SESSION. Rewrite it for someone who never saw this conversation: what's in progress, what comes next, what waits on the user, what was raised but not decided, what has a date and what's easy to break.
3. **The log**, below it. Add a bullet on top for each thing that changed, was decided or was learned. One bullet per piece of work, not per step.
4. **MEMORY and rules.** Correct what this run proved wrong. Add only what will still be true in six months and can't be read from the code. When the user said how something should always be done, write it as a short rule in `.claude/rules`, outside the `321_STD` folder, which a sync replaces.
5. **The push and audit files.** They're the project's own half of `/321-AutoPush` and `/321-DevAudit`. When a check, a release step or a settled exception changed, correct it there, and in any doc that says otherwise.
6. **BACKLOG and CHANGELOG.** Add what the user wants to do someday, and a line for anything their users would notice. Take out of BACKLOG what shipped.
7. Run `node AIDOCS/tools/engine.mjs mark`. It checks the notes against the limits below, moves the oldest entries to the archive and records the update. If it names a problem, fix that and run it again.

**Limits**

- Current State is one page, 500 words at most. What it no longer needs moves to the log, MEMORY or BACKLOG.
- A bullet in the log is one line of one or two sentences, 60 words at most.
- What needs more goes in the EXTENDED file, 150 words at most. Its bullet is a headline that starts with `[+]`, and the entry has the same words as its `###` heading.
- Get every number from a command, not from memory.
- Leave out passwords, keys and anything the user wants kept out of files.
- Adding nothing is fine when nothing happened.

`-FULL` checks every section against the project, not only what's new.
