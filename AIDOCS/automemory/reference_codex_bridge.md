---
name: reference-codex-bridge
description: Codex through the WAT321 bridge shares the working tree, so isolate or run sequentially. A long audit lands a file section by section, an abort is never re-issued, two empty replies in a row mean out of tokens, and a long-lived session drains the budget.
metadata:
  type: reference
---

Codex dispatched through the bridge (`wat321_ask`, loaded with ToolSearch when it shows as deferred) runs in the SAME working tree as the lead, never an isolated one. The mailbox is only the reply transport.

- **Isolation first for anything parallel.** Give it its own git worktree, or run the two sequentially. Two in-repo passes on the same files have collided once already.
- **A long audit lands a file.** Dispatch fire-and-forget with a thread name, send per-file diffs rather than one patch, and tell it to CREATE its file under `TEMP/devaudit/` first and APPEND a section per area, so partial work survives a cut. A full-repo audit outruns the tool's idle limit: the call aborts while Codex keeps working and the file lands later. Watch the file, not the call, and demand a final done or not-done line. A continuation after the work is committed diffs against the audit's base commit, since a diff against HEAD then reads empty.
- **Never re-issue after an abort.** A new prompt queues BEHIND the running turn and lands a duplicate run. Drain `wat321_bridge()` later instead.
- **The out-of-tokens signature.** Every dispatch, a one-word liveness ask included, returns "turn ended without a reply payload" within a minute or two, nothing lands on disk, and `bridge://status` reads healthy. Two in a row are the stop signal, and only the user can refill or restart it.
- **The session is the cost.** The bridge resumes one Codex session per workspace, and every tool call re-sends everything that session carries. A session that lived for months drained a whole 5-hour window in under sixty calls, nearly all of it cached input. Before a heavy dispatch, ask the user to reset or compact the bridge's Codex session from its menu.
- **A second opinion, not a lane.** Optional and selective, never a default reviewer or the closing check, and never blocked on. Every finding is a candidate ([[feedback-verify-agent-claims]]): about one in six has been wrong, already fixed, or aimed at the wrong home.

**Why:** these are the ways a bridge run has actually failed: clobbered a concurrent capture, doubled up after a re-issue, and burned a budget on a routine question.

**How to apply:** one dispatch, isolated or sequential, with the landing file and the close demanded in the prompt. Then read the file and verify each finding against the source before acting. Related: [[feedback-no-subagents-for-review]].
