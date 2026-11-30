---
name: updatesession
description: Refresh SESSION (Current State + LIFO) from this conversation. The project-history backbone log. Writes through the staging pipeline (validate + commit). BACKLOG and MEMORY static belong to -UpdateMemory. A user-facing change lands its CHANGELOG line here.
---

# /321 -UpdateSession

**Purpose:** Refresh `<PROJECT>_SESSION.md` from this conversation. SESSION is the project's backbone log - the running history of everything project-significant. Standalone or delegated from `-Update`. Writes only through the staging pipeline, never by direct edit.

## You drive the log

You are logging project history for future sessions. For each arc ask: **would a future contributor want to find this when reading SESSION as the project's record?**

- **Capture:** something changed (files, schema, behavior, structure), a decision was made or reversed, a finding worth keeping (audit result, review outcome, external fact), friction notable enough to inform future work, a milestone, or the user signaled significance.
- **Drop:** formatting and typo fixes, exploration without commitment, acknowledgments and tool-load confirmations, one-off lookups with no lasting effect, and anything already captured.
- **Arc-level, not iteration-level.** Aggregate the related into one entry. The end state captures the journey, so a "started X" is redundant once "finished X" lands. Drop on "so what?". Scale with significance, not event count.
- **Capture raw.** SESSION logs the event ("picked X over Y after testing Z"). `-UpdateMemory` later distills the state it implies ("we use X for Z-shaped problems"). Do not pre-filter to avoid overlap. When uncertain, log it here.

## SESSION shape

- **Current State** - the operational snapshot: branch, deploy and gate status, active focus, standing rulings, and what is owed. Each bullet opens with a bold key (`**Branch:**`, `**Gates:**`, `**Focus:**`) so one can be amended alone. It holds rulings, standing, and what is owed, never a tour of files: a path a reader can open stays in the code, and file-by-file prose goes wrong on the next rename.
- **LIFO** - running history of project-significant events, newest first.

## Step 0: Gather (the watermark scopes the read)

The conversation is the source of truth. SESSION is the write target and the dedupe reference. **Start at the watermark. Do not re-read the conversation before it unless `-FULL` was passed.**

- `node AIDOCS/tools/engine.mjs context --skill updatesession` prints the branch, the short status, and the last ten subjects (or `repository: none`), then `last_committed_at` and `recent_captured`, the opening slugs of the last few commits' bullets. A project that is not a repository measures from its own instruments, and `repository: none` is not a finding.
- `AIDOCS/<PROJECT>_SESSION.md`, the live file. Read SESSION_EXTENDED only when an op is `drop` or `replace` against an existing sub-section, since an `add` carries its own heading and anchor.
- **MEASURE, do not remember.** Every number in Current State that a command can produce comes from the command on THIS run: suite and case counts, file counts, the largest file, the doctor score. The project's audit scan gives the census, its gate command the real pass or fail, its doctor the dependency verdict. A number you did not measure this run does not go in the snapshot.

## Step 1: Allocate each finding

| Item | Destination | Op |
|---|---|---|
| A Current State key whose truth changed (a re-measured number, a new focus, a gate that moved) | that bullet, in place | `amend_bullet`, `match` on its bold key |
| A snapshot reshaped beyond a few keys, or its first fill | Current State | `overwrite_section` |
| Project-significant event (change, decision, finding, friction, milestone, failed attempt) | LIFO | `lifo_insert` |
| A LIFO bullet this run proved wrong | that bullet, in place | `amend_bullet` |
| One wrong clause inside a long bullet | that passage | `amend_text` |
| A user-facing change the project's users would notice (a new verb, a changed face, a fix they felt) | CHANGELOG, the newest block's Added, Changed, or Fixed | `changelog_insert` |
| Forward-looking work, durable rule, code-applicable pattern | DROP - `-UpdateMemory` / `-DevAudit` | (n/a) |

**Amend, do not retype.** A routine pass amends Current State key by key. Retyping the whole snapshot to change two numbers is the slowest thing a pass can do, and a number carried forward inside a retyped sentence is how a snapshot starts to lie. `overwrite_section` discards the outgoing snapshot and never demotes it into LIFO: state that was true once is not an event. A fact that genuinely BECAME an event ("moved off the dual version source") is one `lifo_insert` by judgment.

A Setup-driven capture follows the migration exception in `AIDOCS/tools/PATTERN-UPDATE-FULL.md`, never a graduated project.

## Step 2: Stage

Write `AIDOCS/tools/staging/updatesession.json`. The staging file IS the draft, never the output of a generator script. The action shapes, LIFO ordering, `[+]` pairing, bullet length, and `slugify` live in `AIDOCS/tools/PATTERN-STAGING.md`. Read it once per session if it is not already in context.

- **Domain firewall.** This lane writes only `updatesession.session`, `updatesession.session_extended`, and `updatesession.changelog`.
- **LIFO order.** List the run's events oldest-first so the newest lands on top.
- **Earned depth.** A bullet that needs more than a line or two pairs with an `add` on `updatesession.session_extended`.
- **CHANGELOG.** One line per change a user would notice, in the voice the file's header states (you and your, a bold lead, no version or file names), in the same pass that logs it. The release lane dates the block and never reconstructs the lines.

## Step 3: Commit

`node AIDOCS/tools/engine.mjs commit --skill updatesession` validates, simulates, writes, stamps the watermark, and clears staging. Skip a standalone `validate` unless you are iterating on a draft you expect to fail.

**Target:** read 2 files, run 1 command, write 1 staging file, commit once. Zero engine source, zero scratch scripts. Under `-Update`, the chain batches these with the memory lane's.

## -FULL mode

`-UpdateSession -FULL` widens the read past the watermark and re-judges the existing bullets instead of trusting the prior snapshot. The pass lives in `AIDOCS/tools/PATTERN-UPDATE-FULL.md`, loaded only on a `-FULL` run.

## Rules

- **Future-session usefulness is the bar.** Arc-level, captured raw.
- **Staging only.** Never hand-edit SESSION. The one exception is a mechanical house-voice fix (an em dash, a clause-joining semicolon) through `scrub --fix --semicolons`, which rewrites voice without touching captured content or the watermark.
- **Project work only.** BACKLOG, MEMORY static, and code patterns route through their own skills. CHANGELOG's user-facing lines land here, and the release lane dates the block.
