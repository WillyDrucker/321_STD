# 321_STD

**Purpose:** Standards for a project you build with an AI assistant: notes any new session can take over from, a few short skills and rules, and a handful of scripts that keep them in order. The assistant does the work, and the scripts do the bookkeeping. It needs nothing but Node and git.

## How it works

1. **A session starts.** Claude loads `AGENTS.md` and the rules, and reads SESSION and MEMORY. It knows where things stand and how the project works.
2. **You work.** Nothing runs on the side.
3. **`/321-Update`** goes through what was said since the last one and brings the notes up to date. `/321-AutoPush` does the same first, then checks, commits and pushes.
4. **The next session** starts at 1 and takes over from there.

Two more are for now and then: `/321-DevAudit` goes over the code and the docs, and `/321-UpdateSync` brings in a newer 321_STD.

## Install

Open Claude in the project's folder and paste:

```
Install from 321done.ai/std as MY_PROJECT
```

Leave out `as MY_PROJECT` to use the folder's name. It works in a new project and in one you already have, where your own files stay as they are. Only a public project's `.gitignore` gets a few lines added, to keep the notes private.

Without an assistant, run this in the project's folder. It's the same on Windows, macOS and Linux, and needs Node 22 or newer:

```
npx --yes --allow-git=root github:WillyDrucker/321_STD
```

If PowerShell says that running scripts is disabled, type `npx.cmd` instead of `npx`. Then ask your assistant to follow `AIDOCS/MY_PROJECT_SETUP.md`, which fills in the notes. Put `--help` behind the line to see its options: another name, a public repo, going without the shared rules, or a dry run.

### What it adds

```
AGENTS.md                      where every session starts
CLAUDE.md                      one line that sends Claude there
CHANGELOG.md                   what the project's users would notice
AIDOCS/
  MY_PROJECT_SESSION.md        the notes, five files, explained below
  MY_PROJECT_SESSION_EXTENDED.md
  MY_PROJECT_MEMORY.md
  MY_PROJECT_BACKLOG.md
  MY_PROJECT_IDEAS.md
  MY_PROJECT_AUTO-PUSH.md      how this project ships
  MY_PROJECT_DEV-AUDIT.md      what an audit holds it to
  _index.json                  the project's name, and what came from 321_STD
  tools/                       the scripts
.claude/
  rules/321_STD/               the shared rules, explained below
  skills/321-.../              the skills, one folder each
```

Longer documents go in `WDDOCS/` and scratch files in `TEMP/`, which git ignores. Both folders come with their first file.

A private project keeps all of that in git. In a public one, the notes, the rules and `WDDOCS` stay on your machine, and `doctor` checks that git isn't about to publish them. If a project changes sides later, run the line from above with `--public` or `--private`.

### The notes

| File | What it holds | How long it gets |
|---|---|---|
| SESSION | Where things stand, on one page, with a log below it | 500 words for the page, 20 to 40 entries in the log |
| SESSION_EXTENDED | The longer story behind an entry in the log | 150 words each |
| MEMORY | How the project works, by topic | 2,000 words |
| BACKLOG | Work you've said yes to and nobody has started, the next one on top | One bullet each, with what counts as done |
| IDEAS | Ideas for the future, and anything else you thought of that isn't ready to start | One line each |

Every session reads SESSION and MEMORY first, and opens the others when they're needed. `/321-Update` writes all five and holds them to their length, so a session starts as quickly after a year as in the first week. The oldest log entries go to an archive, which is deleted after 30 days.

### The shared rules

Nine short rules and a list of nudges, about 600 words: who may push and when, names, comments, documents, where files go. They're plain files. Claude Code loads the folder by itself, and `AGENTS.md` sends every other AI there. A project has them by having the folder. Delete it and that project goes without them, and no update adds it back. To have them again, copy it from here.

## Skills

| Skill | What it does |
|---|---|
| `/321-Update` | Brings the notes up to date, so a new session can take over. `-FULL` checks every section. |
| `/321-AutoPush` | Updates the notes, runs the checks, commits, pushes and follows the project's release steps. `-FULL` checks every section of the notes first. |
| `/321-DevAudit` | Finds what's wrong with the code and the docs. `-AUTO` reports only what the tools find. `-FULL` covers everything and fixes what's clear. |
| `/321-Compact` | Compacts the session at once, with nothing to paste. Needs the plugin below. |
| `/321-StartWatcher` | Talks with you on a code page you host, while you're away from the PC. `/321-StopWatcher` ends it, and with `-FULL` takes the project off the page. |
| `/321-UpdateSync` | Brings the project's copy of 321_STD up to date. |

`/321` lists them all, together with the ones your project added. You can also ask in plain words. The only switches are `-AUTO`, which leaves the work to the tools, and `-FULL`, which goes over everything.

## Adding your own

The shared skills, rules and scripts are the same in every project, and an update replaces them. A project adds its own next to them, and no update touches those.

- **A skill** is a folder in `.claude/skills` with a `SKILL.md` in it, which is Claude Code's own format. The folder `321-DbBackup` makes `/321-DbBackup`, and `/321` lists it right away. If it needs a switch, try `-FULL` and `-AUTO` first.
- **A rule** is a short file in `.claude/rules`, next to the folder `321_STD`.

If a shared file did get changed in your project, `doctor` says so. The next update names it and keeps the old text in `TEMP/before-update`, so nothing you wrote is lost.

## The plugin

It adds `/321-Compact`, and it tells every compaction what to keep, the automatic ones too: what comes next, what waits on you, what isn't decided yet and what's easy to break. Type this in Claude Code:

```
/plugin install 321_STD --marketplace WillyDrucker/321_STD
```

## Staying up to date

`/321-UpdateSync` brings in new skills, rules and scripts. It runs the same line as an install, which updates a project that has 321_STD already.

`node AIDOCS/tools/engine.mjs help` explains what the scripts can do.

## License

MIT, as in [LICENSE](LICENSE). Use it, change it and pass it on.
