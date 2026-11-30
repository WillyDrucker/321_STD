---
name: update
description: The daily driver. Chains -UpdateSession then -UpdateMemory in one pass so SESSION and MEMORY both refresh from this conversation. -FULL propagates to each lane's full-rebuild mode. A thin orchestrator on a routine run - each lane owns its own logic and its own staging commit. When the post-migration reconcile gate is set, the default run hands off to AIDOCS/tools/UPDATE-RECONCILE.md instead. The engine self-update path lives in /321 -UpdateSync, separate from this skill.
---

# /321 -Update

**Purpose:** Refresh the project's whole memory surface in one pass - SESSION (the event backbone) then MEMORY plus BACKLOG (the durable distillation). The flag to run at a checkpoint. A thin orchestrator: it batches the two lanes' reads and writes and runs their commits in order, holding no capture logic of its own. The engine self-update path is `/321 -UpdateSync`, separate from this skill.

## Routing (decide first, run silently)

The router's `route` output already printed `graduated` and `reconcile_pending`, so routing costs no call. Loaded without the router (another skill's step), run `node AIDOCS/tools/engine.mjs route -Update` first. Never narrate the choice.

1. **Graduated** - the steady state for nearly every run over a project's life. Go straight to [The chain](#the-chain). Reconciliation can never apply again.
2. **Not graduated, `reconcile_pending: true`** - load `AIDOCS/tools/UPDATE-RECONCILE.md` and follow it. That reference owns the whole pass, from distillation to graduation.
3. **Not graduated, gate clear** - the chain.

## The chain

Three tool steps. The lanes own the judgment and the chain owns the order and the batching, because independent reads issued one at a time are the slowest part of a pass.

1. **One parallel read.** In a single batch: `AIDOCS/SKILL/SKILL_UPDATE-SESSION.md`, `AIDOCS/SKILL/SKILL_UPDATE-MEMORY.md`, the SESSION, MEMORY, and BACKLOG files (`route` printed their paths), and `node AIDOCS/tools/engine.mjs context` with no `--skill`, which prints both lanes' watermarks. `AIDOCS/tools/PATTERN-STAGING.md` joins the batch only when this session does not already hold it.
2. **Judge both lanes, then one parallel write.** Walk the conversation tail since the watermark once. Events go to SESSION by the session body. Durable observations and BACKLOG items go to MEMORY by the memory body, skipping its Step 1, since this chain runs the session lane itself. Write both staging files in one batch. A lane with nothing to add stages `{"actions": []}`, so its watermark still moves and the next tail stays short.
3. **One commit call.** `node AIDOCS/tools/engine.mjs commit --skill updatesession && node AIDOCS/tools/engine.mjs commit --skill updatememory && node AIDOCS/tools/engine.mjs sync-backlog`. The `&&` holds the order: SESSION lands first, and a failed SESSION commit stops the chain before MEMORY. `sync-backlog` is a one-line no-op unless the project set a tracker issue. On a failure, fix that lane's staging and rerun from its commit.

`-Update` writes nothing itself. Each lane's staging is its own.

## -FULL mode

`-Update -FULL` propagates the switch to both lanes, never mixed. The pass lives in `AIDOCS/tools/PATTERN-UPDATE-FULL.md`, loaded only on a `-FULL` run.

## Rules

- **Route silently.** A graduated project goes straight to the chain, with no gate read and no mention of reconciliation.
- **Three tool steps.** One read batch, one write batch, one commit call. A pass that reads its files one at a time pays a round trip for each.
- **Order is fixed at commit.** SESSION commits first, then MEMORY, and a failed SESSION commit halts the chain.
- **`-FULL` propagates to both lanes.** No mixed-mode runs from `-Update`.
- **Project-custom skill bodies are manually authored.** They survive engine updates by absence (no source counterpart), and no chain step here touches them.
