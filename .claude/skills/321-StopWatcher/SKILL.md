---
description: Stop watching the code page. -FULL also takes the project off it.
argument-hint: "[-FULL]"
---

# /321-StopWatcher

**Purpose:** Stop watching the code page, and leave it as it is.

1. Stop the watch command with TaskStop.
2. Answer what was already picked up and delete it, or say that it's still waiting and where.
3. Say in one line that it stopped, and that new messages wait for the next `/321-StartWatcher`.

With `-FULL`, there's no next time, so nothing may stay waiting. After step 1, answer here in the chat what was picked up and what's still on the page. Then take the answer there down and the project off the page. If the page refuses, a message still waits there, so answer that one first. Delete `AIDOCS/ENV/<PROJECT>_ENV_CODE.md` last, since it has the commands for all that, unless the project keeps more in it.
