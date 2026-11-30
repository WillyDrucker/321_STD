---
name: updatememory
description: Distill durable observations into MEMORY (LIFO + Big-6 static sections) and manage BACKLOG (Features + Ideas). Auto-invokes -UpdateSession first so SESSION is current. Fills empty Big-6 sections from code + conversation + SESSION. Writes through the staging pipeline. BACKLOG is written ONLY here, never ad-hoc.
---

# /321 -UpdateMemory

**Purpose:** Distill durable observations into `<PROJECT>_MEMORY.md` (LIFO plus the Big-6 static sections) and manage `<PROJECT>_BACKLOG.md` (forward-looking Features plus Ideas). Always runs `-UpdateSession` first so SESSION is current. Writes only through the staging pipeline. **This skill is the sole writer of BACKLOG** - entries are added only on an Update run, never ad hoc mid-task.

## What MEMORY holds

- **The Big 6** (Overview / Stack / Architecture / Environment / Pipeline / Conventions) give a cold-start session its orientation. They hold rulings, standing, and how the pieces fit, never a tour of files: a path a reader can open stays in the code.
- **LIFO** accumulates durable observations as they surface. Many stay there for good - a destination, not a waiting room.

MEMORY reaches what SESSION's events miss: codebase facts (what the stack is, what deploy does), conversational identity (audience, lineage, founding constraint, stated in passing), implicit decisions nobody debated, and pre-history that predates tracking.

## You drive the filter

**Default is no change.** Most sessions produce project work, not memory-track work.

- **Pain-point test:** could a future reader open the code and its comments and know what to do? Yes, no bullet. Needs context the code cannot give, a candidate.
- **Keep test:** true in six months and useful to an AI starting cold? LIFO. Transient, or re-derivable from code or git? Drop, the session lane caught it.

## Step 1: Run -UpdateSession first

So SESSION is current before this lane reads it. If it fails, stop and report. Under `-Update` the chain runs the session lane, so skip this step. A Setup-driven capture follows the migration exception in `AIDOCS/tools/PATTERN-UPDATE-FULL.md`, never a graduated project.

## Step 2: Gather (the watermark scopes the read)

**Start at the watermark. Do not re-read the conversation before it unless `-FULL` was passed.**

- `<PROJECT>_MEMORY.md` and `<PROJECT>_BACKLOG.md`, the live files and the dedupe references. The SESSION this pass wrote is already in context.
- `node AIDOCS/tools/engine.mjs watermark --skill updatememory` prints `last_committed_at` and `recent_captured`. Under `-Update`, the chain's `context` call already printed it.
- Read MEMORY_EXTENDED only when an op is `drop` or `replace` against an existing sub-section.

## Step 3: Route each finding

| Item | Destination | Op |
|---|---|---|
| Durable observation (codebase, conversation, distilled from SESSION) | MEMORY LIFO | `lifo_insert` on `updatememory.memory`, section `LIFO` |
| A sentence in a populated Big-6 section this run proved wrong | that passage | `amend_text`, the rest left as it is |
| A Big-6 section still on its `(fill in ...)` placeholder, with evidence to fill it | that section | `overwrite_section`, per the gap-fill in `AIDOCS/tools/PATTERN-UPDATE-FULL.md` |
| A MEMORY LIFO bullet or BACKLOG item this run proved wrong or reframed | that bullet, in place | `amend_bullet` |
| Long-term feature direction (user-committed eventually, not immediate) | BACKLOG Features | `lifo_insert` on `updatememory.backlog`, section `Features` |
| Long-term exploratory or what-if direction | BACKLOG Ideas | `lifo_insert` on `updatememory.backlog`, section `Ideas` |
| A BACKLOG item that shipped or died | gone, the line archived by commit | `drop_bullet` on `updatememory.backlog` |
| AGENTS / auto-memory suggestion | MEMORY LIFO, as a `**Suggested for ...:**` bullet | `lifo_insert` |
| Project event, active state, immediate follow-up, next step of in-flight work | DROP - the session lane | (n/a) |
| Code-applicable pattern (lint / grep enforceable) | DROP - DevAudit's lane | (n/a) |

**The lean pass never re-derives a populated Big-6 section, and never leaves a known lie standing either.** A sentence the run falsified takes `amend_text`, and the run's LIFO bullet names the correction. The doctor's drift guard watches dependency names, not facts, so this is the only route a wrong sentence has short of `-FULL`.

### BACKLOG guard

BACKLOG is long-term direction only: a "don't forget this at some point" entry earns it, a "store these here for now" entry does not. Capture only on explicit user future intent ("we should do X eventually"), user directional weight ("would be nice if..."), or an AI-surfaced item with user consent, tagged `_(source: ai-surfaced)_`. Format: `**<title>.** <one-line description> _(source: user|ai-surfaced)_`, **one bullet per item, always.** Features are committed direction, Ideas are exploratory. In doubt, Ideas. Still in doubt, drop it, the session lane catches it as an event.

**BACKLOG becomes a dumping ground the moment you stop guarding it.** Everything technically fits, so resist. **A quiet run that adds nothing to BACKLOG is the common, correct outcome.**

## Step 4: Stage

Write `AIDOCS/tools/staging/updatememory.json`, the draft itself. The action shapes, LIFO ordering, `[+]` pairing, bullet length, and `slugify` live in `AIDOCS/tools/PATTERN-STAGING.md`.

- **Domain firewall.** This lane writes only `updatememory.memory`, `updatememory.memory_extended`, and `updatememory.backlog`.
- **LIFO order.** Oldest-first in `actions` so the newest lands on top, for MEMORY and BACKLOG alike.
- **Earned depth.** A bullet that needs more than a line or two of rationale pairs with an `add` on `updatememory.memory_extended`.
- **A `[+]` item leaves with its sub-section.** A `drop_bullet` on one pairs with a `drop` on its EXTENDED anchor in the same staging, or commit refuses.
- **Nothing to add** stages `{"actions": []}`, so the watermark still moves.

## Step 5: Commit, then mirror

`node AIDOCS/tools/engine.mjs commit --skill updatememory` validates, simulates, writes, stamps the watermark, and clears staging. Then `node AIDOCS/tools/engine.mjs sync-backlog`, a one-line no-op unless `integrations.backlog_issue` is set. Never invent the issue number. The mirror's rules live in `AIDOCS/tools/PATTERN-UPDATE-FULL.md`.

**Target:** read 2 files (the SESSION this pass wrote is in context), write 1 staging file, commit once. Zero engine source, zero scratch scripts.

## -FULL mode

`-UpdateMemory -FULL` re-judges every Big-6 section and the LIFO against current evidence. A `[Big-6 drift]` warning from `doctor` is its trigger, and the run covers all four code-bound sections in one staging, a section still true by `confirm_section`, since the commit is what lays the mark. The pass lives in `AIDOCS/tools/PATTERN-UPDATE-FULL.md`, loaded on a `-FULL` run or a drift warning.

## Rules

- **Default is no change.** Ruthless filter - most sessions produce project work, not memory-track work.
- **Never write project events.** The session lane's. Code-applicable rules drop to DevAudit's lane.
- **Staging only**, and the firewall keeps this lane inside `updatememory.*`. The one hand-edit exception is a mechanical house-voice fix through `scrub --fix --semicolons`.
- **AGENTS and auto-memory stay user-scoped.** Surface them as `**Suggested for ...:**` LIFO bullets, never write them.
- **BACKLOG is written only on an Update run**, only by this skill, one bullet per item. Never ad hoc, never a dumping ground.
- **Never hand-edit the mirrored issue.** It is a generated copy of the BACKLOG file. Edit the file.
