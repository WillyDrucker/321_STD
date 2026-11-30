---
name: feedback-start-parallel-first
description: When a request includes a run meant to go in parallel (a second model's pass, a lane), launch it before the serial work, not after it.
metadata:
  type: feedback
---

When one request asks for several things and one of them is meant to run in parallel with the rest (a blind second pass by another model, a lane, a long run), start that one first. Build only what it needs to launch, launch it, say so in one line, then do the serial work beside it.

**Why:** the user asked for an update, a blind second pass "in parallel", and the next task "in the meantime". The update went first, and the second pass had not launched when they checked in to ask whether it had. It needed only a frozen snapshot of the tree, so the wait bought nothing. Time a parallel run sits unstarted is wall-clock the user notices.

**How to apply:** read a multi-part request for the part that can run unattended. Do the minimum it needs (its sandbox, its brief, the rule text it depends on) and launch it. Anything of ours that would touch the same files waits until it finishes ([[reference-codex-bridge]]). The user's ask is the explicit request [[feedback-no-background-processes]] requires, and that rule still bars starting one unasked.
