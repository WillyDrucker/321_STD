// help.mjs - the engine's usage text, backing the `help` command. One entry per command: what
// it does, what it reads or writes, and its flags. A command's own module holds the rules.

const USAGE = `engine.mjs - the 321 engine.

Usage:
  node AIDOCS/tools/engine.mjs <command> [flags]

Global:
  --root <dir>   operate on the project at <dir> instead of this engine's own, so a
                 fetched engine drives a target without being copied into it.

Health:
  doctor    Validate the project against its registry: the registry resolves, the
            memory and session shapes hold, auto-memory pointers match, git publishes
            nothing the privacy mode keeps local and no secret-shaped string, prose
            keeps the house voice. Read-only. exposure.skip_secret_scan lists path
            globs of third-party content the secret scan skips. Exit 20 structural
            break, 10 content-only debt (structure intact), 0 clean. In a repository
            it also names a committed-vs-working engine.version mismatch.
  scrub     The house-voice gate over authored files. --check (default) reports,
            --fix rewrites em dashes to " - ", and --semicolons adds the clause-joining
            "; ". The sanctioned voice fix for any authored file, SESSION and MEMORY
            included. [--fix [--semicolons]] [--path <file>]
  scan      The -DevAudit measurement: files at 300 lines or more (and at 200, where a
            look starts), crowded folders, exported names no other file uses, imports
            and module-local names nothing uses, doc references that resolve nowhere,
            comment blocks past four lines and the FRICTION count, encoding damage,
            byte-identical files, the registry's audit.scan rows, and house-voice
            findings. Measures, never judges, exits 0. [--section <name>]

Capture (the -Update lanes):
  context   One read for the routine -Update pass: branch, short status and the last
            ten subjects (or "none" off a repository), then each lane's watermark and
            recent slugs. [--skill <updatesession | updatememory>] (omit for both)
  watermark A lane's last_committed_at and its recent_captured slugs, newest first, so
            "did I capture this arc?" needs no re-read of SESSION or MEMORY.
            [--skill <updatesession | updatememory>] (omit for both)
  validate  Check a staging file's actions are well-formed. Read-only.
            --skill <updatesession | updatememory>
  commit    Apply a staging file: simulate every action, then write, stamp the lane's
            watermark, prune past the caps, and clear the staging.
            --skill <updatesession | updatememory>
  sync-backlog
            Regenerate a tracker issue's body from the BACKLOG file, which stays the
            source of truth. A clean no-op unless integrations.backlog_issue is set,
            and soft when gh is missing, so it never breaks a commit.
  route     The router's one read: a /321 flag (hyphens and case ignored) resolved to
            its skill body, plus the project name, the gates, and the file map. An
            unknown flag exits 2 and lists the flags. <flag>

Engine sync (-UpdateSync):
  fetch-engine  Fetch an engine source into INSTALL/engine. [--from <dir>] copies a
            local tree, [--repo <url> --ref <branch>] clones (the default repo is
            engine.upstream).
  compare   Is there anything to sync: the local and upstream engine.version and the
            manifest ops not yet applied. Read-only, exits 0 (20 with no fetch). An
            update check, not an apply preview (that is upgrade --dry-run).
  merge-status  The punch list for customizations[] against the fetched upstream, one
            class per entry: identical, diverged, both-absent, local-absent,
            upstream-absent. Read-only unless --auto-drop-clean, which drops the
            identical and both-absent entries and leaves the rest for judgment.
            [--auto-drop-clean]
  orphans   Files in the engine-class paths the fetched upstream no longer has, classed
            safe (nothing imports it), live-import (still imported, held so a sweep
            cannot brick the running engine), review-skill, or review-automemory.
            Read-only unless --auto-drop-safe, which drops the safe class only. Honors
            customizations[]. [--auto-drop-safe]
  upgrade   Drive the project up to the fetched engine: the manifest ops the journal
            lacks (each rehearsed first, so a failing op stops the run before a write),
            the engine-class copy (AIDOCS/tools, AIDOCS/SKILL, the router) skipping
            customizations[], the auto-memory settle, the skill dispatch, and the
            engine.version bump. Refuses while reconcile_pending is set ([--force]
            overrides). [--dry-run]
  sync-skills
            Rebuild skills.dispatch from the AIDOCS/SKILL/ bodies. [--dry-run]
  sync-automemory
            Settle auto-memory's homes, the step upgrade runs after its copy: the newest
            body of each rule wins across upstream, the seed, and the runtime, and both
            rule indexes are reconciled. Upstream is the fetched engine while
            INSTALL/engine exists, otherwise the seed and the runtime settle alone.
            [--dry-run]
  review    In a project, list what changed in the 321 system files since the later of
            the last upgrade and the last send, keep a note, or send one report into the
            upstream checkout's gitignored REVIEW/ queue. In the upstream, list that queue
            or file a read report under REVIEW/DONE/.
            [--note <text>] [--send [--skip <name>,...] [--to <dir>]] [--all] | [--done <file>]

Project:
  state     Print state.json, or flip the reconcile gate (the Setup to Update handoff).
            Clearing refuses on reconcile residue (stale cross-project refs, import
            markers) unless --force. [--set-reconcile | --clear-reconcile [--force]]
  privacy   Print the tracking mode, or flip it. private tracks the project's memory,
            auto-memory, and WDDOCS docs, public keeps them local (the engine is tracked
            either way). A flip to public rewrites .gitignore and untracks the gated
            content, keeping the working tree. [--set <public | private>]
  bigsix    Draft the two script-readable Big-6 sections (Stack, Pipeline) from the
            project's manifests, for the UpdateMemory fill to refine. --suggest

Onboarding:
  init      Lay the project skeleton into a target, substituting the name. --privacy
            sets the tracking mode (private default), and a reinstall recalls it.
            --upstream records engine.upstream write-if-empty, so a fork URL survives.
            <target-dir> --name <PROJECT> [--privacy <public | private>]
              [--upstream <url>] [--force] (refused on an existing 321 project)
  migrate-archive  Move the project's known 321-shape content into
            AIDOCS/<NAME>_SETUP_ARCHIVE/ (move, not delete). --name <PROJECT>
  migrate-verdict  Check or apply the AI's discovery sweep, a JSON array of {path, type,
            confidence, action}: --validate <file>, --apply <file> --name <PROJECT>
            (move or copy into the archive, or leave), or --suggest [--out <file>] to
            draft a candidate from a heuristic scan.
  migrate-restore  Layer archived content back after the reinstall: WDDOCS verbatim, a
            .gitignore union-merge, the DEV-AUDIT and AUTO-PUSH sections and BACKLOG
            lists (normalized), and CHANGELOG. --name <PROJECT>
  migrate-import  Import an archived EXTENDED file into a staging file the commit
            applies (paired [+] bullets and ### sub-sections), or --audit it against
            the distilled EXTENDED at reconcile.
            --from <file> --skill <updatesession | updatememory> [--old <N> --new <N>] [--append | --dry-run | --audit]
  graduate  Tear down onboarding: deregister -Setup, remove INSTALL/, mark graduated.
            Refuses while reconcile_pending is set ([--force] overrides).

  help      Print this message.
`;

export function printHelp() {
  process.stdout.write(USAGE);
}
