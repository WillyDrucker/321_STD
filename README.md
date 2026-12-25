# 321_STD

**Purpose:** Standards for a project you build with an AI assistant: notes any new session can take over from, a few short commands and rules, and a small Node engine that keeps them in order. The assistant does the work, and the engine does the bookkeeping. Nothing to install besides Node and git.

## Install

Open Claude in the project's folder and paste:

```
Install from 321done.ai/std as MY_PROJECT
```

Leave out `as MY_PROJECT` to use the folder's name. It works in a new project and in one you already have, where your own files stay as they are. Only a public project's `.gitignore` gets a few lines added, to keep the notes private.

Without an assistant, run this in the project's folder:

```powershell
# Windows
iwr -useb https://raw.githubusercontent.com/WillyDrucker/321_STD/main/install.ps1 | iex
```

```bash
# macOS / Linux
curl -fsSL https://raw.githubusercontent.com/WillyDrucker/321_STD/main/install.sh | bash
```

Then ask your assistant to follow `INSTALL/setup.md`, which fills in the notes. To choose the name, the folder or whether the repo is public, set `STD321_NAME`, `STD321_TARGET` or `STD321_PRIVACY` first. `STD321_NO_RULES=1` leaves the shared rules out. From a clone, `--help` lists the same options.

### What it adds

- `AGENTS.md` and `CLAUDE.md`, where every session starts.
- `AIDOCS/`: the notes (SESSION, MEMORY and BACKLOG), the project's own push and audit files, and the engine.
- `.claude/rules/321_STD/`: the shared rules, below.
- `.claude/skills/`: the commands, one folder each.

A private project keeps all of that in git. In a public one, the notes, the rules and `WDDOCS` stay on your machine, and `doctor` checks that git isn't about to publish them.

### The shared rules

Nine short rules and a list of nudges, about 550 words: who may push and when, names, comments, documents, where files go. They're plain files. Claude Code loads the folder by itself, and `AGENTS.md` sends every other AI there.

- **A project has them by having the folder.** Delete it and that project goes without them. A sync updates the folder and never adds it back. To have them again, copy it from here.
- **The project always wins.** What `AGENTS.md` says goes over a shared rule. A rule for one project is a file of its own, next to the folder.

## Commands

| Command | What it does |
|---|---|
| `/321-Update` | Brings the notes up to date, so a new session can take over. `-FULL` checks every section. |
| `/321-AutoPush` | Updates the notes, runs the checks, commits, pushes and follows the project's release steps. `-FULL` checks every section of the notes first. |
| `/321-DevAudit` | Finds what's wrong with the code and the docs. `-AUTO` reports only what the tools find. `-FULL` covers everything and fixes what's clear. |
| `/321-Compact` | Compacts the session at once, with nothing to paste. Needs the plugin below. |
| `/321-StartWatcher` | Talks with you on a code page you host, while you're away from the PC. `/321-StopWatcher` ends it, and with `-FULL` takes the project off the page. |
| `/321-UpdateSync` | Brings the project's copy of 321_STD up to date. |

Type `/321` and Claude Code lists them. You can also ask in plain words, and the earlier `/321 -Update` still works. The only switches are `-AUTO`, which leaves the work to the tools, and `-FULL`, which goes over everything.

A project can add commands of its own, with any switches it needs. Each one is a folder in `.claude/skills` with a `SKILL.md` in it, which is Claude Code's own format.

### The plugin

It adds `/321-Compact`, and it tells every compaction what to keep, the automatic ones too: what comes next, what waits on you, what isn't decided yet and what's easy to break. Type this in Claude Code:

```
/plugin install 321_STD --marketplace WillyDrucker/321_STD
```

## Staying up to date

`/321-UpdateSync` brings in new commands, rules and engine code. Your notes, your commands and your own rules stay. To keep your own version of a shared command or rule, list it under `customizations` in `AIDOCS/_index.json`.

`node AIDOCS/tools/engine.mjs help` explains every engine command.
