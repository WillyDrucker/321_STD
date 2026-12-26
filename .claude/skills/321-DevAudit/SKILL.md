---
description: Audit the code and docs and put them right. Without a switch, what changed since the last audit. -AUTO goes over the whole project. -FULL overhauls it, file by file.
argument-hint: "[-AUTO | -FULL]"
effort: high
---

# /321-DevAudit

**Purpose:** Leave the code and the docs lean, consistent and clearly named, on their framework's own standards, and working at least as well as before.

| | No switch | `-AUTO` | `-FULL` |
|---|---|---|---|
| Reads | What changed since the last audited commit, or in the last month if there's none, committed or not | The whole project | Every file somebody wrote, from start to end, a folder at a time |
| Packages | Says what's behind | Brings them up to date, and proposes a new major version | Brings them up to date, major versions too |
| New things, and changes to how it looks or works | Proposes them | Proposes them | Makes the clear ones, proposes the rest |
| Leftovers in the folder and in git | Leaves them | Leaves them | Clears them out |
| A review by another AI | Leaves it out | Asks for it | Asks for it |

With all three, faults get fixed and the framework's own way comes first.

1. **Know where you start.** Run `node AIDOCS/tools/engine.mjs scan` and the checks in the push file, `AIDOCS/<PROJECT>_AUTO-PUSH.md`, and in the audit file, `AIDOCS/<PROJECT>_DEV-AUDIT.md`. The audit file also says what the code has to hold to here and which exceptions are settled. If one of the two is still a blank form, fill it in from what the project has. Note what fails already. Keep what the project makes now, such as its build, its output and its pages as pictures and as text, so you can compare later. Where nothing would show that you broke a part, write the test first. A test counts once you've seen it fail, and it stays away from real data.
2. **Standards first.** Ask the package manager what's outdated and what has known holes, and read the upgrade notes before a new major version. An upgrade that needs a change outside the project, such as at its host, is only proposed. Then look for our own code where the framework or a package has a way, and take theirs.
3. **Refactor.**
   - Every file, folder, function and name says what it's for. Where the purpose has changed, so does the name. Look first for who uses it from outside, and where you can't tell, leave it and ask.
   - Split a file of 300 lines or more where each part gets one purpose and a name that says it. If only a number, "part" or "helpers" comes to mind, cut somewhere else. A file that's one thing stays whole, and the audit file says why. Never squeeze lines to get under 300.
   - What's there twice becomes one. Keep a short list of these while you read, since the second one often comes much later.
   - Dead code, stale references, and settings, styles, images and tests that do nothing go.
   - Comments say what and why in about three lines. No versions, no numbered steps, no names of documents. Only a trap, marked `FRICTION:`, tells its history.
   - Fix what's wrong, slow or breaks on unusual input, the worst first. Reading for style passes over the worst ones, so ask of each part: what if two things happen in the other order, an answer gets lost, or a limit of the platform is reached?
   - Leave alone what an update of 321_STD replaces, and what has already run, such as a database migration.
4. **Prove each section.** After each one, run the checks, compare with step 1, and take back what changed something you didn't mean to. In `TEMP/DEVAUDIT`, keep a note and a patch per section, so the user can look at it or undo it. With `GIT_INDEX_FILE` on a scratch copy of git's index, `git add -A` and `git write-tree` hold a state, and nothing gets committed or staged. Hold one before your first change too, so a patch has only your work in it. What git ignores is in none of them, so copy such a file there before you change it, but never one that holds keys.
5. **Docs.** Correct them, merge what overlaps and delete what nobody needs. Only what you're unsure about, such as old references or media, goes to `WDDOCS/ARCHIVE`. It's not a dumping ground.
6. **Clear out leftovers,** only with `-FULL`: old logs and scratch, caches of tools, branches that are merged, and then `git gc`. Look at what you didn't make before you delete it. What can't be made again stays, such as a backup, a note or an unread message.
7. **Get a second pair of eyes,** with `-AUTO` and `-FULL`. The switch is the user's yes to it. If you can reach another AI from here, let it look for regressions, faults and gaps, the riskiest parts first. It writes each finding to a file in `TEMP/DEVAUDIT` as it goes, so nothing is lost if it runs out. Tell it which files hold keys, so it leaves them closed. Check every finding yourself, and act on what holds up.
8. **Report.** Run the tools once more, and go on while they name something in what you read that's neither fixed nor settled. Then say what they show, what you fixed and what the user has to decide. Ideas go in a file of their own, `TEMP/DEVAUDIT/PROPOSALS.md`, the most useful first. What stays open goes in the audit file, with the commit you audited and, if you stopped halfway, how far you got.

Everything people see or rely on stays as it is, unless you improve it on purpose and say so.
