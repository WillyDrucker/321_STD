# PROJECTNAME

**Purpose:** Orchestrator. Orients a new session in under a minute and points into the right deeper doc. Nothing that belongs in a lower layer lives here.

## Project Overview

(fill in)

## Cold-start load order

1. `AIDOCS/PROJECTNAME_MEMORY.md` - identity (Overview / Stack / Architecture / Environment / Pipeline / Conventions) plus LIFO durable observations
2. `AIDOCS/PROJECTNAME_SESSION.md` - Current State (overwrite each pass) plus the LIFO backbone log of project-significant events
3. `node AIDOCS/tools/engine.mjs context` - run it. It shows what was said since the notes were last updated
4. `AIDOCS/_index.json` - registry (paths, file keys, size budgets, skill dispatch)

Optional, on demand:

5. EXTENDED files - `AIDOCS/PROJECTNAME_MEMORY_EXTENDED.md` / `AIDOCS/PROJECTNAME_SESSION_EXTENDED.md`, longer prose plus anchored LIFO detail
6. `AIDOCS/PROJECTNAME_BACKLOG.md` - forward-looking Features plus Ideas
7. `AIDOCS/PROJECTNAME_DEV-AUDIT.md` - code-standards audit, loads on demand
8. `AIDOCS/PROJECTNAME_AUTO-PUSH.md` - the release lane, loaded by `/321 -AutoPush` when the work ships

## Layout

File layout, size budgets, and skill dispatch all live in `AIDOCS/_index.json`. Read it when you need a path, file key, or size cap. Do not hardcode paths anywhere else.

## Rules

- The shared rules are in `.claude/rules/321_STD`. Claude loads them by itself, any other AI reads them first.
- Where this file says something else, this file wins.
- A sync replaces that folder. A rule for this project alone goes beside it, in `.claude/rules`.

## Environment

Setup, commands, secrets, and platform notes live in `AIDOCS/ENV/`. Read on demand when the question is operational.

## Project Specifics

(fill in)
