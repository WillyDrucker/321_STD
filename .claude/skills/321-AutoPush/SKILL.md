---
description: Commit, push and release the finished work. -FULL checks every section of the notes first.
argument-hint: "[-FULL]"
effort: high
---

# /321-AutoPush

**Purpose:** Get the finished work committed, pushed and live, and show that it is. Typing it is the user's yes for this push and its release steps, and for nothing after it.

1. Run `/321-Update`, with `-FULL` if it was given here.
2. Run `node AIDOCS/tools/engine.mjs doctor` and the checks in the project's push file, `AIDOCS/<PROJECT>_AUTO-PUSH.md`. Stop and say so when a check fails or `doctor` exits 20.
3. Look at what git will commit. Nothing unfinished goes along that the user doesn't know about. When files left git on this branch but have to stay on the disk, copy them out of the project now and put them back once the release is through. Switching to a branch that still has them writes its old ones over yours, and the merge deletes them.
4. Commit with a message a person can read, and push. For a release, give `## [Unreleased]` in the changelog its version and date first. Where the push file has another way for any of this, follow that. Push the work as it is: a fault you notice on the way goes in the report, not in the code.
5. Follow the release steps in the push file, then check the result where people will see it. If a step was wrong or missing, correct it there. That goes along with the next push.
