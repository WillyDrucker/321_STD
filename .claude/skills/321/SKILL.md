---
name: 321
description: Runs a project's /321 commands, such as -Update, -AutoPush and -DevAudit. Finds the runbook for the flag and follows it.
---

# /321

**Purpose:** Turn `/321 -<Flag>` into the runbook it names, and follow it.

## How to invoke

```
/321 -Update          bring the notes up to date (-FULL checks every section)
/321 -AutoPush        update, check, commit, push and release
/321 -DevAudit        find what's wrong with the code and the docs (-FULL also fixes)
/321 -StartWatcher    talk with this session from the code page
/321 -StopWatcher     stop that, and leave the page as it is
/321 -UpdateSync      bring this project's copy of 321_STD up to date
```

`/321 -Compact` compacts the session at once, with nothing to paste. The 321 plugin answers it, so it only reaches you where the plugin isn't loaded. Tell the user to type `/compact` instead.

`/321` alone shows this list.

## Steps

1. Run `node AIDOCS/tools/engine.mjs route <flag>`. Capitals and hyphens don't matter. It prints the path of the runbook and of the project's files.
2. Read that runbook and follow it. Anything after the flag, such as `-FULL`, is for the runbook.
3. If the flag isn't known, show the flags `route` lists and stop.

A project's own commands are files in `AIDOCS/SKILL` too, and `route` finds them the same way.
