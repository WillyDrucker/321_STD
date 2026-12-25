---
description: Stop watching the code page. -FULL also takes the project off it.
argument-hint: "[-FULL]"
---

# /321-StopWatcher

**Purpose:** Stop watching the code page, and leave it as it is.

1. Answer what was already picked up, or say that it's still waiting and where.
2. Stop the watch command with TaskStop.
3. Say in one line that it stopped, and that new messages wait for the next `/321-StartWatcher`.

`-FULL` also takes the answer down and the project off the page, then deletes `AIDOCS/ENV/<PROJECT>_ENV_CODE.md`, which has the commands for both, unless the project keeps more in it.
