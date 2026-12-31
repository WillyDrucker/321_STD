---
description: Bring the notes up to date, so a new session can take over. -FULL checks every section.
argument-hint: "[-FULL]"
---

# /321-Update

**Purpose:** Leave the project so a new session can take over without asking what happened.

1. Run `node AIDOCS/tools/engine.mjs context`. It shows what changed since the last update, and names a file with what was said since then that you no longer have in front of you. Read that file to its end, and cover everything since that update.
2. **Current State**, at the top of SESSION. Rewrite it in 500 words at most, for someone who never saw this conversation: what's in progress, what comes next, what waits on the user, which questions are open, what has a date and what's easy to break. A long list of open questions gets a document of its own, in `WDDOCS` or where the project keeps its documents, and this page names only what holds something up.
3. **The log**, below it. Add a bullet on top for each thing that changed, was decided or was learned, one per piece of work, in 60 words at most. One that needs more is a headline that starts with `[+]`. Its story goes in the EXTENDED file, under a `###` heading in the same words, in 150 at most.
4. **MEMORY.** Correct what this work proved wrong, where it stands. Add only what will still be true in six months and can't be read from the code. A fact about a tool or a service goes in its document in `AIDOCS/ENV`, and how something looks or works for people in its design document.
5. **IDEAS and BACKLOG.** The lines at the top of each say what goes in. What's left of the work in hand goes in neither. Take out what was done or dropped, and an idea that moved on.
6. **The push and audit files**, `AIDOCS/<PROJECT>_AUTO-PUSH.md` and `_DEV-AUDIT.md`. Correct a check, a release step or a settled exception that changed.
7. **CHANGELOG,** if the project keeps one. Add a line for anything its users would notice, under `## [Unreleased]` unless the push file names another place.
8. Run `node AIDOCS/tools/engine.mjs mark`. It checks the notes, archives the oldest entries and records the update. Fix what it names and run it again.

If nothing happened, there's nothing to add.

`-FULL` also holds every section of the notes, the project's own rules and the push and audit files against the project as it is now, and corrects or takes out what no longer fits.
