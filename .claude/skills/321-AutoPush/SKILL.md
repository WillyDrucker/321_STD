---
description: Commit and push the finished work, follow the project's release steps, and show that it's live. -FULL updates every section of the notes first.
argument-hint: "[-FULL]"
---

# /321-AutoPush

**Purpose:** Get the finished work committed, pushed and live, and show that it is.

1. Run `/321-Update`, with `-FULL` if it was given here.
2. Run `node AIDOCS/tools/engine.mjs doctor` and the checks in the project's push file, `AIDOCS/<PROJECT>_AUTO-PUSH.md`. Stop and say so when a check fails or `doctor` exits 20.
3. Look at what git will commit. Nothing private, and nothing unfinished that the user doesn't know about.
4. Commit with a message a person can read, and push.
5. Follow the project's release steps, then check the result where people will see it. If a step was wrong or missing, correct the push file. That goes along with the next push.

**Limits**

- Typing the command is the user's yes for this push and its release steps, and for nothing after it.
- `.gitignore` decides what stays private. Fix it there, never around it.
