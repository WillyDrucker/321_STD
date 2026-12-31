---
description: Commit, push and release the finished work. -FULL checks every section of the notes first.
argument-hint: "[-FULL]"
---

# /321-AutoPush

**Purpose:** Get the finished work committed, pushed and live, and show that it is. Typing it is the user's yes for this push and its release steps, and for nothing after it.

1. Read the project's push file, `AIDOCS/<PROJECT>_AUTO-PUSH.md`. It has the checks and the release steps, and where it has another way for anything below, follow that. Two things hold whatever it says. The health check in step 5 has to pass. And a project whose `_index.json` in `AIDOCS` says `local` never leaves this PC, so it gets the checks that run here and the commit, and that's all.
2. Run `/321-Update`, or the skill of the project's own that the push file names for closing the work. With `-FULL`, either one goes over every section of the notes.
3. For a release, give `## [Unreleased]` in the changelog its version and date, if the project keeps one. Then run the project's checks, on exactly what goes out. Go by the exit code of each, which a pipe behind it would hide.
4. Look at what git will commit. Nothing unfinished goes along that the user doesn't know about. When files left git on this branch but have to stay on the disk, copy them out of the project now and put them back once the release is through. Switching to a branch that still has them writes its old ones over yours, and the merge deletes them.
5. Run `node AIDOCS/tools/engine.mjs doctor` last, since it goes by what git would take right now. Go on only if it exits 0 and leaves nothing unchecked, and the project's own checks passed. Otherwise stop, and say why.
6. Commit with a message a person can read, and push. Push the work as it is: a fault you notice on the way goes in the report, not in the code.
7. Follow the release steps, then check the result where people will see it. If a step was wrong or missing, correct it in the push file. That goes along with the next push.
