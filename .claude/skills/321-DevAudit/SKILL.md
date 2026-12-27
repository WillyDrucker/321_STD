---
description: Audit the code and docs and put them right. Without a switch, what changed since the last audit. -AUTO goes over the whole project. -FULL overhauls it, file by file.
argument-hint: "[-AUTO | -FULL]"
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

1. **Know where you start.** Run `node AIDOCS/tools/engine.mjs doctor`, and first settle what it says about keys and private files, since every state you hold would have them in it. Then hold the state as it is, the way step 4 says, before you change anything. Run `scan` the same way, and the checks in the push file, `AIDOCS/<PROJECT>_AUTO-PUSH.md`, and in the audit file, `AIDOCS/<PROJECT>_DEV-AUDIT.md`. The audit file also says what the code has to hold to here and which exceptions are settled. Both go stale without a sound, so put right what no longer runs, exists or holds before you go by it. If one is still a blank form, fill it in from what the project has. Note what fails already. Keep what the project makes now, such as its build, its output and its pages, so you can compare later. Keep a page as text, as a picture and as the computed style of each element, since eyes pass over a grey that was white. Where nothing would show that you broke a part, write the test first, in the repository and not in `TEMP`. A test counts once you've seen it fail, and it stays away from real data and from today's date.
2. **Standards first.** Ask the package manager what's outdated and what has known holes, and read the upgrade notes before a new major version. An upgrade that needs a change outside the project, such as at its host, is only proposed. Then look for our own code where the framework or a package has a way, and take theirs.
3. **Refactor.**
   - Every file, folder, function and name says what it's for. Where the purpose has changed, so does the name. Look first for who uses it from outside, and where you can't tell, leave it and ask.
   - Split a file of 300 lines or more where each part gets one purpose and a name that says it. If only a number, "part" or "helpers" comes to mind, cut somewhere else. A file that's one thing stays whole, and the audit file says why. Never squeeze lines to get under 300.
   - What's alike looks alike, in its names, its order and its shape. What's there twice becomes one. Keep a short list of both while you read, since the second one often comes much later.
   - Dead code, stale references, and settings, styles, images and tests that do nothing go.
   - Comments say what and why in about three lines. No versions, no numbered steps, no names of documents. Only a trap, marked `FRICTION:`, tells its history.
   - Fix what's wrong, slow or breaks on unusual input, the worst first. Reading for style passes over the worst ones, so ask of each part: what if two things happen in the other order, an answer gets lost, a limit of the platform is reached, or it fails and nobody hears of it?
   - Leave alone what an update of 321_STD replaces, and what has already run, such as a database migration.
4. **Prove each section.** After each one, run the checks, compare with step 1, and take back what changed something you didn't mean to. Where something is guarded, try to get past it in what you built, such as with another spelling of a page's address. In `TEMP/DEV-AUDIT`, keep a note and a patch per section, so the user can look at it or undo it. With `GIT_INDEX_FILE` on a scratch copy of git's index, `git add -A` and `git write-tree` hold a state, and nothing gets committed or staged. What git ignores is in none of them, so copy such a file there before you change it, but never one that holds keys. Without a repository, a copy of the files does, but for those with keys in them.
5. **Docs,** those in `WDDOCS` too. Bring them up to date, merge what overlaps and delete what nobody needs. Only what you're unsure about, such as old references or media, goes to `WDDOCS/ARCHIVE`. It's not a dumping ground.
6. **Clear out leftovers,** only with `-FULL`: old logs and scratch, caches of tools, branches that are merged, and then `git gc`. Look at what you didn't make before you delete it. What can't be made again stays, such as a backup, a note or an unread message.
7. **Get a second pair of eyes,** with `-AUTO` and `-FULL`. The switch is the user's yes to it. If you can reach another AI from here, let it look for regressions, faults, gaps and what isn't consistent, the riskiest parts first. It writes each finding to a file in `TEMP/DEV-AUDIT` as it goes, so nothing is lost if it runs out. Tell it which files hold keys, so it leaves them closed. Check every finding yourself, and act on what holds up.
8. **Report.** Run the tools once more, and go on while a check fails, or `scan` names something to put right in what you read that's neither fixed nor settled. Then say what they show, what you fixed and what the user has to decide. Ideas go in a file of their own, `TEMP/DEV-AUDIT/PROPOSALS.md`, the most useful first. What stays open goes in the audit file, with the commit you audited and, if you stopped halfway, how far you got. A long list gets a document of its own in `WDDOCS`, and the audit file names it.

Everything people see or rely on stays as it is, unless you improve it on purpose and say so.
