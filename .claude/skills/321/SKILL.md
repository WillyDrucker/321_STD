---
name: 321
description: Router for the /321 skill family. Resolves -<Flag> against AIDOCS/_index.json -> skills.dispatch and loads the matching sub-skill body.
---

# /321

**Purpose:** Single entry point for the /321 skill family. The user invokes `/321 -<Flag>` and this router resolves the flag against `AIDOCS/_index.json -> skills.dispatch`, loads the sub-skill body, and executes it.

## How to invoke

```
/321 -Setup            onboard a project: fresh fill or migrate (deregistered at graduation)
/321 -UpdateSession    refresh SESSION (Current State + LIFO)
/321 -UpdateMemory     distill MEMORY (LIFO + Big-6) + BACKLOG
/321 -Update           the daily driver: chain -UpdateSession then -UpdateMemory (-FULL propagates)
/321 -UpdateSync       upgrade from upstream: engine, skills, router, manifest ops (project content + customizations[] preserved)
/321 -UpdateReview     send this project's changes to the 321 system to the upstream's review queue (text after it is a note)
/321 -DevAudit         audit the source against DEV-AUDIT.md (-FULL refactors)
/321 -AutoPush         capture, commit, and push to the anchored remote
/321 -Compact          emit ready-to-paste /compact instructions for the next conversation
/321 -StartWatcher     hold the conversation on the code page (-INSTALL puts the project on it)
/321 -StopWatcher      end the watch, the page stays as it is (-DELETE takes the answer down, -UNREGISTER leaves the page)
```

`/321` alone prints this usage block.

## Dispatch

1. Parse the flag - the first token after `/321`. Any tokens after it (e.g. `-FULL`) are arguments for the resolved sub-skill, not part of the lookup.
2. Run `node AIDOCS/tools/engine.mjs route <flag>`. It drops every hyphen and ignores case, so `-UpdateSession`, `-updatesession`, `-UPDATESESSION`, and `-Update-Session` all resolve to `updatesession`. It prints the body path, the project name, `graduated`, `reconcile_pending`, and the registry's file map: one short read in place of the whole `_index.json`. Documentation uses the camelCase canonical form, but the variants resolve for typing forgiveness.
3. Load the body it names, treat it as inlined, and execute it. The body owns its own flow, and the `route` output is the registry it needs.

Unknown flag -> `route` exits 2 and lists the available flags. Show them and stop. Do not guess.

## Rules

- **Resolve and load.** The router does not duplicate sub-skill logic.
- **Body paths come from the registry, through `route`.** Do not hardcode them here, and do not read `_index.json` whole to find one.
- **Variant suffixes pass through.** Tokens after the skill flag (`-FULL`, `-CHECK`, etc.) reach the sub-skill body as arguments. The router only resolves the first token.
- **Registration is mechanical.** A skill body in `AIDOCS/SKILL/` plus `sync-skills` registers it for dispatch - adding one needs no router edit. The quick-ref above is a human usage hint, reconciled mechanically: `graduate` and `upgrade` both prune any `/321 -Flag` line whose `SKILL_<Name>.md` body is no longer on disk, so the deregistered `-Setup` line drops on its own at graduation.
