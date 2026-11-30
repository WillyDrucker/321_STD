---
name: updatereview
description: Send what this project changed in the 321 system to the upstream's review queue, so a fix made mid-work reaches 321_STD without stopping the work. Lists the engine files, skill bodies, router, auto-memory rules, and DEV-AUDIT / AUTO-PUSH / AGENTS / CLAUDE changes made since the last -UpdateSync or the last send, adds the session's reasons, and writes one report into the 321_STD checkout's gitignored REVIEW/ folder. Text after the flag is kept as a note for the next send. -FULL widens the window to everything that differs. In the 321_STD checkout itself, the same flag reads the queue.
---

# /321 -UpdateReview

**Purpose:** Carry a change to the 321 system, made inside a project, back to the upstream without stopping the work. The engine finds what changed in the window, the session says why, and one report lands in the upstream checkout's review queue, where a later session adopts, adapts, or declines each item.

## In a project

1. **A note alone.** When the invocation carries text after the flag, run `node AIDOCS/tools/engine.mjs review --note "<text>"` and stop. The note waits for the next send.
2. **List.** Run `node AIDOCS/tools/engine.mjs review` (with `--all` under `-FULL`). It prints each changed item as a kind and a name: edited upstream files, edited shipped rules, project rules, project docs, and project files in the engine folders. Nothing listed and no notes waiting: say so in one line and stop.
3. **Add the why.** For each item this conversation explains, one `--note` naming the item and the reason in a line or two: the correction that prompted it, and whether it reads as general or as this project's own. Leave an item this conversation never touched alone, the upstream reads it in place.
4. **Leave out what is plainly this project's.** A product fact, an infrastructure detail, or anything naming a host, an account, or a credential goes in `--skip <name>[,<name>]`, the names as the list printed them. When unsure, send it.
5. **Send.** Run `node AIDOCS/tools/engine.mjs review --send`, plus `--skip`, plus `--all` under `-FULL`. It finds the upstream checkout beside this project (or takes `--to <dir>`), refuses unless REVIEW/ is gitignored there, writes the report, clears the notes, and moves the window. Report the path it printed in one line.

## In the upstream

1. **List.** `node AIDOCS/tools/engine.mjs review` prints the waiting reports, oldest first. Doctor names them under `[Review queue]`.
2. **Judge each item** against the shipped rules, runbooks, and engine: adopt it as written, adapt it to every project's terms, or decline it as one project's own. Verify a claim at its source before it ships. A rule a project wrote under a shipped rule's file name converges on that project's next sync, so ship the general version under the same name.
3. **File it.** `node AIDOCS/tools/engine.mjs review --done <file>` moves the report under REVIEW/DONE/. Then one line per report: what was adopted, what was declined.

## Rules

- **The window.** An item counts when it changed after the later of the last upgrade and the last send. A project with neither on record starts at its last engine.version commit. A rule counts once across both auto-memory homes, its newer copy standing for it.
- **Before a sync.** An upgrade replaces local edits to upstream-owned files, so `-UpdateSync` runs `review` first and sends anything it lists.
- **Profiles stay home.** The user profile and the rule index never leave the project, and nothing in REVIEW/ is ever committed: a report quotes private project content, and the upstream may publish.
