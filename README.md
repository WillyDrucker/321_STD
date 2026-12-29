# 321_STD

**Purpose:** Standards for a project you build with an AI assistant: notes any new session can take over from, a few short skills and rules, and a handful of scripts that keep them in order. The assistant does the work, and the scripts do the bookkeeping. It needs nothing but Node and git.

## How it works

1. **A session starts** in the project's folder. Claude loads `AGENTS.md` and the rules, and reads SESSION and MEMORY. It knows where things stand and how the project works.
2. **You work.** Nothing runs on the side.
3. **`/321-Update`** goes through what was said since the last one and brings the notes up to date. `/321-AutoPush` does the same first, then checks, commits and pushes.
4. **The next session** starts at 1 and takes over from there.

Two more are for now and then: `/321-DevAudit` goes over the code and the docs and puts them right, and `/321-UpdateSync` brings in a newer 321_STD.

## Install

Open Claude in the project's folder and paste:

```
Install from 321done.ai/std as MY_PROJECT
```

Leave out `as MY_PROJECT` to use the folder's name. With the plugin below, `/321-Install` or `/321-Install MY_PROJECT` does the same.

It works in a new project and in one you already have, where your own files stay as they are, with two exceptions. The `.gitignore` gets the lines it lacks, so scratch files and secrets stay off git. And three places are 321_STD's own: `AIDOCS/tools`, `.claude/rules/321_STD` and the folders of its skills, such as `321-Update`. What you had there goes to `TEMP`, and `--dry-run` names it beforehand.

Without an assistant, run this in the project's folder. It's the same on Windows, macOS and Linux, and needs Node 22 or newer:

```
npx --yes --allow-git=root github:WillyDrucker/321_STD
```

If PowerShell says that running scripts is disabled, type `npx.cmd` instead of `npx`. Then ask your assistant to follow `AIDOCS/MY_PROJECT_SETUP.md`, which fills in the notes. Put `--help` behind the line to see its options: another name, going without the shared rules, or a dry run.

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
  _index.json                  the project's name and settings, and what came from 321_STD
  tools/                       the scripts
.claude/
  rules/321_STD/               the shared rules, explained below
  skills/321-.../              the skills, one folder each
