---
name: devaudit
description: Audit the source against DEV-AUDIT.md. The skill is thin - the file is the contract. Default reports findings, -FULL applies fixes.
---

# /321 -DevAudit

**Purpose:** Audit the source against `<PROJECT>_DEV-AUDIT.md` (registry key `devaudit.audit`). **The skill is thin. The file is the contract.** This body deliberately does NOT describe the audit file's contents, since a wrapper that restates its file drifts from it.

## Modes

- **default** - audit the changed or relevant source, report findings, no edits.
- **-FULL** - audit broadly, then apply the fixes that clearly improve the code.

## Steps

1. **Measure first.** Run `node AIDOCS/tools/engine.mjs scan`: the size and folder census, exports and locals nothing uses, doc references that resolve nowhere, comment blocks past four lines and the `FRICTION:` count, encoding damage, byte-identical duplicates, the project's own pattern rows (`audit.scan.patterns` in `_index.json`), and the house-voice count. `--section <name>` runs one measure. A file whose opening lines say a tool generated it, and any file an `audit.scan.exempt` glob matches, leaves every measure. The references measure skips a changelog and an archive, which name files as they were, and an `audit.scan.reference_exempt` glob takes a path or a whole doc named on purpose: another repo's doc, a build output, a standards doc's examples. Never re-derive those by hand - the scan is faster, it does not miss, and a hand-grep has certified a sweep complete while missing relative paths. Run the project's own gate command beside it when the audit file names one.
2. **Read the audit file** (`devaudit.audit` in `_index.json`). It states its own anchors, contracts, and sanctioned exceptions. **Apply what it says, not what you remember it saying.** Its scope is the repo, not the source tree alone - docs break the anchor principles the same way code does.
3. **Walk what the scan cannot see.** The scan measures - it never judges. Correctness, invariant drift, duplicated rules, cohesion, and placement all need reading, with Read / Grep / Glob (no subagents - that is a hard rule). Scope to what changed in default mode: the diff from the last pass's base commit (the plan file names it) plus the working tree, since `git diff HEAD` reads empty the moment the work is committed. Sweep broadly in `-FULL`.
4. **Report** each finding as file, the contract it violates, and the fix. In `-FULL`, apply the clear ones and flag the judgment calls for the user.

## A second opinion (optional)

A pass may go out to a second reader through a cross-model bridge (not a subagent, and encouraged), and it need not. The reader shares the working tree, so it runs after the lead's edits are in or in its own worktree, and a long audit lands a file under `TEMP/devaudit/` appended one `## ` section per area, so partial work survives a cut call. The audit adds its own asks: paste the scan output as the preamble, ask only for the layer no scan reaches (real defects, invariant drift, a rule living in two places, and anything you got wrong), name the sanctioned exceptions, and hand over the change list. Its findings come back as CANDIDATES: one direct look at the primary source before acting on any.

## The trail

A pass keeps `TEMP/devaudit/AUDIT-PLAN.md` (the base commit and every batch), `TEMP/devaudit/AUDIT-FINDINGS.md`, the user's review file, and the second reader's file in that folder. Batch and finding ids never reach code, comments, tests, or project docs.

## Rules

- **The file is the source of truth.** If a rule is not in the audit file, it is not in scope for this skill. **Never audit from memory of an older version.**
- **A sanctioned exception is not a finding.** The audit file lists them explicitly, precisely so a sweep stops re-flagging them every pass. A finding examined and declined belongs in its Open findings section, not in the next report.
- **A gate, not iteration guidance.** The audit judges the result, it does not narrate the process.