```

Longer documents go in `WDDOCS/` and scratch files in `TEMP/`, which git ignores. Both folders come with their first file.

A private project keeps all of that in git. In a public one, the notes, the rules and `WDDOCS` stay on your machine, and `doctor` checks that git isn't about to publish them. A rule of your own that's meant for everyone goes in with `git add -f`, and `doctor` leaves that to you. A project that must never leave your PC can be local. Git keeps all of it there too, and refuses every push but one to a folder or a drive, so nobody sends it out by mistake.

The install asks the repository's host whether it's public or private, so you don't have to say. On no host yet, it counts as private, and if the host doesn't say, the notes stay off git. If that isn't right, or a project changes sides later, run the line from above with `--public`, `--private` or `--local`.

### The notes

| File | What it holds | How long it gets |
|---|---|---|
| SESSION | Where things stand, on one page, with a log below it | One page, and the newest entries of the log |
| SESSION_EXTENDED | The longer story behind an entry in the log | A paragraph each |
| MEMORY | How the project works, by topic | A few pages |
| BACKLOG | Work you've said yes to and nobody has started, the next one on top | One bullet each, with what counts as done |
| IDEAS | Ideas for the future, and anything else you thought of that isn't ready to start | One line each |

Every session reads SESSION and MEMORY first, and opens the others when they're needed. `/321-Update` writes all five and holds them to their length, so a session starts as quickly after a year as in the first week. The oldest log entries go to an archive, which is deleted after a month.

### The shared rules

Short rules and a list of nudges: who may push and when, names, comments, documents, servers, where files go. They're plain files. Claude Code loads the folder by itself, and `AGENTS.md` sends every other AI there. A project has them by having the folder. To go without, delete it, and have `AGENTS.md` name only `.claude/rules` in place of the two lines about it. No update adds it back. To have them again, copy both from here.

### The dev server

A project can have one, on a port of its own, that starts when you open the project in VS Code. It runs in a terminal you can see. From anywhere else, `node AIDOCS/tools/engine.mjs server` takes `status`, `log`, `restart`, `stop` and `start`, so you and your assistant always know whether it's running and who stopped it. When something else has the port, it says which process that is, and `stop` also ends a server of the project that somebody forgot. In a project that hasn't set one up yet, the command says what to add.

All your projects are on one list, so no two of them take the same port. `server ports` shows it, with what runs right now. It keeps a second number for each project, too. A site with a server of its own behind it puts that in the registry as `secondPort`. There, `healthPath` can name a lighter address to ask whether the site is alive, and `beforeStop` a script that runs before the server ends. The list is `ports.json` in `.321` in your home folder, and you can change the numbers there. The logs are next to it, since a server that watches the project would start over at every line.

## Skills

| Skill | What it does |
|---|---|
| `/321-Update` | Brings the notes up to date, so a new session can take over. `-FULL` checks every section. |
| `/321-AutoPush` | Updates the notes, runs the checks, commits, pushes and follows the project's release steps. `-FULL` checks every section of the notes first. |
| `/321-DevAudit` | Makes the code and the docs lean, consistent and clearly named, on the framework's own standards, while everything keeps working. Alone it takes what changed since the last audit. `-AUTO` goes over the whole project. `-FULL` overhauls it file by file, new major versions of its packages and leftovers included. |
| `/321-Compact` | Puts Claude's own `/compact` in the prompt box, with a brief on what to keep. Add a line if you like, and press Enter. Needs the plugin below. |
| `/321-StartWatcher` | Talks with you on a code page you host, while you're away from the PC. `/321-StopWatcher` ends it, and with `-FULL` takes the project off the page. |
| `/321-UpdateSync` | Brings the project's copy of 321_STD up to date. |
| `/321-Install` | Puts 321_STD on a project, new or old. Needs the plugin below. |

`/321` lists the ones the project has, your own too. You can also ask in plain words. There are only two switches. `-FULL` does the whole job, and only the audit has `-AUTO`, for the thorough one in between.

## Adding your own

The shared skills, rules and scripts are the same in every project, and an update replaces them. Everything of your project's own has a place next to them, and no update takes it away:

| What | Where it goes |
|---|---|
| What every session has to know before its first change, or what a shared skill does differently here | `AGENTS.md`, under Only here |
| A rule | A short file in `.claude/rules`, next to the folder `321_STD`. Where the two disagree, yours counts |
| A skill | A folder in `.claude/skills` with a `SKILL.md` in it, which is Claude Code's own format. The folder `321-DbBackup` makes `/321-DbBackup`, and `/321` lists it right away |
| How the project works | `AIDOCS/MY_PROJECT_MEMORY.md` |
| How a service, a tool or a machine is set up | `AIDOCS/ENV/MY_PROJECT_ENV_DEPLOY.md`, one document for each |
| The checks before a push and the steps of a release | `AIDOCS/MY_PROJECT_AUTO-PUSH.md` |
| What an audit holds the code to, and what it leaves as it is | `AIDOCS/MY_PROJECT_DEV-AUDIT.md` |
| The dev server | `server` in the registry, which is `_index.json` in `AIDOCS` |
| A longer document | `WDDOCS/` |

If a shared file did get changed in your project, `doctor` says so. The next update names it and keeps the old text in `TEMP/BEFORE-UPDATE`, so nothing you wrote is lost.

## The plugin

It's there in every folder, with or without 321_STD. It adds `/321-Install` and `/321-Compact`, and it gives every compaction the same brief on what to keep, the automatic ones too: what comes next, what waits on you, what isn't decided yet and what's easy to break. A new chat gets its project's name, so every list says where it belongs, on your phone too. Type this in Claude Code:

```
/plugin install 321_STD --marketplace WillyDrucker/321_STD
```

## Staying up to date

`/321-UpdateSync` brings in new skills, rules and scripts. It runs the same line as an install, which updates a project that has 321_STD already. Where a new version keeps more off git, your `.gitignore` gets those lines at its top, so your own still have the last word.

`node AIDOCS/tools/engine.mjs help` explains what the scripts can do.

## More

Why it's built this way, where it's going and what each version brought is in [WDDOCS](WDDOCS).

## License

MIT, as in [LICENSE](LICENSE). Use it, change it and pass it on.
